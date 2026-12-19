import * as THREE from 'three';

// Alpha mask for the holes and worn edge of the translucent wedding veil.
function veilWear() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;
  const opacity = ctx.createLinearGradient(0, 0, 0, canvas.height);
  opacity.addColorStop(0, '#fff');
  opacity.addColorStop(0.75, '#ececec');
  opacity.addColorStop(1, '#a8a8a8');
  ctx.fillStyle = opacity;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < 41; i++) {
    const x = (i * 167 + 11) % 512;
    const y = 380 - (i * 29 % 51) * (i % 4 === 0 ? 1 : 0.32);
    const w = 1.2 + (i * 0.75 % 3.5);
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(x, y, w, w * (1.3 + Math.cos(i) ** 2), Math.sin(i) * 0.3, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillRect(x, y - w * 3, 1, w * 7);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.repeat.set(1 / 0.47, 1 / 0.97);
  map.offset.set(-0.52 / 0.47, -0.02 / 0.97);
  return map;
}

export type BridePalette = ReturnType<typeof createBridePalette>;

export function createBridePalette() {
  const loader = new THREE.TextureLoader();
  const pending: Promise<void>[] = [];
  function load(url: string) {
    let map!: THREE.Texture;
    pending.push(new Promise<void>((resolve, reject) => {
      map = loader.load(url, () => resolve(), undefined, reject);
    }));
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }

  const silk = load(new URL('./bride/brocade.webp', import.meta.url).href);
  const expressions = load(new URL('./bride/expressions.webp', import.meta.url).href);

  function material(color: number, extra: THREE.MeshStandardMaterialParameters = {}) {
    return new THREE.MeshStandardMaterial({
      color, vertexColors: true, roughness: 0.84, side: THREE.DoubleSide, ...extra,
    });
  }
  const fabric = {
    map: silk, emissiveMap: silk, emissive: 0xfff0dd, emissiveIntensity: 0.19,
    roughness: 0.73,
  };
  return {
    ready: Promise.all(pending).then(() => true, error => {
      console.error('鬼新娘贴图加载失败', error);
      return false;
    }),
    silk: material(0xfffefa, fabric),
    veil: material(0xf4c0c0, { ...fabric, alphaMap: veilWear(), alphaTest: 0.1, transparent: true, opacity: 0.89, depthWrite: false }),
    sash: material(0xc3a496, { ...fabric, emissiveIntensity: 0.046 }),
    lining: material(0xcebaa6),
    ink: material(0x33151b),
    hair: material(0x16121b, { roughness: 0.62 }),
    skin: material(0xaea29c, { emissive: 0x201d1c }),
    face: material(0xf1f7ff, {
      map: expressions, emissiveMap: expressions, emissive: 0xdfe7fa, emissiveIntensity: 0.12,
      side: THREE.FrontSide, roughness: 0.88,
    }),
    expressions,
    gold: material(0xc9a972, { metalness: 0.42, roughness: 0.4, emissive: 0x392910 }),
    bronze: material(0x795431, { metalness: 0.34, roughness: 0.52, emissive: 0x2e1709 }),
    garnet: material(0x840e17, { metalness: 0.18, roughness: 0.22, emissive: 0x440005 }),
  };
}
