// Tema de vidro do tabuleiro 3D: a "foto" da cena que o vidro deixa ver, o material de vidro e
// o desenho das casas. As peças e a placa vêm de blender/xadrez-vidro.blend.
//
// O vidro não é transparente de verdade (isso exigiria ordenar tudo o que é transparente): cada
// peça é opaca e pinta na sua superfície um pedaço da foto do que está atrás dela, deslocado e
// tingido conforme a espessura do vidro naquele ponto. É a mesma técnica da extensão de
// transmissão do glTF, montada à mão para a foto conter só o que interessa aqui.
import type { Scene } from '@babylonjs/core/scene';
import { Constants } from '@babylonjs/core/Engines/constants';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { seeded } from '../../lib/board3d';

/** Espessura da placa de vidro do tabuleiro (T.ESP em blender/scripts/vidro_tabuleiro.py). */
export const SLAB = 0.16;
/** Índice de refração do vidro comum. */
export const GLASS_IOR = 1.5;
/** A foto acompanha o tamanho do canvas até este limite (lado maior, em pixels). */
const CAPTURE_MAX = 4096;
/**
 * Até este tanto de pixels a foto é antisserrilhada. Acima disso não compensa a memória: nela
 * quase tudo é textura (as casas), e o pouco de borda que tem fica pequeno numa tela grande.
 */
const SMOOTH_PIXELS = 2_500_000;
/**
 * Cor que o vidro mostra onde não há nada atrás dele (o canvas é transparente e ali aparece a
 * página): a do meio do fundo de estúdio que o CSS põe atrás do tabuleiro de vidro.
 */
const BACKDROP = '#3b4450';

/** Espessura do vidro: um número fixo (unidades da cena) ou a textura lida do modelo. */
export type GlassDepth = number | { texture: BaseTexture; max: number };

export type GlassLook = {
  /** 0 = polido, 1 = fosco; o fosco também embaça o que se vê através do vidro. */
  roughness: number;
  /** Quanto do que se vê é o que está atrás do vidro; o resto é a cor leitosa `milk`. */
  clarity: number;
  milk?: Color3;
  /** Cor que a luz ganha depois de atravessar `reach` unidades de vidro. */
  tint: Color3;
  reach: number;
};

type Size = { width: number; height: number };

function captureSize(scene: Scene): Size {
  const engine = scene.getEngine();
  const w = Math.max(engine.getRenderWidth(), 16);
  const h = Math.max(engine.getRenderHeight(), 16);
  const k = Math.min(1, Math.min(CAPTURE_MAX, engine.getCaps().maxTextureSize) / Math.max(w, h));
  return { width: Math.round(w * k), height: Math.round(h * k) };
}

const samplesFor = (size: Size) => (size.width * size.height > SMOOTH_PIXELS ? 1 : 4);

/**
 * Foto da cena sem os vidros, tirada a cada quadro do ponto de vista da câmera. Quem a cria
 * diz o que entra nela (`renderList`) e a redimensiona junto com o canvas (`fitCapture`).
 */
export function createCapture(scene: Scene): RenderTargetTexture {
  const caps = scene.getEngine().getCaps();
  // Valores de luz sem compressão quando a placa de vídeo deixa; senão, 8 bits por cor.
  const half = caps.textureHalfFloatRender && caps.textureHalfFloatLinearFiltering;
  const size = captureSize(scene);
  const capture = new RenderTargetTexture('fundo-do-vidro', size, scene, {
    generateMipMaps: true, // os níveis menores são o embaçado do vidro fosco
    type: half ? Constants.TEXTURETYPE_HALF_FLOAT : Constants.TEXTURETYPE_UNSIGNED_BYTE,
  });
  capture.ignoreCameraViewport = true;
  capture.renderList = [];
  const clear = Color3.FromHexString(BACKDROP).toLinearSpace();
  capture.clearColor = new Color4(clear.r, clear.g, clear.b, 1);
  // A foto guarda luz, não cor de tela: o material de vidro aplica o mapa de tons depois.
  capture.gammaSpace = false;
  capture.disableImageProcessing = true;
  capture.lodGenerationScale = 1;
  capture.lodGenerationOffset = -4;
  capture.samples = samplesFor(size);
  capture.renderParticles = false;
  capture.renderSprites = false;
  scene.customRenderTargets.push(capture);
  return capture;
}

/** Ajusta a foto ao tamanho atual do canvas. */
export function fitCapture(scene: Scene, capture: RenderTargetTexture): void {
  const size = captureSize(scene);
  if (capture.getRenderWidth() === size.width && capture.getRenderHeight() === size.height) return;
  capture.resize(size);
  capture.samples = samplesFor(size);
}

