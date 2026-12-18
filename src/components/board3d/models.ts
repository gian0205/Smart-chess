// Peças e tabuleiros modelados no Blender e exportados em glTF com as texturas dentro do arquivo.
//
// Conjunto dark fantasy (blender/xadrez-dark-fantasy.blend): cada objeto tem três partes, cada
// uma com o seu material: o corpo (pedra), os adornos (metal) e o que brilha (runas, cristais, olhos).
//
// Conjunto de vidro (blender/xadrez-vidro.blend): cada peça tem duas partes de vidro (corpo e
// detalhe) e uma textura com a espessura do vidro em cada ponto; o tabuleiro tem a placa de vidro
// (topo e aresta) e o que é opaco (base e aço).
import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import type { Material } from '@babylonjs/core/Materials/material';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { GLTFLoader } from '@babylonjs/loaders/glTF/2.0/glTFLoader';
import { registerGLTFExtension, unregisterGLTFExtension } from '@babylonjs/loaders/glTF/2.0/glTFLoaderExtensionRegistry';
import type { IGLTFLoaderExtension } from '@babylonjs/loaders/glTF/2.0/glTFLoaderExtension';
import type { IMaterial, ITextureInfo } from '@babylonjs/loaders/glTF/2.0/glTFLoaderInterfaces';
import '@babylonjs/loaders/glTF/2.0/Extensions/EXT_texture_webp'; // as texturas do modelo são WebP
import type { PieceKind } from '../../lib/board3d';

const NAMES: Record<PieceKind, string> = {
  p: 'SM_Xadrez_Peao',
  r: 'SM_Xadrez_Torre',
  n: 'SM_Xadrez_Cavalo',
  b: 'SM_Xadrez_Bispo',
  q: 'SM_Xadrez_Dama',
  k: 'SM_Xadrez_Rei',
};
/** Materiais do modelo, na ordem em que as partes ficam na malha montada: corpo, adorno, brilho. */
const PIECE_PARTS = ['MAT_Peca_Corpo', 'MAT_Peca_Adorno', 'MAT_Peca_Brilho'];
const FRAME_PARTS = ['MAT_Moldura_Pedra', 'MAT_Moldura_Bronze', 'MAT_Moldura_Runa'];

const GLASS_NAMES: Record<PieceKind, string> = {
  p: 'SM_Vidro_Peao',
  r: 'SM_Vidro_Torre',
  n: 'SM_Vidro_Cavalo',
  b: 'SM_Vidro_Bispo',
  q: 'SM_Vidro_Dama',
  k: 'SM_Vidro_Rei',
};
/** Partes das peças de vidro: corpo e detalhe (anéis, contas, remates). */
const GLASS_PIECE_PARTS = ['MAT_Vidro_Corpo', 'MAT_Vidro_Detalhe'];
const GLASS_BOARD = 'SM_Vidro_Tabuleiro';
/** O que é vidro no tabuleiro (topo e aresta da placa) e o que é opaco (base e aço). */
const GLASS_BOARD_GLASS = ['MAT_Vidro_Placa', 'MAT_Vidro_Aresta'];
const GLASS_BOARD_SOLID = ['MAT_Vidro_Base', 'MAT_Vidro_Aco'];

/** Peças do modelo: um molde por tipo, mais os materiais de pedra e de metal com as texturas. */
export type PieceModels = { templates: Record<PieceKind, Mesh>; body: PBRMaterial; trim: PBRMaterial };
/** Moldura do tabuleiro: a malha e os materiais de pedra e de bronze. */
export type FrameModel = { mesh: Mesh; stone: PBRMaterial; bronze: PBRMaterial };
/** Espessura do vidro: a textura (canal verde, 0 a 1) e quanto vale o 1 dela, em unidades da cena. */
export type GlassThickness = { texture: BaseTexture; max: number };
/** Peças de vidro: um molde por tipo, com as partes [corpo, detalhe], e a espessura do vidro. */
export type GlassPieceModels = { templates: Record<PieceKind, Mesh>; thickness: GlassThickness | null };
/** Tabuleiro de vidro: a placa, com as partes [topo, aresta], e o que é opaco, com as partes [base, aço]. */
export type GlassBoardModel = { glass: Mesh; solid: Mesh; base: PBRMaterial; steel: PBRMaterial };

