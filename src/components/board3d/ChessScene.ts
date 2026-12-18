// Cena do tabuleiro 3D em Babylon.js. Não sabe nada de React nem de regras do xadrez:
// recebe a posição (FEN), as marcas das casas e as setas, e avisa cliques e arrastes
// pelos `handlers`. Quem decide se um lance vale é o mesmo código do tabuleiro 2D.
import earcut from 'earcut';
import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { MultiMaterial } from '@babylonjs/core/Materials/multiMaterial';
import type { Material } from '@babylonjs/core/Materials/material';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { HDRCubeTexture } from '@babylonjs/core/Materials/Textures/hdrCubeTexture';
import type { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import { GlowLayer } from '@babylonjs/core/Layers/glowLayer';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Plane } from '@babylonjs/core/Maths/math.plane';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { CreatePolygon } from '@babylonjs/core/Meshes/Builders/polygonBuilder';
import { PointerEventTypes } from '@babylonjs/core/Events/pointerEvents';
import type { PointerInfoPre } from '@babylonjs/core/Events/pointerEvents';
import '@babylonjs/core/Culling/ray'; // seleção por raio (scene.pick, createPickingRay)
import {
  isSmallTransition,
  knightYaw,
  parseBoard,
  parseColor,
  planTransition,
  seeded,
  squareToXZ,
  throughGlass,
  xzToSquare,
} from '../../lib/board3d';
import type { PieceCode, PieceKind } from '../../lib/board3d';
import type { Board3DTheme } from '../../lib/board-style';
import { buildPieceTemplates } from './pieces';
import { loadFrameModel, loadGlassBoard, loadGlassPieces, loadPieceModels } from './models';
import { GLASS, GLASS_IOR, SLAB, createCapture, drawGlassTop, fitCapture, glassMaterial } from './glass';
import type { GlassDepth, GlassLook } from './glass';

/** Lado da textura do tampo, em pixels: 8 casas de 118 px e faixa das coordenadas de 40 px. */
const TEX = 1024;
const SQ_PX = 118;
const BORDER_PX = (TEX - 8 * SQ_PX) / 2;
/** Largura do tampo na cena (casas + faixa das coordenadas); a moldura do modelo encaixa em volta. */
const BOARD_W = TEX / SQ_PX;
/** Altura da peça enquanto é arrastada. */
const LIFT_DRAG = 0.4;
/** A peça selecionada sobe um pouco, porque a casa embaixo dela fica escondida. */
const LIFT_SELECTED = 0.1;
const MOVE_MS = 240;
const DEFAULT_BETA = 0.78;
const MAX_BETA = 1.25;
const DEFAULT_RADIUS = 17.2;
/** Zoom: do mais perto (poucas casas enchem a tela) ao mais longe (folga para olhar com a câmera baixa). */
const MIN_RADIUS = 5.2;
const MAX_RADIUS = 22;
/** Cada toque nos botões + e − multiplica a distância da câmera por isto. */
const ZOOM_STEP = 0.72;
/** De perto, a câmera pode olhar até esta distância do centro (quase o canto do tabuleiro). */
const PAN_LIMIT = 4.2;
/** Altura para onde a câmera olha: abaixo do tampo de longe (enquadra a moldura), no meio das peças de perto. */
const TARGET_FAR_Y = -0.35;
const TARGET_NEAR_Y = 0.5;
/** A câmera não desce abaixo disto: fica acima da peça mais alta. */
const CAMERA_FLOOR = 2.7;
/** Depois de qualquer mudança a cena desenha mais estes quadros e depois para (poupa bateria). */
const FRAMES_AFTER_CHANGE = 40;
/** Marca das malhas do modelo: a luz simples do céu não vale para elas, que recebem a luz do ambiente em HDR. */
const MODEL_LAYER = 0x10000000;
/**
 * Giro do ambiente em volta do tabuleiro: deixa a luz principal dele (a lua do dark fantasy, a
 * caixa de luz do estúdio de vidro) do mesmo lado do sol da cena, à direita de quem joga de
 * brancas. No dark fantasy a contraluz fria fica atrás do tabuleiro e o braseiro à esquerda,
 * embaixo; no de vidro as tiras de luz ficam dos lados, baixas, para não se espelharem no tampo.
 */
const ENV_TURN = -2.52;
/** De onde vem a luz do sol da cena (a luz principal do ambiente), na vista das brancas: da direita, por trás de quem joga. */
const SUN_FROM = new Vector3(6, 14, -9);
const SUN_DIRECTION = new Vector3(-0.5, -1.2, 0.7).normalize();
/**
 * Na vista inicial o raio que entra na placa de vidro anda este tanto a mais que a espessura
 * dela até chegar às casas (1 / cosseno do ângulo dentro do vidro).
 */
const SLAB_SLANT = 1.13;
/** Texturas de um material do modelo; as cópias com outra tinta usam as mesmas. */
const TEXTURE_SLOTS = ['albedoTexture', 'metallicTexture', 'bumpTexture', 'ambientTexture'] as const;

// Tabuleiro dark fantasy: pedra cinza contra pedra cor de vinho, sobre moldura escura.
const STONE_LIGHT = '#a7a297';
const STONE_DARK = '#57262e';
const STONE_FRAME = '#17141b';
const LABEL = '#c9a25c';
const LABEL_FONT = "Georgia, 'Times New Roman', serif";

/** O que muda de um conjunto para o outro, fora os modelos e os materiais. */
type ThemeSet = {
  /** Ambiente em HDR (luz e reflexos dos modelos), dentro de public/. */
  env: string;
  /** Força da luz simples do céu (tampo e peças geradas por código) e do sol. */
  sky: number;
  sun: number;
  /** 0 = sombra preta, 1 = sem sombra. */
  shadow: number;
  /** Marcas desenhadas sobre as casas: último lance, casa selecionada, destinos e xeque. */
  marks: { lastMove: string; selected: string; target: string; check: string };
};
const THEMES: Record<Board3DTheme, ThemeSet> = {
  'dark-fantasy': {
    env: 'models/ambiente-dark-fantasy.hdr',
    sky: 0.62,
    sun: 0.85,
    shadow: 0.35,
    marks: {
      lastMove: 'rgba(232, 176, 64, 0.5)',
      selected: 'rgba(70, 205, 225, 0.4)',
      target: 'rgba(70, 215, 235, 0.6)',
      check: 'rgba(255, 60, 40, 0.95)',
    },
  },
  vidro: {
    env: 'models/ambiente-vidro.hdr',
    sky: 0.7,
    sun: 0.9,
    shadow: 0.3,
    marks: {
      lastMove: 'rgba(245, 190, 70, 0.55)',
      selected: 'rgba(60, 225, 180, 0.45)',
      target: 'rgba(30, 205, 160, 0.8)',
      check: 'rgba(255, 60, 40, 0.95)',
    },
  },
};

export type BoardLook = {
  lastMove: string[];
  highlights: string[];
  selected: string | null;
  targets: string[];
};