/** Material de vidro maciço: reflete o ambiente e mostra, deslocado e tingido, o que está atrás. */
export function glassMaterial(scene: Scene, name: string, capture: RenderTargetTexture, look: GlassLook, depth: GlassDepth): PBRMaterial {
  const m = new PBRMaterial(name, scene);
  m.metallic = 0;
  m.roughness = look.roughness;
  m.albedoColor = look.milk ?? Color3.White();
  m.indexOfRefraction = GLASS_IOR;
  const inside = m.subSurface;
  inside.isRefractionEnabled = true;
  inside.refractionIntensity = look.clarity;
  inside.refractionTexture = capture;
  inside.volumeIndexOfRefraction = GLASS_IOR;
  // A espessura diz quanto a imagem de trás se desloca e quanto o vidro escurece.
  inside.useThicknessAsDepth = true;
  inside.minimumThickness = 0;
  if (typeof depth === 'number') {
    inside.maximumThickness = depth;
  } else {
    inside.thicknessTexture = depth.texture;
    inside.useGltfStyleTextures = true; // no glTF a espessura vem no canal verde
    inside.maximumThickness = depth.max;
  }
  inside.tintColor = look.tint;
  inside.tintColorAtDistance = look.reach;
  return m;
}

// Acabamentos do conjunto. Brancas: vidro jateado com os detalhes polidos. Pretas: vidro fumê
// polido com os detalhes foscos. Assim os lados não se confundem nem sobre casa clara nem escura.
const CLEAR_TINT = new Color3(0.9, 0.95, 1);
const SMOKE_TINT = new Color3(0.16, 0.19, 0.24);
export const GLASS = {
  whiteBody: { roughness: 0.5, clarity: 0.7, milk: new Color3(0.93, 0.96, 1), tint: CLEAR_TINT, reach: 1.5 },
  whiteTrim: { roughness: 0.04, clarity: 1, tint: CLEAR_TINT, reach: 1.5 },
  blackBody: { roughness: 0.05, clarity: 1, tint: SMOKE_TINT, reach: 0.22 },
  blackTrim: { roughness: 0.45, clarity: 0.85, milk: new Color3(0.2, 0.22, 0.26), tint: SMOKE_TINT, reach: 0.22 },
  /** Topo da placa: vidro limpo, quase sem cor. */
  slab: { roughness: 0.03, clarity: 1, tint: new Color3(0.8, 0.93, 0.88), reach: 2 },
  /** Aresta da placa: o corte do vidro, acetinado e esverdeado. */
  slabEdge: { roughness: 0.22, clarity: 1, tint: new Color3(0.35, 0.72, 0.55), reach: 0.8 },
} satisfies Record<string, GlassLook>;

// ---------- desenho das casas ----------

const FROSTED = '#c3d1d9';
const SMOKED = '#40546a';
const BAND = '#8e9faa';
const ETCHED = 'rgba(255, 255, 255, 0.92)';
const LABEL_FONT = "'Schibsted Grotesk', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

/**
 * Casas de vidro (jateadas contra fumê), com os cortes polidos entre elas e as coordenadas
 * gravadas na faixa em volta. `size` é o lado da textura e `square` o de uma casa, em pixels.
 */
export function drawGlassTop(size: number, square: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const S = square;
  const B = (size - 8 * S) / 2;
  const rnd = seeded(20261218);
  /** Grão do jateado: pontinhos claros e escuros. */
  const grain = (x: number, y: number, w: number, h: number, n: number, strength: number) => {
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '20,40,60'},${(0.02 + rnd() * strength).toFixed(3)})`;
      const r = 0.6 + rnd() * 1.4;
      ctx.fillRect(x + rnd() * w, y + rnd() * h, r, r);
    }
  };
  ctx.fillStyle = BAND;
  ctx.fillRect(0, 0, size, size);
  grain(0, 0, size, size, 9000, 0.05);

  for (let f = 0; f < 8; f++) {
    for (let r = 1; r <= 8; r++) {
      const x = B + f * S;
      const y = B + (8 - r) * S;
      const dark = (f + r) % 2 === 1;
      ctx.fillStyle = dark ? SMOKED : FROSTED;
      ctx.fillRect(x, y, S, S);
      if (dark) {
        // Fumê polido: um brilho que escorre de um canto ao outro.
        const g = ctx.createLinearGradient(x, y, x + S, y + S);
        g.addColorStop(0, 'rgba(255,255,255,0.09)');
        g.addColorStop(0.5, 'rgba(255,255,255,0)');
        g.addColorStop(1, 'rgba(0,0,0,0.12)');
        ctx.fillStyle = g;
        ctx.fillRect(x, y, S, S);
      } else {
        grain(x, y, S, S, 260, 0.07);
      }
    }
  }
  // Cortes polidos entre as casas e o filete em volta delas.
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 1; i < 8; i++) {
    ctx.moveTo(B + i * S, B);
    ctx.lineTo(B + i * S, B + 8 * S);
    ctx.moveTo(B, B + i * S);
    ctx.lineTo(B + 8 * S, B + i * S);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(20,35,50,0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(B - 1.5, B - 1.5, 8 * S + 3, 8 * S + 3);
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(B - 5, B - 5, 8 * S + 10, 8 * S + 10);

  // Coordenadas gravadas, dos dois lados, cada uma de pé para quem senta daquele lado.
  ctx.font = `600 ${Math.round(B * 0.6)}px ${LABEL_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const text = (t: string, x: number, y: number, flip: boolean) => {
    ctx.save();
    ctx.translate(x, y);
    if (flip) ctx.rotate(Math.PI);
    ctx.fillStyle = 'rgba(20,35,50,0.4)';
    ctx.fillText(t, 1, 1.5);
    ctx.fillStyle = ETCHED;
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
    text(rank, size - B / 2 + 2, cy, true);
  }
  return c;
}