// O vidro sai do Blender nas extensões padrão do glTF (transmissão e volume). Aqui o material de
// vidro é montado pelo site (ver glass.ts), então do arquivo só interessa a textura de espessura:
// este leitor pega a extensão de volume e guarda a textura, sem carregar as extensões completas.
const VOLUME = 'KHR_materials_volume';
type VolumeInfo = { thicknessFactor?: number; thicknessTexture?: ITextureInfo };
const thicknessOf = new WeakMap<Material, GlassThickness>();

class ThicknessReader implements IGLTFLoaderExtension {
  readonly name = VOLUME;
  enabled = true;
  private loader: GLTFLoader | null;

  constructor(loader: GLTFLoader) {
    this.loader = loader;
  }

  dispose(): void {
    this.loader = null;
  }

  loadMaterialPropertiesAsync(context: string, material: IMaterial, babylonMaterial: Material): Promise<void> | null {
    return GLTFLoader.LoadExtensionAsync<VolumeInfo>(context, material, this.name, async (extensionContext, volume) => {
      const loader = this.loader;
      if (!loader) return;
      const jobs: Promise<unknown>[] = [loader.loadMaterialPropertiesAsync(context, material, babylonMaterial)];
      const info = volume.thicknessTexture;
      if (info) {
        info.nonColorData = true;
        jobs.push(
          loader.loadTextureInfoAsync(`${extensionContext}/thicknessTexture`, info, (texture) => {
            texture.name = `${babylonMaterial.name} (espessura)`;
            thicknessOf.set(babylonMaterial, { texture, max: volume.thicknessFactor ?? 0 });
          }),
        );
      }
      await Promise.all(jobs);
    });
  }
}

// Tira o leitor anterior antes de pôr este: o módulo pode ser avaliado de novo (recarga a quente).
unregisterGLTFExtension(VOLUME);
registerGLTFExtension(VOLUME, true, (loader) => new ThicknessReader(loader));

/**
 * Junta partes de um objeto do modelo numa malha só, uma submalha por material de `order`.
 * Com `whole`, o objeto tem de ter exatamente essas partes; sem, as outras ficam onde estão.
 */
function mergeParts(container: AssetContainer, name: string, order: string[], whole = true): Mesh {
  const node = container.getNodes().find((n) => n.name === name);
  if (!node) throw new Error(`${name} não está no modelo`);
  const found = node.getChildMeshes(false).filter((m): m is Mesh => m instanceof Mesh && m.getTotalVertices() > 0);
  if (node instanceof Mesh && node.getTotalVertices() > 0) found.unshift(node);
  const parts = order.map((material) => found.find((m) => m.material?.name === material));
  if ((whole && found.length !== order.length) || !parts.every((p): p is Mesh => !!p)) {
    throw new Error(`${name} não tem as partes esperadas`);
  }
  for (const p of parts) p.computeWorldMatrix(true);
  // Já na posição do mundo: o glTF vem com outro sistema de eixos.
  const merged = Mesh.MergeMeshes(parts, true, true, undefined, true, false);
  if (!merged || merged.subMeshes.length !== order.length) throw new Error(`não foi possível montar ${name}`);
  merged.name = name;
  merged.subMeshes.forEach((sub, i) => (sub.materialIndex = i));
  merged.material = null;
  merged.isPickable = false;
  return merged;
}

function pbr(container: AssetContainer, name: string): PBRMaterial {
  const material = container.materials.find((m) => m.name === name);
  if (!(material instanceof PBRMaterial)) throw new Error(`${name} não está no modelo`);
  return material;
}