export type SceneHandlers = {
  /** A peça desta casa pode ser arrastada agora? */
  canDrag: (square: string) => boolean;
  onSquareClick: (square: string) => void;
  /** Peça solta em outra casa; true se o lance foi aceito. */
  onDrop: (from: string, to: string) => boolean;
};

type Tween = {
  mesh: Mesh;
  from: Vector3;
  to: Vector3;
  start: number;
  dur: number;
  hop: number;
  scaleFrom: number;
  scaleTo: number;
  done?: () => void;
};

/** Ângulos, distância e o ponto do tabuleiro (x, z) para onde a câmera olha. */
type CameraPose = { alpha: number; beta: number; radius: number; x: number; z: number };

/** O que a cena já tem pronto quando o conjunto (dark fantasy ou vidro) entra para vesti-la. */
type SceneKit = {
  /** Endereço de public/, com a barra no fim. */
  base: string;
  /** O tampo com as casas, e a caixa simples que fica sob ele até o modelo do tabuleiro carregar. */
  top: Mesh;
  plinth: Mesh;
  plinthMat: StandardMaterial;
  /** Dá a um material do modelo o mapa de tons dos modelos. */
  dress: (m: PBRMaterial) => PBRMaterial;
};

const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export class ChessScene {
  handlers: SceneHandlers;
  /** Chamado depois de cada quadro com a posição do selo de classificação na tela (px do canvas). */
  onBadge: ((x: number, y: number, visible: boolean) => void) | null = null;
  /** Chamado quando o zoom chega a um limite ou sai dele (para ligar e desligar os botões + e −). */
  onZoomLimits: ((canZoomIn: boolean, canZoomOut: boolean) => void) | null = null;

  private readonly canvas: HTMLCanvasElement;
  private readonly theme: Board3DTheme;
  private readonly set: ThemeSet;
  private readonly engine: Engine;
  private readonly scene: Scene;
  private readonly camera: ArcRotateCamera;
  private readonly shadows: ShadowGenerator;
  private readonly sun: DirectionalLight;
  /** Céu em HDR; null se o arquivo não carregou. */
  private env: HDRCubeTexture | null = null;
  /** Giro das luzes em volta do tabuleiro: 0 para as brancas embaixo, π para as pretas. */
  private lightTurn = 0;
  private lightTween: { from: number; to: number; start: number; dur: number } | null = null;
  private readonly tex: DynamicTexture;
  /** Casas e coordenadas, desenhadas uma vez; as marcas dos lances vão por cima. */
  private squares: HTMLCanvasElement | null = null;
  /** Tabuleiro de vidro: a foto da cena que os vidros deixam ver; null no dark fantasy. */
  private capture: RenderTargetTexture | null = null;
  /** Espessura da placa de vidro sobre as casas; 0 enquanto as casas estão no topo do tabuleiro. */
  private slab = 0;
  private whiteMat: Material;
  private blackMat: Material;
  private readonly arrowMat: StandardMaterial;
  /** Moldes das peças; null enquanto o modelo ainda está carregando. */
  private templates: Record<PieceKind, Mesh> | null = null;
  private pendingFen: string | null = null;
  /** Para onde o focinho do cavalo aponta no molde sem giro: +x no gerado por código, −x no do modelo. */
  private knightNose: 1 | -1 = 1;

  private pieces = new Map<string, Mesh>();
  private board = new Map<string, PieceCode>();
  private arrows: Mesh[] = [];
  private arrowKey = '';
  private look: BoardLook | null = null;
  private badgeSquare: string | null = null;
  private orientation: 'white' | 'black' | null = null;
  private tweens: Tween[] = [];
  private camTween: { from: CameraPose; to: CameraPose; start: number; dur: number } | null = null;
  /** Zoom em andamento: a distância vai suave até `goal`, com o ponto `focus` parado na tela. */
  private zoom: { goal: number; focus: Vector3 | null } | null = null;
  /** Vista sendo arrastada com o botão direito: `grab` é o ponto do tampo preso ao ponteiro. */
  private pan: { id: number; grab: Vector3 } | null = null;
  private zoomLimits = '';
  private lastStep = 0;
  /** Última vez que a roda do mouse rolou a página (e não o zoom). */
  private lastPageWheel = -1e9;
  private drag: { mesh: Mesh; from: string; moved: boolean; id: number } | null = null;
  private down: { x: number; y: number; square: string | null; id: number } | null = null;
  private positionVersion = 0;
  private framesLeft = 0;
  private disposed = false;
  private readonly timers = new Set<number>();
  private readonly cleanup: (() => void)[] = [];

  constructor(canvas: HTMLCanvasElement, handlers: SceneHandlers, theme: Board3DTheme = 'dark-fantasy') {
    this.canvas = canvas;
    this.handlers = handlers;
    this.theme = theme;
    const set = THEMES[theme];
    this.set = set;
    // Sem WebGL o Engine lança erro; quem cria a cena volta para o 2D.
    const engine = new Engine(canvas, true, { alpha: true, stencil: false, preserveDrawingBuffer: false }, false);
    this.engine = engine;
    engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 2));

    const scene = new Scene(engine);
    this.scene = scene;
    scene.clearColor = new Color4(0, 0, 0, 0);
    scene.skipPointerMovePicking = true;
    scene.doNotHandleCursors = true;

    const cam = new ArcRotateCamera('camera', -Math.PI / 2, DEFAULT_BETA, DEFAULT_RADIUS, new Vector3(0, TARGET_FAR_Y, 0), scene);
    this.camera = cam;
    cam.fov = 0.7;
    cam.minZ = 0.1;
    cam.lowerBetaLimit = 0.08;
    cam.upperBetaLimit = MAX_BETA;
    cam.lowerRadiusLimit = MIN_RADIUS;
    cam.upperRadiusLimit = MAX_RADIUS;
    cam.angularSensibilityX = 1400;
    cam.angularSensibilityY = 1400;
    // No toque: a pinça aproxima na proporção dos dedos e dois dedos arrastando movem a vista
    // sobre o tampo (a velocidade é acertada em frameView). No mouse quem move é onPointer.
    cam.useNaturalPinchZoom = true;
    cam.mapPanning = true;
    cam.panningSensibility = 0;
    // A roda do mouse tem tratamento próprio (onWheel); sem setas (as páginas usam ← → para navegar).
    cam.inputs.removeByType('ArcRotateCameraMouseWheelInput');
    cam.inputs.removeByType('ArcRotateCameraKeyboardMoveInput');
    cam.attachControl();

    const base = import.meta.env.BASE_URL;
    // Luz simples do céu: vale para o tampo e para as peças geradas por código.
    const sky = new HemisphericLight('ceu', new Vector3(0.3, 1, -0.4), scene);
    sky.intensity = set.sky;
    sky.groundColor = new Color3(0.3, 0.3, 0.34);
    sky.specular = new Color3(0.12, 0.12, 0.12);
    sky.excludeWithLayerMask = MODEL_LAYER;
    // Ambiente em HDR (céu de noite ou estúdio): dele vêm a luz ambiente e os reflexos dos modelos.
    const env = new HDRCubeTexture(`${base}${set.env}`, scene, 128, false, true, false, true, this.poke, () => {
      if (this.disposed) return;
      // Sem o ambiente, a luz simples do céu passa a valer para tudo.
      this.env = null;
      scene.environmentTexture = null;
      sky.excludeWithLayerMask = 0;
      this.poke();
    });
    this.env = env;
    env.rotationY = ENV_TURN;
    scene.environmentTexture = env;
    const sun = new DirectionalLight('sol', SUN_DIRECTION.clone(), scene);
    this.sun = sun;
    sun.position = SUN_FROM.clone();
    sun.intensity = set.sun;
    sun.autoCalcShadowZBounds = true;
    const shadows = new ShadowGenerator(2048, sun);
    this.shadows = shadows;
    shadows.usePercentageCloserFiltering = true;
    shadows.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
    shadows.bias = 0.002;
    shadows.normalBias = 0.02;
    shadows.setDarkness(set.shadow);

    // Tampo: uma textura desenhada como um diagrama (casas, marcas e coordenadas) sobre uma caixa.
    this.tex = new DynamicTexture('tampo', { width: TEX, height: TEX }, scene, true);
    this.tex.anisotropicFilteringLevel = 8;
    const top = CreateGround('tampo', { width: BOARD_W, height: BOARD_W }, scene);
    const topMat = new StandardMaterial('tampo', scene);
    topMat.diffuseTexture = this.tex;
    topMat.specularColor = new Color3(0.1, 0.1, 0.1);
    topMat.specularPower = 64;
    top.material = topMat;
    top.receiveShadows = true;
    top.isPickable = false;

    // Materiais do modelo: passam por um mapa de tons só deles (o tampo fica com as cores exatas do diagrama).
    const grade = new ImageProcessingConfiguration();
    grade.toneMappingEnabled = true;
    grade.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_KHR_PBR_NEUTRAL;
    const dress = (m: PBRMaterial) => {
      m.imageProcessingConfiguration = grade;
      m.ambientTextureImpactOnAnalyticalLights = 0.4;
      return m;
    };
    // Caixa simples sob o tampo; sai quando o tabuleiro modelado no Blender carrega.
    const plinth = CreateBox('caixa', { width: BOARD_W, depth: BOARD_W, height: 0.3 }, scene);
    plinth.position.y = -0.153;
    plinth.isPickable = false;
    const plinthMat = new StandardMaterial('pedra', scene);
    plinthMat.diffuseColor = new Color3(0.15, 0.135, 0.17);
    plinthMat.specularColor = new Color3(0.18, 0.17, 0.2);
    plinthMat.specularPower = 24;
    plinth.material = plinthMat;

    // Materiais das peças geradas por código, que entram se o modelo faltar: osso contra obsidiana.
    const bodyMat = (name: string, diffuse: Color3, specular: Color3, power: number) => {
      const m = new StandardMaterial(name, scene);
      m.diffuseColor = diffuse;
      m.specularColor = specular;
      m.specularPower = power;
      return m;
    };
    this.whiteMat = bodyMat('brancas', new Color3(0.82, 0.78, 0.68), new Color3(0.3, 0.28, 0.25), 32);
    this.blackMat = bodyMat('pretas', new Color3(0.13, 0.12, 0.16), new Color3(0.55, 0.5, 0.65), 48);

    this.arrowMat = new StandardMaterial('setas', scene);
    this.arrowMat.disableLighting = true;
    this.arrowMat.backFaceCulling = false;

    const kit: SceneKit = { base, top, plinth, plinthMat, dress };
    (theme === 'vidro' ? this.dressGlass(kit) : this.dressDarkFantasy(kit))
      .then((templates) => {
        if (this.disposed) return;
        // Nos dois modelos o focinho do cavalo aponta para −x.
        this.knightNose = -1;
        this.templates = templates;
      })
      .catch((error) => {
        if (this.disposed) return;
        // Sem o modelo (arquivo fora do ar, por exemplo) ficam as peças geradas por código.
        console.warn('Modelo das peças não carregou; usando as peças simples.', error);
        this.templates = buildPieceTemplates(scene);
      })
      .then(() => {
        if (this.disposed || this.pendingFen === null) return;
        const fen = this.pendingFen;
        this.pendingFen = null;
        this.setPosition(fen);
      });

    scene.onBeforeRenderObservable.add(() => this.step());
    scene.onAfterRenderObservable.add(() => this.updateBadge());
    scene.onPrePointerObservable.add((pi) => this.onPointer(pi));
    engine.runRenderLoop(() => {
      if (!this.isBusy()) return;
      scene.render();
      if (this.framesLeft > 0) this.framesLeft--;
      // Os shaders compilam em paralelo e a peça só aparece quando ficam prontos:
      // enquanto houver algo compilando, a cena continua desenhando.
      if (!scene.isReady()) this.poke();
    });

    this.listen(canvas, 'pointerdown', this.poke);
    this.listen(canvas, 'pointermove', this.poke);
    this.listen(canvas, 'pointerup', this.poke);
    this.listen(canvas, 'wheel', this.onWheel as EventListener, { passive: false });
    // Roda girando fora do tabuleiro é a página rolando: se o ponteiro passar por cima do
    // tabuleiro no meio do gesto, a página continua rolando em vez de virar zoom.
    const pageWheel = (e: Event) => {
      if (e.target !== canvas) this.lastPageWheel = performance.now();
    };
    this.listen(window, 'wheel', pageWheel, { passive: true, capture: true });
    // Aba escondida não desenha; ao voltar, desenha de novo.
    this.listen(document, 'visibilitychange', this.poke);
    const ro = new ResizeObserver(() => {
      engine.resize();
      if (this.capture) fitCapture(scene, this.capture);
      this.poke();
    });
    ro.observe(canvas);
    this.cleanup.push(() => ro.disconnect());
    this.poke();
  }

  // ---------- conjuntos ----------

  /** Dark fantasy: moldura de basalto com runas e peças de pedra e metal, com um halo no que brilha. */
  private dressDarkFantasy({ base, plinth, plinthMat, dress }: SceneKit): Promise<Record<PieceKind, Mesh>> {
    const scene = this.scene;
    /** Cópia de um material do modelo com outra tinta, usando as mesmas texturas. */
    const tinted = (src: PBRMaterial, name: string, color: Color3) => {
      const textures = TEXTURE_SLOTS.map((slot) => src[slot]);
      for (const slot of TEXTURE_SLOTS) src[slot] = null;
      const m = src.clone(name);
      TEXTURE_SLOTS.forEach((slot, i) => {
        src[slot] = textures[i];
        m[slot] = textures[i];
      });
      m.albedoColor = color;
      return dress(m);
    };
    // O que brilha (runas, cristais, olhos) não recebe luz, e ganha um halo em volta.
    const glows = new Map<Material, Color3>();
    const glow = (name: string, color: Color3) => {
      const m = new StandardMaterial(name, scene);
      m.disableLighting = true;
      m.emissiveColor = color;
      glows.set(m, color);
      return m;
    };
    const halo = new GlowLayer('halo', scene, { mainTextureRatio: 0.5, blurKernelSize: 32 });
    halo.intensity = 0.7;
    // No halo só entra o que brilha; o resto entra de preto, para tapar o que está atrás.
    halo.customEmissiveColorSelector = (_mesh, _subMesh, material, result) => {
      const color = glows.get(material);
      if (color) result.set(color.r, color.g, color.b, 1);
      else result.set(0, 0, 0, 1);
    };

    loadFrameModel(scene, `${base}models/tabuleiro-dark-fantasy.glb`)
      .then((frame) => {
        if (this.disposed) return;
        // Basalto rachado com frisos de bronze e runas roxas. A pedra fica um pouco mais escura
        // que no modelo, para as casas e as peças se destacarem.
        const m = new MultiMaterial('moldura', scene);
        frame.stone.albedoColor = new Color3(0.6, 0.58, 0.66);
        m.subMaterials = [dress(frame.stone), dress(frame.bronze), glow('runas', new Color3(0.62, 0.3, 1))];
        frame.mesh.material = m;
        frame.mesh.layerMask |= MODEL_LAYER;
        frame.mesh.receiveShadows = true;
        this.shadows.addShadowCaster(frame.mesh, false);
        plinth.dispose();
        plinthMat.dispose();
        this.poke();
      })
      .catch((error) => {
        if (!this.disposed) console.warn('Moldura do tabuleiro não carregou; fica a caixa simples.', error);
      });

    return loadPieceModels(scene, `${base}models/pecas-dark-fantasy.glb`).then(({ templates, body, trim }) => {
      if (this.disposed) return templates;
      for (const t of Object.values(templates)) {
        t.layerMask |= MODEL_LAYER;
        t.receiveShadows = true;
      }
      const side = (name: string, parts: Material[]) => {
        const m = new MultiMaterial(name, scene);
        m.subMaterials = parts;
        return m;
      };
      // Brancas: osso envelhecido, ouro velho e brilho frio (as cores do próprio modelo).
      this.whiteMat = side('brancas-df', [dress(body), dress(trim), glow('brilho-brancas', new Color3(0.25, 0.85, 0.95))]);
      // Pretas: a mesma pedra tingida de obsidiana e mais polida, aço escuro e brilho de brasa.
      const obsidian = tinted(body, 'pretas-corpo', new Color3(0.13, 0.12, 0.16));
      obsidian.roughness = 0.6;
      const steel = tinted(trim, 'pretas-adorno', new Color3(0.46, 0.45, 0.5));
      this.blackMat = side('pretas-df', [obsidian, steel, glow('brilho-pretas', new Color3(1, 0.22, 0.06))]);
      return templates;
    });
  }

  /**
   * Vidro: placa de vidro sobre as casas, base escura com botões de aço e peças de vidro maciço
   * (brancas jateadas com os detalhes polidos, pretas em fumê polido com os detalhes foscos).
   */
  private dressGlass({ base, top, plinth, plinthMat, dress }: SceneKit): Promise<Record<PieceKind, Mesh>> {
    const scene = this.scene;
    // Os vidros mostram o que está atrás deles a partir de uma foto da cena sem eles:
    // só as casas, a base e os botões de aço.
    const capture = createCapture(scene);
    this.capture = capture;
    capture.renderList = [top, plinth];
    const glass = (name: string, look: GlassLook, depth: GlassDepth) => dress(glassMaterial(scene, name, capture, look, depth));
    const parts = (name: string, materials: Material[]) => {
      const m = new MultiMaterial(name, scene);
      m.subMaterials = materials;
      return m;
    };

    loadGlassBoard(scene, `${base}models/tabuleiro-vidro.glb`)
      .then((board) => {
        if (this.disposed) return;
        // No topo a espessura conta um pouco a mais: quem olha inclinado atravessa mais vidro.
        const slab = glass('placa-topo', GLASS.slab, SLAB * SLAB_SLANT);
        board.glass.material = parts('placa', [slab, glass('placa-aresta', GLASS.slabEdge, 0.6)]);
        // A base e o aço aparecem na foto, que não passa pelo mapa de tons: ficam como vieram do modelo.
        board.solid.material = parts('base', [board.base, board.steel]);
        for (const m of [board.glass, board.solid]) m.layerMask |= MODEL_LAYER;
        board.solid.receiveShadows = true;
        this.shadows.addShadowCaster(board.solid, false);
        // As casas descem para debaixo da placa e passam a ser vistas através dela.
        top.position.y = 0.002 - SLAB;
        this.slab = SLAB;
        capture.renderList = [top, board.solid];
        plinth.dispose();
        plinthMat.dispose();
        this.poke();
      })
      .catch((error) => {
        if (!this.disposed) console.warn('Tabuleiro de vidro não carregou; fica a caixa simples.', error);
      });

    return loadGlassPieces(scene, `${base}models/pecas-vidro.glb`).then(({ templates, thickness }) => {
      if (this.disposed) return templates;
      for (const t of Object.values(templates)) {
        t.layerMask |= MODEL_LAYER;
        t.receiveShadows = true;
      }
      // Sem a textura de espessura do modelo, vale uma espessura média.
      const depth: GlassDepth = thickness ?? 0.25;
      this.whiteMat = parts('brancas-vidro', [glass('brancas-corpo', GLASS.whiteBody, depth), glass('brancas-detalhe', GLASS.whiteTrim, depth)]);
      this.blackMat = parts('pretas-vidro', [glass('pretas-corpo', GLASS.blackBody, depth), glass('pretas-detalhe', GLASS.blackTrim, depth)]);
      return templates;
    });
  }

  // ---------- API ----------

  setPosition(fen: string): void {
    if (!this.templates) {
      this.pendingFen = fen;
      return;
    }
    const next = parseBoard(fen);
    const plan = planTransition(this.board, next);
    const animate = this.board.size > 0 && isSmallTransition(plan);
    if (this.drag) this.endDrag();
    const old = this.pieces;
    const pieces = new Map<string, Mesh>();
    this.pieces = pieces;
    for (const sq of plan.stay) pieces.set(sq, old.get(sq)!);
    for (const { from, to } of plan.moves) {
      const m = old.get(from)!;
      m.metadata.square = to;
      pieces.set(to, m);
      if (animate) {
        const knight = (m.metadata.code as PieceCode)[1] === 'n';
        this.tween(m, this.home(to), MOVE_MS, { hop: knight && m.position.y < 0.2 ? 0.35 : 0 });
      } else {
        this.cancelTweens(m);
        m.position.copyFrom(this.home(to));
      }
    }
    for (const sq of plan.removed) this.removePiece(old.get(sq)!, animate);
    for (const sq of plan.added) {
      const m = this.createPiece(next.get(sq)!, sq);
      pieces.set(sq, m);
      if (animate) {
        m.scaling.setAll(0.01);
        this.tween(m, this.home(sq), 180, { scaleTo: 1 });
      }
    }
    this.board = next;
    this.positionVersion++;
    this.settleAll();
    this.poke();
  }

  setLook(look: BoardLook): void {
    this.look = look;
    this.drawBoard();
    this.settleAll();
    this.poke();
  }

  setArrows(list: [string, string][], color: string): void {
    const key = `${list.map((a) => a.join('')).join(',')}|${color}`;
    if (key === this.arrowKey) return;
    this.arrowKey = key;
    for (const m of this.arrows) m.dispose();
    this.arrows = [];
    const c = parseColor(color);
    if (c) {
      this.arrowMat.emissiveColor = new Color3(c.r, c.g, c.b);
      this.arrowMat.alpha = c.a;
    }
    for (const [a, b] of list) if (a !== b) this.arrows.push(this.buildArrow(a, b));
    this.poke();
  }

  setBadge(square: string | null): void {
    this.badgeSquare = square;
    this.poke();
  }

  setOrientation(o: 'white' | 'black'): void {
    const first = this.orientation === null;
    if (o === this.orientation) return;
    this.orientation = o;
    const alpha = this.baseAlpha();
    const turn = o === 'black' ? Math.PI : 0;
    if (first) {
      this.camera.alpha = alpha;
      this.turnLights(turn);
    } else {
      const { beta, radius, target } = this.camera;
      const tween = this.animateCamera({ alpha, beta, radius, x: target.x, z: target.z });
      // As luzes giram junto com a câmera, para o mesmo lado: é o tabuleiro que vira debaixo da
      // mesma luz, e quem joga de pretas também vê as suas peças iluminadas de frente.
      const way = tween.to.alpha < tween.from.alpha ? -1 : 1;
      let to = turn;
      while (way * (to - this.lightTurn) < 0) to += way * 2 * Math.PI;
      this.lightTween = { from: this.lightTurn, to, start: tween.start, dur: tween.dur };
    }
    this.poke();
  }

  /** Volta a câmera para a vista inicial do lado de quem está embaixo. */
  resetView(): void {
    this.animateCamera({ alpha: this.baseAlpha(), beta: DEFAULT_BETA, radius: DEFAULT_RADIUS, x: 0, z: 0 });
  }

  /** Um passo de zoom pelos botões: 1 aproxima, -1 afasta, em volta do ponto para onde a câmera olha. */
  zoomBy(direction: 1 | -1): void {
    const from = this.zoom?.goal ?? this.camera.radius;
    const goal = clamp(direction > 0 ? from * ZOOM_STEP : from / ZOOM_STEP, MIN_RADIUS, MAX_RADIUS);
    this.camTween = null;
    this.zoom = { goal, focus: null };
    this.poke();
  }

  dispose(): void {
    this.disposed = true;
    for (const id of this.timers) window.clearTimeout(id);
    for (const f of this.cleanup) f();
    this.engine.stopRenderLoop();
    this.scene.dispose();
    this.engine.dispose();
  }

  // ---------- peças ----------

  private home(square: string): Vector3 {
    const { x, z } = squareToXZ(square);
    return new Vector3(x, this.look?.selected === square ? LIFT_SELECTED : 0, z);
  }

  private createPiece(code: PieceCode, square: string): Mesh {
    const kind = code[1] as PieceKind;
    const m = this.templates![kind].clone(`${code}-${square}`, null);
    m.setEnabled(true);
    m.isPickable = true;
    m.material = code[0] === 'w' ? this.whiteMat : this.blackMat;
    m.metadata = { square, code };
    // O cavalo olha para a frente: para o lado do adversário.
    if (kind === 'n') m.rotation.y = knightYaw(code[0] === 'w' ? 'w' : 'b', this.knightNose);
    m.position.copyFrom(this.home(square));
    this.shadows.addShadowCaster(m, false);
    return m;
  }

  private removePiece(m: Mesh, animate: boolean): void {
    m.isPickable = false;
    const gone = () => {
      this.shadows.removeShadowCaster(m, false);
      m.dispose();
    };
    if (!animate) {
      this.cancelTweens(m);
      gone();
      return;
    }
    const to = m.position.clone();
    to.y -= 0.15;
    this.tween(m, to, 160, { scaleTo: 0.01, done: gone });
  }

  /** Leva cada peça parada para o lugar dela (ex.: sobe a selecionada, desce a que deixou de ser). */
  private settleAll(): void {
    for (const [sq, m] of this.pieces) {
      if (this.drag?.mesh === m || this.tweens.some((t) => t.mesh === m)) continue;
      const home = this.home(sq);
      if (Vector3.DistanceSquared(m.position, home) > 1e-6) this.tween(m, home, 120);
    }
  }

  private tween(mesh: Mesh, to: Vector3, dur: number, opts: { hop?: number; scaleTo?: number; done?: () => void } = {}) {
    this.cancelTweens(mesh);
    this.tweens.push({
      mesh,
      from: mesh.position.clone(),
      to,
      start: performance.now(),
      dur,
      hop: opts.hop ?? 0,
      scaleFrom: mesh.scaling.x,
      scaleTo: opts.scaleTo ?? mesh.scaling.x,
      done: opts.done,
    });
    this.poke();
  }

  private cancelTweens(mesh: Mesh): void {
    this.tweens = this.tweens.filter((t) => t.mesh !== mesh);
  }

  private step(): void {
    const now = performance.now();
    const finished: (() => void)[] = [];
    this.tweens = this.tweens.filter((t) => {
      const p = clamp((now - t.start) / t.dur, 0, 1);
      const e = ease(p);
      Vector3.LerpToRef(t.from, t.to, e, t.mesh.position);
      if (t.hop) t.mesh.position.y += t.hop * Math.sin(Math.PI * p);
      if (t.scaleFrom !== t.scaleTo) t.mesh.scaling.setAll(t.scaleFrom + (t.scaleTo - t.scaleFrom) * e);
      if (p < 1) return true;
      if (t.done) finished.push(t.done);
      return false;
    });
    for (const f of finished) f();

    const cam = this.camera;
    const dt = Math.min(now - this.lastStep, 50);
    this.lastStep = now;
    const ct = this.camTween;
    if (ct) {
      const p = clamp((now - ct.start) / ct.dur, 0, 1);
      const e = ease(p);
      const mix = (key: keyof CameraPose) => ct.from[key] + (ct.to[key] - ct.from[key]) * e;
      cam.alpha = mix('alpha');
      cam.beta = mix('beta');
      cam.radius = mix('radius');
      cam.target.x = mix('x');
      cam.target.z = mix('z');
      if (p >= 1) this.camTween = null;
    }
    const lt = this.lightTween;
    if (lt) {
      const p = clamp((now - lt.start) / lt.dur, 0, 1);
      this.turnLights(lt.from + (lt.to - lt.from) * ease(p));
      if (p >= 1) {
        this.lightTween = null;
        // Volta para 0 ou π: o ângulo não cresce a cada virada.
        this.turnLights(Math.abs(Math.cos(lt.to) - 1) < 1e-6 ? 0 : Math.PI);
      }
    }
    const zm = this.zoom;
    if (zm) {
      const from = cam.radius;
      let radius = from + (zm.goal - from) * (1 - Math.exp(-dt / 70));
      if (Math.abs(zm.goal - radius) < 0.004) {
        radius = zm.goal;
        this.zoom = null;
      }
      if (zm.focus) {
        // O ponto do tampo sob o ponteiro fica parado na tela: a vista escorrega na direção dele.
        const k = radius / from;
        cam.target.x = zm.focus.x + (cam.target.x - zm.focus.x) * k;
        cam.target.z = zm.focus.z + (cam.target.z - zm.focus.z) * k;
      }
      cam.radius = radius;
    }
    this.frameView();

    const goal = this.zoom?.goal ?? cam.radius;
    const canIn = goal > MIN_RADIUS + 0.01;
    const canOut = goal < MAX_RADIUS - 0.01;
    const limits = `${canIn}|${canOut}`;
    if (limits !== this.zoomLimits) {
      this.zoomLimits = limits;
      this.onZoomLimits?.(canIn, canOut);
    }
  }

  // ---------- câmera ----------

  private baseAlpha(): number {
    return this.orientation === 'black' ? Math.PI / 2 : -Math.PI / 2;
  }

  /** 0 na vista inicial (ou mais longe), 1 com a câmera o mais perto possível. */
  private zoomLevel(): number {
    return clamp((DEFAULT_RADIUS - this.camera.radius) / (DEFAULT_RADIUS - MIN_RADIUS), 0, 1);
  }

  /**
   * Mantém a vista no tabuleiro: de longe a câmera olha para o centro; quanto mais perto,
   * mais longe do centro ela pode olhar, e mais alto fica o ponto para onde olha.
   */
  private frameView(): void {
    const cam = this.camera;
    const t = this.zoomLevel();
    const lim = PAN_LIMIT * t;
    const target = cam.target;
    target.x = clamp(target.x, -lim, lim);
    target.z = clamp(target.z, -lim, lim);
    target.y = TARGET_FAR_Y + (TARGET_NEAR_Y - TARGET_FAR_Y) * t;
    cam.upperBetaLimit = Math.min(MAX_BETA, Math.acos(clamp((CAMERA_FLOOR - target.y) / cam.radius, 0, 1)));
    if (cam.beta > cam.upperBetaLimit) cam.beta = cam.upperBetaLimit;
    // Dois dedos arrastando: a vista anda na velocidade dos dedos em qualquer zoom.
    cam.panningSensibility = t > 0 ? this.canvas.clientHeight / (2 * cam.radius * Math.tan(cam.fov / 2)) : 0;
  }

  /** Gira a lua, o sol e as sombras em volta do tabuleiro. */
  private turnLights(turn: number): void {
    this.lightTurn = turn;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const spin = (v: Vector3) => new Vector3(v.x * cos - v.z * sin, v.y, v.x * sin + v.z * cos);
    this.sun.direction = spin(SUN_DIRECTION);
    this.sun.position = spin(SUN_FROM);
    if (this.env) this.env.rotationY = ENV_TURN + turn;
  }

  private animateCamera(to: CameraPose): NonNullable<ChessScene['camTween']> {
    const cam = this.camera;
    cam.inertialAlphaOffset = 0;
    cam.inertialBetaOffset = 0;
    cam.inertialRadiusOffset = 0;
    cam.inertialPanningX = 0;
    cam.inertialPanningY = 0;
    this.zoom = null;
    // Gira pelo caminho mais curto.
    let alpha = cam.alpha;
    while (alpha - to.alpha > Math.PI) alpha -= 2 * Math.PI;
    while (to.alpha - alpha > Math.PI) alpha += 2 * Math.PI;
    cam.alpha = alpha;
    const tween = {
      from: { alpha, beta: cam.beta, radius: cam.radius, x: cam.target.x, z: cam.target.z },
      to,
      start: performance.now(),
      dur: 600,
    };
    this.camTween = tween;
    this.poke();
    return tween;
  }

  private onWheel = (e: WheelEvent) => {
    const cam = this.camera;
    const now = performance.now();
    // Ctrl + roda e a pinça do touchpad (que chega como Ctrl + roda) são sempre zoom.
    const explicit = e.ctrlKey || e.metaKey;
    // A página já vinha rolando quando o ponteiro passou por cima do tabuleiro: continua rolando.
    if (!explicit && now - this.lastPageWheel < 400) {
      this.lastPageWheel = now;
      return;
    }
    const delta = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
    // A pinça manda muitos passos pequenos; a roda do mouse, poucos e grandes.
    const speed = explicit && Math.abs(delta) < 40 ? 0.012 : 0.0015;
    const from = this.zoom?.goal ?? cam.radius;
    // A roda sozinha não afasta além da vista inicial: dali em diante ela rola a página.
    const farthest = explicit ? MAX_RADIUS : Math.max(DEFAULT_RADIUS, from);
    const goal = clamp(from * Math.exp(delta * speed), MIN_RADIUS, farthest);
    if (Math.abs(goal - from) < 1e-3) {
      // No limite do zoom a roda volta a rolar a página.
      if (explicit) e.preventDefault();
      else this.lastPageWheel = now;
      return;
    }
    e.preventDefault();
    const [x, y] = this.pointer(e);
    const p = this.pointOnPlane(x, y, 0);
    const edge = BOARD_W / 2;
    const focus = p ? new Vector3(clamp(p.x, -edge, edge), 0, clamp(p.z, -edge, edge)) : null;
    this.camTween = null;
    this.zoom = { goal, focus };
    this.poke();
  };

  // ---------- desenho do tampo ----------

  /** Casas de pedra com veios e rachaduras, juntas escuras e coordenadas entalhadas. */
  private drawStone(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = TEX;
    c.height = TEX;
    const ctx = c.getContext('2d')!;
    const S = SQ_PX;
    const B = BORDER_PX;
    const rnd = seeded(20261217);
    const speckle = (x: number, y: number, w: number, h: number, n: number, strength: number) => {
      for (let i = 0; i < n; i++) {
        const light = rnd() < 0.45;
        ctx.fillStyle = `rgba(${light ? '255,255,255' : '0,0,0'},${(0.03 + rnd() * strength).toFixed(3)})`;
        const r = 0.6 + rnd() * 1.8;
        ctx.fillRect(x + rnd() * w, y + rnd() * h, r, r);
      }
    };
    ctx.fillStyle = STONE_FRAME;
    ctx.fillRect(0, 0, TEX, TEX);
    speckle(0, 0, TEX, TEX, 5000, 0.07);

    for (let f = 0; f < 8; f++) {
      for (let r = 1; r <= 8; r++) {
        const x = B + f * S;
        const y = B + (8 - r) * S;
        const dark = (f + r) % 2 === 1;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, S, S);
        ctx.clip();
        ctx.fillStyle = dark ? STONE_DARK : STONE_LIGHT;
        ctx.fillRect(x, y, S, S);
        // Cada pedra tem um tom próprio, com manchas largas.
        const tone = (rnd() - 0.5) * 0.22;
        ctx.fillStyle = tone > 0 ? `rgba(255,255,255,${tone.toFixed(3)})` : `rgba(0,0,0,${(-tone).toFixed(3)})`;
        ctx.fillRect(x, y, S, S);
        for (let i = 0; i < 5; i++) {
          const cx = x + rnd() * S;
          const cy = y + rnd() * S;
          const rad = S * (0.25 + rnd() * 0.45);
          const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
          const shade = rnd() < 0.5 ? '0,0,0' : '255,255,255';
          g.addColorStop(0, `rgba(${shade},${(0.05 + rnd() * 0.09).toFixed(3)})`);
          g.addColorStop(1, `rgba(${shade},0)`);
          ctx.fillStyle = g;
          ctx.fillRect(x, y, S, S);
        }
        speckle(x, y, S, S, 110, dark ? 0.09 : 0.12);
        // Rachaduras: uma linha quebrada escura com um fio de luz ao lado.
        const cracks = rnd() < 0.55 ? (rnd() < 0.3 ? 2 : 1) : 0;
        for (let k = 0; k < cracks; k++) {
          let px = x + rnd() * S;
          let py = y + (rnd() < 0.5 ? 0 : S);
          const dir = py === y ? 1 : -1;
          const pts: [number, number][] = [[px, py]];
          const steps = 3 + Math.floor(rnd() * 4);
          for (let i = 0; i < steps; i++) {
            px += (rnd() - 0.5) * S * 0.45;
            py += dir * S * (0.1 + rnd() * 0.16);
            pts.push([px, py]);
          }
          for (const [off, style, width] of [
            [0, 'rgba(0,0,0,0.5)', 1.6],
            [1.3, 'rgba(255,255,255,0.1)', 1],
          ] as const) {
            ctx.strokeStyle = style;
            ctx.lineWidth = width;
            ctx.beginPath();
            pts.forEach(([qx, qy], i) => (i ? ctx.lineTo(qx + off, qy + off) : ctx.moveTo(qx + off, qy + off)));
            ctx.stroke();
          }
        }
        // Chanfro: luz em cima e à esquerda, sombra embaixo e à direita.
        ctx.fillStyle = 'rgba(255,255,255,0.13)';
        ctx.fillRect(x, y, S, 2);
        ctx.fillRect(x, y, 2, S);
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.fillRect(x, y + S - 3, S, 3);
        ctx.fillRect(x + S - 3, y, 3, S);
        ctx.restore();
      }
    }
    // Junta funda e filete dourado em volta das casas.
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.lineWidth = 5;
    ctx.strokeRect(B - 2.5, B - 2.5, 8 * S + 5, 8 * S + 5);
    ctx.strokeStyle = 'rgba(201,162,92,0.55)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(B - 6.5, B - 6.5, 8 * S + 13, 8 * S + 13);

    // Coordenadas dos dois lados, cada uma de pé para quem senta daquele lado.
    ctx.font = `700 ${Math.round(B * 0.62)}px ${LABEL_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const text = (t: string, x: number, y: number, flip: boolean) => {
      ctx.save();
      ctx.translate(x, y);
      if (flip) ctx.rotate(Math.PI);
      ctx.fillStyle = 'rgba(0,0,0,0.8)';
      ctx.fillText(t, 1, 1.5);
      ctx.fillStyle = LABEL;
      ctx.fillText(t, 0, 0);
      ctx.restore();
    };
    for (let i = 0; i < 8; i++) {
      const file = String.fromCharCode(97 + i);
      const cx = B + i * S + S / 2;
      text(file, cx, B + 8 * S + B / 2 + 2, false);
      text(file, cx, B / 2 - 2, true);
      const rank = String(8 - i);
      const cy = B + i * S + S / 2;
      text(rank, B / 2 - 2, cy, false);
      text(rank, TEX - B / 2 + 2, cy, true);
    }
    return c;
  }

  private drawBoard(): void {
    const look = this.look;
    if (!look) return;
    const ctx = this.tex.getContext() as unknown as CanvasRenderingContext2D;
    const S = SQ_PX;
    const B = BORDER_PX;
    this.squares ??= this.theme === 'vidro' ? drawGlassTop(TEX, SQ_PX) : this.drawStone();
    ctx.drawImage(this.squares, 0, 0);
    const marks = this.set.marks;
    // O topo da textura é a fileira 8 e a esquerda é a coluna a, como num diagrama visto pelas brancas.
    const at = (sq: string) => {
      const f = sq.charCodeAt(0) - 97;
      const r = Number(sq[1]);
      return { x: B + f * S, y: B + (8 - r) * S };
    };
    for (const sq of look.lastMove) {
      const p = at(sq);
      ctx.fillStyle = marks.lastMove;
      ctx.fillRect(p.x, p.y, S, S);
    }
    for (const sq of look.highlights) {
      const p = at(sq);
      const w = 7;
      ctx.strokeStyle = marks.check;
      ctx.lineWidth = w;
      ctx.strokeRect(p.x + w / 2, p.y + w / 2, S - w, S - w);
    }
    if (look.selected) {
      const p = at(look.selected);
      ctx.fillStyle = marks.selected;
      ctx.fillRect(p.x, p.y, S, S);
    }
    for (const sq of look.targets) {
      const p = at(sq);
      ctx.fillStyle = marks.target;
      ctx.beginPath();
      ctx.arc(p.x + S / 2, p.y + S / 2, S * 0.155, 0, Math.PI * 2);
      ctx.fill();
    }
    this.tex.update(true);
    this.poke();
  }

  // ---------- setas ----------

  private buildArrow(a: string, b: string): Mesh {
    const p = squareToXZ(a);
    const q = squareToXZ(b);
    const dx = q.x - p.x;
    const dz = q.z - p.z;
    const len = Math.hypot(dx, dz) - 0.12;
    const head = 0.42;
    const hw = 0.27;
    const w = 0.1;
    const shape = [
      [-w, 0],
      [w, 0],
      [w, len - head],
      [hw, len - head],
      [0, len],
      [-hw, len - head],
      [-w, len - head],
    ].map(([x, z]) => new Vector3(x, 0, z));
    const m = CreatePolygon('seta', { shape, sideOrientation: Mesh.DOUBLESIDE }, this.scene, earcut);
    m.position.set(p.x, 0.02, p.z);
    m.rotation.y = Math.atan2(dx, dz);
    m.material = this.arrowMat;
    m.isPickable = false;
    // Grupo de desenho próprio: a seta aparece por cima das peças, como no 2D.
    m.renderingGroupId = 1;
    return m;
  }

  // ---------- selo de classificação ----------

  private updateBadge(): void {
    const cb = this.onBadge;
    if (!cb) return;
    const sq = this.badgeSquare;
    if (!sq) {
      cb(0, 0, false);
      return;
    }
    const m = this.pieces.get(sq);
    const { x, z } = squareToXZ(sq);
    const y = m ? m.getBoundingInfo().boundingBox.maximumWorld.y + 0.2 : 0.3;
    const w = this.engine.getRenderWidth();
    const h = this.engine.getRenderHeight();
    const p = Vector3.Project(
      new Vector3(x, y, z),
      Matrix.Identity(),
      this.scene.getTransformMatrix(),
      this.camera.viewport.toGlobal(w, h),
    );
    const scale = this.canvas.clientWidth / w;
    cb(p.x * scale, p.y * scale, p.z >= 0 && p.z <= 1);
  }

  // ---------- ponteiro ----------

  private pointer(e: MouseEvent): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  /** Ponto do plano horizontal y = `height` sob o ponteiro. */
  private pointOnPlane(x: number, y: number, height: number): Vector3 | null {
    const ray = this.scene.createPickingRay(x, y, Matrix.Identity(), this.camera);
    const t = ray.intersectsPlane(new Plane(0, 1, 0, -height));
    return t === null ? null : ray.origin.add(ray.direction.scale(t));
  }

  /**
   * Ponto das casas que aparece sob o ponteiro. No tabuleiro de vidro elas ficam debaixo da
   * placa e são vistas deslocadas pela refração: vale a casa que a pessoa está vendo.
   */
  private pointOnSquares(x: number, y: number): { x: number; z: number } | null {
    const ray = this.scene.createPickingRay(x, y, Matrix.Identity(), this.camera);
    const t = ray.intersectsPlane(new Plane(0, 1, 0, 0));
    if (t === null) return null;
    const p = ray.origin.add(ray.direction.scale(t));
    return this.slab > 0 ? throughGlass(p, ray.direction, this.slab, GLASS_IOR) : p;
  }

  private pickPiece(x: number, y: number): Mesh | null {
    const hit = this.scene.pick(
      x,
      y,
      (m) => m.isPickable && m.isEnabled() && typeof m.metadata?.square === 'string',
      false,
      this.camera,
    );
    return hit?.hit && hit.pickedMesh ? (hit.pickedMesh as Mesh) : null;
  }

  private onPointer(pi: PointerInfoPre): void {
    const e = pi.event as PointerEvent;
    const [x, y] = this.pointer(e);
    switch (pi.type) {
      case PointerEventTypes.POINTERDOWN: {
        if (this.drag || this.pan) {
          pi.skipOnPointerObservable = true;
          return;
        }
        if (e.pointerType === 'mouse' && (e.button === 2 || (e.button === 0 && e.ctrlKey))) {
          // Botão direito (ou Ctrl + arrastar): com zoom, move a vista sobre o tampo. A câmera não gira.
          pi.skipOnPointerObservable = true;
          const grab = this.zoomLevel() > 0 ? this.pointOnPlane(x, y, 0) : null;
          if (grab) {
            this.zoom = null;
            this.camTween = null;
            this.pan = { id: e.pointerId, grab };
            try {
              this.canvas.setPointerCapture(e.pointerId);
            } catch {
              // sem captura o arraste ainda funciona dentro do canvas
            }
            this.canvas.style.cursor = 'move';
          }
          return;
        }
        if (e.button !== 0) return;
        const mesh = this.pickPiece(x, y);
        const p = mesh ? null : this.pointOnSquares(x, y);
        const square: string | null = mesh ? mesh.metadata.square : p ? xzToSquare(p.x, p.z) : null;
        this.down = { x: e.clientX, y: e.clientY, square, id: e.pointerId };
        if (mesh && this.handlers.canDrag(mesh.metadata.square)) {
          // A peça é nossa: o gesto vira arraste e a câmera não gira.
          pi.skipOnPointerObservable = true;
          this.cancelTweens(mesh);
          this.drag = { mesh, from: mesh.metadata.square, moved: false, id: e.pointerId };
          try {
            this.canvas.setPointerCapture(e.pointerId);
          } catch {
            // sem captura o arraste ainda funciona dentro do canvas
          }
          this.canvas.style.cursor = 'grabbing';
        }
        break;
      }
      case PointerEventTypes.POINTERMOVE: {
        const pan = this.pan;
        if (pan) {
          pi.skipOnPointerObservable = true;
          if (e.pointerId !== pan.id) return;
          const p = this.pointOnPlane(x, y, 0);
          if (p) {
            // O ponto agarrado continua embaixo do ponteiro (até onde frameView deixa a vista ir).
            const target = this.camera.target;
            target.x += pan.grab.x - p.x;
            target.z += pan.grab.z - p.z;
            this.frameView();
          }
          return;
        }
        const d = this.drag;
        if (d) {
          pi.skipOnPointerObservable = true;
          if (e.pointerId !== d.id) return;
          if (!d.moved && this.down && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 5) d.moved = true;
          if (d.moved) {
            const p = this.pointOnPlane(x, y, LIFT_DRAG);
            const lim = BOARD_W / 2 - 0.2;
            if (p) d.mesh.position.set(clamp(p.x, -lim, lim), LIFT_DRAG, clamp(p.z, -lim, lim));
          }
        } else if (e.pointerType === 'mouse' && e.buttons === 0) {
          const m = this.pickPiece(x, y);
          this.canvas.style.cursor = m && this.handlers.canDrag(m.metadata.square) ? 'grab' : '';
        }
        break;
      }
      case PointerEventTypes.POINTERUP: {
        const pan = this.pan;
        if (pan) {
          pi.skipOnPointerObservable = true;
          if (e.pointerId !== pan.id) return;
          this.pan = null;
          try {
            this.canvas.releasePointerCapture(pan.id);
          } catch {
            // já solta
          }
          this.canvas.style.cursor = '';
          return;
        }
        const d = this.drag;
        if (d) {
          pi.skipOnPointerObservable = true;
          if (e.pointerId !== d.id) return;
          this.endDrag();
          if (d.moved) {
            const to = xzToSquare(d.mesh.position.x, d.mesh.position.z);
            const ok = to !== null && to !== d.from && this.handlers.onDrop(d.from, to);
            if (ok) {
              // Normalmente a posição nova chega logo; se não chegar, a peça volta para casa.
              const v = this.positionVersion;
              this.later(() => {
                if (this.positionVersion === v) this.settleAll();
              }, 300);
            } else {
              this.settleAll();
            }
          } else {
            this.handlers.onSquareClick(d.from);
          }
        } else if (this.down && e.pointerId === this.down.id) {
          // Toque curto fora de uma peça nossa: clique na casa. Se arrastou, foi a câmera girando.
          const moved = Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y);
          if (moved < 6 && this.down.square) this.handlers.onSquareClick(this.down.square);
        }
        this.down = null;
        break;
      }
    }
  }

  private endDrag(): void {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    try {
      this.canvas.releasePointerCapture(d.id);
    } catch {
      // já solta
    }
    this.canvas.style.cursor = '';
  }

  // ---------- quadros sob demanda ----------

  private poke = () => {
    this.framesLeft = FRAMES_AFTER_CHANGE;
  };

  private isBusy(): boolean {
    const cam = this.camera;
    return (
      this.tweens.length > 0 ||
      this.camTween !== null ||
      this.lightTween !== null ||
      this.zoom !== null ||
      this.drag !== null ||
      this.pan !== null ||
      cam.inertialAlphaOffset !== 0 ||
      cam.inertialBetaOffset !== 0 ||
      cam.inertialRadiusOffset !== 0 ||
      cam.inertialPanningX !== 0 ||
      cam.inertialPanningY !== 0 ||
      this.framesLeft > 0
    );
  }

  private later(f: () => void, ms: number): void {
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      if (!this.disposed) f();
    }, ms);
    this.timers.add(id);
  }

  private listen(
    target: EventTarget,
    type: string,
    f: EventListener,
    opts?: AddEventListenerOptions,
  ): void {
    target.addEventListener(type, f, opts);
    this.cleanup.push(() => target.removeEventListener(type, f, opts));
  }
}
