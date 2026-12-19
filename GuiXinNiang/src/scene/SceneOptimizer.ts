import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Normalizes a BufferGeometry into a merge-safe non-indexed geometry baked with `matrix`.
 * Returns null if the geometry cannot be safely merged (e.g. morph targets or missing attributes).
 */
function prepareGeometryForMerge(
  source: THREE.BufferGeometry,
  matrix: THREE.Matrix4
): THREE.BufferGeometry | null {
  if (source.morphAttributes && Object.keys(source.morphAttributes).length > 0) {
    return null;
  }
  const posAttr = source.getAttribute('position');
  const normAttr = source.getAttribute('normal');
  const uvAttr = source.getAttribute('uv');
  if (!posAttr || !normAttr || !uvAttr) {
    return null;
  }

  const geo = source.index ? source.toNonIndexed() : source.clone();

  // Keep strictly (position, normal, uv) so all geometries in a material bucket match schemas
  for (const attrName of Object.keys(geo.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      geo.deleteAttribute(attrName);
    }
  }
  geo.clearGroups();
  geo.applyMatrix4(matrix);
  return geo;
}

/**
 * Merges static meshes inside a local Group (e.g. a wardrobe door pivot) by shared material,
 * preserving local pivot coordinates for animations while slashing draw calls by 10x+.
 */
export function mergeGroupMeshesLocal(
  root: THREE.Group,
  skipRoots: Set<THREE.Object3D> = new Set()
): void {
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const relMatrix = new THREE.Matrix4();

  const buckets = new Map<
    string,
    { material: THREE.Material; layerMask: number; meshes: THREE.Mesh[] }
  >();

  const isSkipped = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== root) {
      if (skipRoots.has(cur)) return true;
      cur = cur.parent;
    }
    return false;
  };

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj instanceof THREE.SkinnedMesh || obj instanceof THREE.InstancedMesh) return;
    if (!obj.visible || Array.isArray(obj.material)) return;
    if (isSkipped(obj)) return;

    const key = `${obj.material.uuid}:${obj.layers.mask}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { material: obj.material, layerMask: obj.layers.mask, meshes: [] };
      buckets.set(key, bucket);
    }
    bucket.meshes.push(obj);
  });

  for (const bucket of buckets.values()) {
    if (bucket.meshes.length < 2) continue;

    const prepared: THREE.BufferGeometry[] = [];
    const mergedSourceMeshes: THREE.Mesh[] = [];

    for (const mesh of bucket.meshes) {
      relMatrix.multiplyMatrices(invRoot, mesh.matrixWorld);
      const g = prepareGeometryForMerge(mesh.geometry, relMatrix);
      if (g) {
        prepared.push(g);
        mergedSourceMeshes.push(mesh);
      }
    }

    if (prepared.length < 2) {
      for (const g of prepared) g.dispose();
      continue;
    }

    const merged = mergeGeometries(prepared, false);
    for (const g of prepared) g.dispose();
    if (!merged) continue;

    merged.computeBoundingSphere();
    const batchMesh = new THREE.Mesh(merged, bucket.material);
    batchMesh.layers.mask = bucket.layerMask;
    batchMesh.castShadow = false;
    batchMesh.receiveShadow = false;
    batchMesh.matrixAutoUpdate = false;
    batchMesh.updateMatrix();
    root.add(batchMesh);

    for (const oldMesh of mergedSourceMeshes) {
      oldMesh.parent?.remove(oldMesh);
      oldMesh.geometry.dispose();
    }
  }
}

/**
 * Scene-wide static draw-call batcher run once after building the mansion.
 * Merges all static single-material meshes that share a material & layer into one mesh per material,
 * while strictly leaving all animated, interactive, occluder, and puzzle objects untouched!
 */
export function optimizeStaticMansionScene(
  scene: THREE.Scene,
  dynamicOrProtectedRoots: Set<THREE.Object3D>
): void {
  scene.updateMatrixWorld(true);

  const isProtected = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== scene) {
      if (dynamicOrProtectedRoots.has(cur)) return true;
      cur = cur.parent;
    }
    return false;
  };

  const buckets = new Map<
    string,
    { material: THREE.Material; layerMask: number; meshes: THREE.Mesh[] }
  >();
  const staticRemaining: THREE.Object3D[] = [];

  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj instanceof THREE.SkinnedMesh || obj instanceof THREE.InstancedMesh) return;
    if (isProtected(obj)) return;

    if (!obj.visible || Array.isArray(obj.material) || obj.name) {
      staticRemaining.push(obj);
      return;
    }

    const key = `${obj.material.uuid}:${obj.layers.mask}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { material: obj.material, layerMask: obj.layers.mask, meshes: [] };
      buckets.set(key, bucket);
    }
    bucket.meshes.push(obj);
  });

  const batchGroup = new THREE.Group();
  batchGroup.name = 'static-merged-batches';
  batchGroup.matrixAutoUpdate = false;

  for (const bucket of buckets.values()) {
    if (bucket.meshes.length < 2) {
      staticRemaining.push(...bucket.meshes);
      continue;
    }

    const prepared: THREE.BufferGeometry[] = [];
    const mergedSourceMeshes: THREE.Mesh[] = [];

    for (const mesh of bucket.meshes) {
      const g = prepareGeometryForMerge(mesh.geometry, mesh.matrixWorld);
      if (g) {
        prepared.push(g);
        mergedSourceMeshes.push(mesh);
      } else {
        staticRemaining.push(mesh);
      }
    }

    if (prepared.length < 2) {
      for (const g of prepared) g.dispose();
      staticRemaining.push(...mergedSourceMeshes);
      continue;
    }

    const merged = mergeGeometries(prepared, false);
    for (const g of prepared) g.dispose();
    if (!merged) {
      staticRemaining.push(...mergedSourceMeshes);
      continue;
    }

    merged.computeBoundingSphere();
    const batchMesh = new THREE.Mesh(merged, bucket.material);
    batchMesh.layers.mask = bucket.layerMask;
    batchMesh.castShadow = false;
    batchMesh.receiveShadow = false;
    batchMesh.matrixAutoUpdate = false;
    batchMesh.updateMatrix();
    batchGroup.add(batchMesh);

    for (const oldMesh of mergedSourceMeshes) {
      oldMesh.parent?.remove(oldMesh);
      oldMesh.geometry.dispose();
    }
  }

  scene.add(batchGroup);

  // Freeze transform matrices on remaining static meshes to save per-frame CPU traversal
  for (const obj of staticRemaining) {
    obj.updateMatrix();
    obj.matrixAutoUpdate = false;
  }
}