/**
 * Carrega um arquivo e deixa na cena só o que `build` devolve: as malhas montadas e os
 * materiais de `keep` (com as texturas deles). O resto do arquivo é descartado.
 */
async function load<T>(scene: Scene, url: string, keep: string[], build: (container: AssetContainer) => T): Promise<T> {
  const container = await LoadAssetContainerAsync(url, scene);
  container.addAllToScene();
  const loaded = new Set(scene.meshes);
  let unused = container.materials.filter((m) => !keep.includes(m.name));
  try {
    return build(container);
  } catch (error) {
    // Deu errado no meio: nada do arquivo fica na cena.
    for (const m of scene.meshes.slice()) if (!loaded.has(m)) m.dispose();
    unused = container.materials;
    for (const m of container.materials) thicknessOf.get(m)?.texture.dispose();
    throw error;
  } finally {
    for (const node of [...container.meshes, ...container.transformNodes]) if (!node.isDisposed()) node.dispose(true);
    for (const m of unused) m.dispose(false, true);
  }
}

/** Peças: cada molde é uma malha só, com as partes na ordem [corpo, adorno, brilho]. */
export function loadPieceModels(scene: Scene, url: string): Promise<PieceModels> {
  return load(scene, url, PIECE_PARTS.slice(0, 2), (container) => {
    const templates = {} as Record<PieceKind, Mesh>;
    for (const kind of Object.keys(NAMES) as PieceKind[]) {
      templates[kind] = mergeParts(container, NAMES[kind], PIECE_PARTS);
      templates[kind].setEnabled(false);
    }
    return { templates, body: pbr(container, PIECE_PARTS[0]), trim: pbr(container, PIECE_PARTS[1]) };
  });
}

/** Moldura do tabuleiro: uma malha com as partes [pedra, bronze, runas]. */
export function loadFrameModel(scene: Scene, url: string): Promise<FrameModel> {
  return load(scene, url, FRAME_PARTS.slice(0, 2), (container) => ({
    mesh: mergeParts(container, 'SM_Xadrez_Moldura', FRAME_PARTS),
    stone: pbr(container, FRAME_PARTS[0]),
    bronze: pbr(container, FRAME_PARTS[1]),
  }));
}

/**
 * Peças de vidro: cada molde é uma malha só, com as partes [corpo, detalhe]. Os materiais do
 * arquivo são descartados (o site monta os dele); fica a textura de espessura, uma para todas.
 */
export function loadGlassPieces(scene: Scene, url: string): Promise<GlassPieceModels> {
  return load(scene, url, [], (container) => {
    const templates = {} as Record<PieceKind, Mesh>;
    for (const kind of Object.keys(GLASS_NAMES) as PieceKind[]) {
      templates[kind] = mergeParts(container, GLASS_NAMES[kind], GLASS_PIECE_PARTS);
      templates[kind].setEnabled(false);
    }
    const found = container.materials.map((m) => thicknessOf.get(m)).filter((t): t is GlassThickness => !!t && t.max > 0);
    const thickness = found[0] ?? null;
    // Os dois materiais apontam para a mesma imagem; basta uma textura.
    for (const other of found.slice(1)) if (other.texture !== thickness?.texture) other.texture.dispose();
    return { templates, thickness };
  });
}

/** Tabuleiro de vidro: a placa e a parte opaca, em malhas separadas (só a opaca aparece através do vidro). */
export function loadGlassBoard(scene: Scene, url: string): Promise<GlassBoardModel> {
  return load(scene, url, GLASS_BOARD_SOLID, (container) => {
    const glass = mergeParts(container, GLASS_BOARD, GLASS_BOARD_GLASS, false);
    glass.name = `${GLASS_BOARD}_Vidro`;
    const solid = mergeParts(container, GLASS_BOARD, GLASS_BOARD_SOLID, false);
    solid.name = `${GLASS_BOARD}_Base`;
    return { glass, solid, base: pbr(container, GLASS_BOARD_SOLID[0]), steel: pbr(container, GLASS_BOARD_SOLID[1]) };
  });
}
