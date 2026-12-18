// Peças e moldura do tabuleiro modeladas no Blender (blender/xadrez-dark-fantasy.blend) e
// exportadas em glTF com as texturas dentro do arquivo. Cada objeto tem três partes, cada uma
// com o seu material: o corpo (pedra), os adornos (metal) e o que brilha (runas, cristais, olhos).
import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import '@babylonjs/loaders/glTF/2.0/glTFLoader';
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

/** Peças do modelo: um molde por tipo, mais os materiais de pedra e de metal com as texturas. */
export type PieceModels = { templates: Record<PieceKind, Mesh>; body: PBRMaterial; trim: PBRMaterial };
/** Moldura do tabuleiro: a malha e os materiais de pedra e de bronze. */
export type FrameModel = { mesh: Mesh; stone: PBRMaterial; bronze: PBRMaterial };

/** Junta as partes de um objeto do modelo numa malha só, uma submalha por material de `order`. */
function mergeParts(container: AssetContainer, name: string, order: string[]): Mesh {
  const node = container.getNodes().find((n) => n.name === name);
  if (!node) throw new Error(`${name} não está no modelo`);
  const found = node.getChildMeshes(false).filter((m): m is Mesh => m instanceof Mesh && m.getTotalVertices() > 0);
  if (node instanceof Mesh && node.getTotalVertices() > 0) found.unshift(node);
  const parts = order.map((material) => found.find((m) => m.material?.name === material));
  if (found.length !== order.length || !parts.every((p): p is Mesh => !!p)) {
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
