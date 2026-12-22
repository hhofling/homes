import * as THREE from 'three';

let toon = false;
export const setToon = (v: boolean) => (toon = v);

let ramp: THREE.DataTexture | null = null;
function toonRamp() {
  if (!ramp) {
    ramp = new THREE.DataTexture(new Uint8Array([110, 190, 255]), 3, 1, THREE.RedFormat);
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
    ramp.needsUpdate = true;
  }
  return ramp;
}

export const MATS: Record<string, string> = {
  matt: 'Matt',
  blank: 'Blank',
  metall: 'Metall',
  glas: 'Glas',
  lyser: 'Lyser',
};

export interface MatOpts {
  vertexColors?: boolean;
  double?: boolean;
  flat?: boolean;
  back?: boolean;
}

/** Skapar ett material av den sort som användaren valt. */
export function makeMat(color: string, kind = 'matt', opacity = 1, o: MatOpts = {}): THREE.Material {
  const side = o.double ? THREE.DoubleSide : o.back ? THREE.BackSide : THREE.FrontSide;
  const common = { color, side, vertexColors: !!o.vertexColors };
  let m: THREE.Material;
  if (kind === 'fönster') {
    m = new THREE.MeshStandardMaterial({ ...common, color: '#111111', emissive: color, emissiveIntensity: 0.62, roughness: 0.5 });
  } else if (kind === 'lyser') {
    m = new THREE.MeshStandardMaterial({ ...common, color: '#111111', emissive: color, emissiveIntensity: 1.7, roughness: 0.6 });
    m.userData.glow = true;
  } else if (toon && kind !== 'glas') {
    m = new THREE.MeshToonMaterial({ ...common, gradientMap: toonRamp() });
  } else {
    const p: Record<string, [number, number]> = { matt: [0.85, 0], blank: [0.22, 0.05], metall: [0.28, 0.9], glas: [0.05, 0] };
    const [roughness, metalness] = p[kind] ?? p.matt;
    m = new THREE.MeshStandardMaterial({ ...common, roughness, metalness, flatShading: !!o.flat });
  }
  const op = kind === 'glas' ? opacity * 0.38 : opacity;
  if (op < 1) {
    m.transparent = true;
    m.opacity = op;
    m.depthWrite = op > 0.6;
  }
  m.userData.op = op;
  return m;
}
