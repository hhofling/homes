/** Färdiga saker till miljöer: byggs av enkla former och slås ihop till en yta per färg. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeMat } from './mats';

type P3 = [number, number, number];
interface Opt {
  r?: P3;
  s?: P3;
  mat?: string;
}

export interface Part {
  geo: THREE.BufferGeometry;
  color: string;
  mat: string;
}

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Builder {
  private by = new Map<string, THREE.BufferGeometry[]>();
  add(geo: THREE.BufferGeometry, color: string, p: P3, o: Opt = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...p),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.r ?? [0, 0, 0]))),
      new THREE.Vector3(...(o.s ?? [1, 1, 1])),
    );
    g.applyMatrix4(m);
    const key = `${color}|${o.mat ?? 'matt'}`;
    if (!this.by.has(key)) this.by.set(key, []);
    this.by.get(key)!.push(g);
    return this;
  }
  box(w: number, h: number, d: number, p: P3, c: string, o?: Opt) {
    return this.add(new THREE.BoxGeometry(w, h, d), c, p, o);
  }
  cyl(r1: number, r2: number, h: number, p: P3, c: string, o?: Opt, seg = 18) {
    return this.add(new THREE.CylinderGeometry(r1, r2, h, seg), c, p, o);
  }
  cone(r: number, h: number, p: P3, c: string, o?: Opt, seg = 14) {
    return this.add(new THREE.ConeGeometry(r, h, seg), c, p, o);
  }
  ball(r: number, p: P3, c: string, o?: Opt, seg = 18) {
    return this.add(new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7)), c, p, o);
  }
  /** Kantig klump – buskar, stenar, trädkronor. */
  lump(r: number, p: P3, c: string, seed: number, o?: Opt, detail = 1) {
    const g = new THREE.IcosahedronGeometry(r, detail);
    const a = g.getAttribute('position');
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i);
      const y = a.getY(i);
      const z = a.getZ(i);
      const n = Math.sin((x / r) * 5.1 + seed) * Math.cos((y / r) * 4.3 + seed * 2) * Math.sin((z / r) * 4.7 + seed * 3);
      const k = 1 + n * 0.18;
      a.setXYZ(i, x * k, y * k, z * k);
    }
    g.computeVertexNormals();
    return this.add(g, c, p, o);
  }
  /** Bergstopp: samma klump, men med snöfärg ovanför en viss höjd. */
  peak(r: number, p: P3, c: string, snow: string, seed: number, s: P3, line: number) {
    const tmp = new Builder().lump(r, p, c, seed, { s }, 2).parts()[0].geo;
    const a = tmp.getAttribute('position');
    const n = tmp.getAttribute('normal');
    const out = [[], []] as number[][];
    const nor = [[], []] as number[][];
    for (let i = 0; i < a.count; i += 3) {
      const k = (a.getY(i) + a.getY(i + 1) + a.getY(i + 2)) / 3 > line ? 1 : 0;
      for (let j = i; j < i + 3; j++) {
        out[k].push(a.getX(j), a.getY(j), a.getZ(j));
        nor[k].push(n.getX(j), n.getY(j), n.getZ(j));
      }
    }
    out.forEach((v, k) => {
      if (!v.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor[k], 3));
      this.add(g, k ? snow : c, [0, 0, 0]);
    });
    return this;
  }
  parts(): Part[] {
    return [...this.by].map(([k, list]) => {
      const [color, mat] = k.split('|');
      return { geo: mergeGeometries(list)!, color, mat };
    });
  }
}

export const shade = (c: string, k: number) => {
  const col = new THREE.Color(c);
  const h = { h: 0, s: 0, l: 0 };
  col.getHSL(h);
  return `#${col.setHSL(h.h, h.s, Math.min(1, Math.max(0, h.l * k))).getHexString()}`;
};

type PropFn = (b: Builder, c1: string, c2: string) => void;

export interface PropDef {
  name: string;
  c1: string;
  c2: string;
  make: PropFn;
  group: 'natur' | 'bygg' | 'saker' | 'fordon';
  /** Ljus som följer med saken: [höjd, färg, styrka]. */
  light?: [number, string, number];
}

const WOOD = '#7a5236';

export const PROPS: Record<string, PropDef> = {
  tree: {
    name: 'Träd', c1: '#4f9a4a', c2: WOOD, group: 'natur',
    make: (b, c, w) =>
      b.cyl(0.12, 0.2, 1.7, [0, 0.85, 0], w, {}, 10)
        .cyl(0.05, 0.08, 0.8, [0.25, 1.6, 0], w, { r: [0, 0, -0.7] }, 8)
        .lump(0.95, [0, 2.55, 0], c, 1).lump(0.68, [0.62, 2.15, 0.2], c, 2).lump(0.65, [-0.55, 2.1, -0.25], shade(c, 0.88), 3).lump(0.6, [0.05, 3.2, 0.1], shade(c, 1.12), 4),
  },
  pine: {
    name: 'Gran', c1: '#2f6b46', c2: WOOD, group: 'natur',
    make: (b, c, w) => {
      b.cyl(0.1, 0.16, 0.7, [0, 0.35, 0], w, {}, 8);
      for (let i = 0; i < 4; i++) b.cone(0.98 - i * 0.2, 1.15 - i * 0.12, [0, 1.05 + i * 0.68, 0], shade(c, 0.86 + i * 0.1), { r: [0, i, 0] }, 11);
    },
  },
  birch: {
    name: 'Björk', c1: '#8fbf4d', c2: '#eeebe2', group: 'natur',
    make: (b, c, w) => {
      b.cyl(0.07, 0.11, 2.6, [0, 1.3, 0], w, {}, 10);
      for (let i = 0; i < 5; i++) b.box(0.13, 0.035, 0.05, [Math.sin(i * 2.1) * 0.06, 0.35 + i * 0.4, Math.cos(i * 2.1) * 0.07], '#33302c', { r: [0, i * 2.1, 0] });
      b.lump(0.62, [0, 2.9, 0], c, 5, { s: [1, 1.35, 1] }).lump(0.42, [0.35, 2.35, 0.1], shade(c, 0.92), 6).lump(0.4, [-0.3, 2.3, -0.12], shade(c, 1.08), 7);
    },
  },
  palm: {
    name: 'Palm', c1: '#3f9a55', c2: '#a07a4c', group: 'natur',
    make: (b, c, w) => {
      let x = 0;
      for (let i = 0; i < 8; i++) {
        x = 0.012 * i * i;
        b.cyl(0.1 - i * 0.004, 0.13 - i * 0.004, 0.42, [x, 0.2 + i * 0.38, 0], i % 2 ? w : shade(w, 0.88), { r: [0, 0, -0.024 * i] }, 9);
      }
      const y = 3.2;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        for (const [d, drop, l] of [[0.45, 0.06, 0.9], [1.12, -0.24, 0.75]] as const)
          b.ball(0.5, [x + Math.cos(a) * d, y + drop, Math.sin(a) * d], i % 2 ? c : shade(c, 0.85), { r: [0, -a, d > 1 ? -0.75 : -0.1], s: [l, 0.07, 0.3] }, 8);
      }
      for (let i = 0; i < 3; i++) b.ball(0.1, [x + Math.cos(i * 2.1) * 0.15, y - 0.12, Math.sin(i * 2.1) * 0.15], '#5d3d24', {}, 9);
    },
  },
  bush: {
    name: 'Buske', c1: '#5a9e48', c2: '#d9486a', group: 'natur',
    make: (b, c, f) => {
      b.lump(0.42, [0, 0.32, 0], c, 1).lump(0.32, [0.36, 0.24, 0.1], shade(c, 0.88), 2).lump(0.3, [-0.34, 0.24, -0.05], shade(c, 1.1), 3);
      for (let i = 0; i < 9; i++) b.ball(0.045, [Math.cos(i * 2.4) * 0.38, 0.4 + Math.sin(i * 1.7) * 0.18, 0.2 + Math.sin(i * 2.4) * 0.2], f, {}, 7);
    },
  },
  flower: {
    name: 'Blomma', c1: '#e8557a', c2: '#f7c948', group: 'natur',
    make: (b, c, m) => {
      b.cyl(0.015, 0.02, 0.42, [0, 0.21, 0], '#4a8a3f', {}, 6);
      b.ball(0.1, [0.09, 0.14, 0], '#4a8a3f', { s: [1, 0.2, 0.5], r: [0, 0, 0.5] }, 8);
      for (let i = 0; i < 6; i++) b.ball(0.065, [Math.cos((i / 6) * 6.283) * 0.085, 0.45 + Math.sin((i / 6) * 6.283) * 0.085, 0], c, { s: [1, 1, 0.45] }, 9);
      b.ball(0.055, [0, 0.45, 0.025], m, {}, 9);
    },
  },
  grass: {
    name: 'Grästuva', c1: '#6aa84f', c2: '#8fc266', group: 'natur',
    make: (b, c, d) => {
      for (let i = 0; i < 12; i++) b.cone(0.03, 0.28 + (i % 4) * 0.06, [Math.cos(i * 2.4) * 0.12, 0.14, Math.sin(i * 2.4) * 0.12], i % 3 ? c : d, { r: [Math.sin(i * 2.4) * 0.35, 0, -Math.cos(i * 2.4) * 0.35] }, 4);
    },
  },
  rock: { name: 'Sten', c1: '#8b8f94', c2: '#6f9a55', group: 'natur', make: (b, c, m) => b.lump(0.5, [0, 0.26, 0], c, 4, { s: [1.15, 0.75, 0.9] }).lump(0.24, [0.5, 0.13, 0.2], shade(c, 0.88), 6).lump(0.3, [-0.1, 0.48, -0.05], m, 2, { s: [1.15, 0.35, 0.9] }) },
  mushroom: {
    name: 'Svamp', c1: '#d23c32', c2: '#f3ead7', group: 'natur',
    make: (b, c, w) => {
      b.cyl(0.09, 0.13, 0.35, [0, 0.17, 0], w, {}, 14);
      b.add(new THREE.SphereGeometry(0.3, 22, 10, 0, 6.2832, 0, Math.PI / 2), c, [0, 0.32, 0], { s: [1, 0.85, 1] }).cyl(0.3, 0.12, 0.03, [0, 0.315, 0], w);
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4;
        const e = i ? 0.75 : 0;
        b.ball(0.045, [Math.cos(a) * Math.sin(e) * 0.3, 0.32 + Math.cos(e) * 0.26, Math.sin(a) * Math.sin(e) * 0.3], w, { s: [1, 0.6, 1] }, 8);
      }
    },
  },
  cactus: { name: 'Kaktus', c1: '#4c8f5a', c2: '#e86a9a', group: 'natur', make: (b, c, f) => b.add(new THREE.CapsuleGeometry(0.2, 1.3, 6, 12), c, [0, 0.8, 0]).add(new THREE.CapsuleGeometry(0.11, 0.45, 5, 10), c, [0.42, 1.05, 0]).add(new THREE.CapsuleGeometry(0.1, 0.2, 5, 10), c, [0.28, 0.82, 0], { r: [0, 0, 1.57] }).add(new THREE.CapsuleGeometry(0.1, 0.35, 5, 10), c, [-0.4, 1.3, 0]).add(new THREE.CapsuleGeometry(0.09, 0.2, 5, 10), c, [-0.27, 1.12, 0], { r: [0, 0, 1.57] }).ball(0.09, [0, 1.67, 0], f, {}, 9) },
  mountain: { name: 'Berg', c1: '#7d8590', c2: '#f4f7fa', group: 'natur', make: (b, c, s) => b.peak(2.6, [0, 0, 0], c, s, 3, [1.3, 1.55, 1.1], 2.6).peak(1.7, [2.3, -0.1, 0.5], shade(c, 0.88), s, 5, [1.1, 1.3, 1], 1.75) },
  cloud: { name: 'Moln', c1: '#ffffff', c2: '#e8eef5', group: 'natur', make: (b, c, d) => b.ball(0.6, [0, 0.6, 0], c).ball(0.45, [0.65, 0.48, 0.05], c).ball(0.42, [-0.62, 0.46, 0], c).ball(0.3, [1.08, 0.36, 0], d).ball(0.28, [-1.02, 0.34, 0.03], d).ball(0.4, [0.25, 0.42, 0.35], d) },
  moon: { name: 'Måne', c1: '#dcdde0', c2: '#b4b6bd', group: 'natur', make: (b, c, d) => { b.ball(1, [0, 1, 0], c, {}, 36); for (let i = 0; i < 9; i++) { const v = new THREE.Vector3(Math.sin(i * 2.4), Math.cos(i * 1.3), Math.cos(i * 2.4)).normalize(); b.ball(0.12 + (i % 3) * 0.07, [v.x * 0.93, 1 + v.y * 0.93, v.z * 0.93], d, {}, 12); } } },
  planet: { name: 'Planet', c1: '#e09a5b', c2: '#f0d6a8', group: 'natur', make: (b, c, d) => b.ball(0.8, [0, 1, 0], c, {}, 32).add(new THREE.TorusGeometry(0.72, 0.09, 8, 40), d, [0, 1.25, 0], { r: [1.57, 0, 0] }).add(new THREE.TorusGeometry(1.3, 0.14, 6, 64), d, [0, 1, 0], { r: [1.25, 0.2, 0], s: [1, 1, 0.12] }) },

  house: {
    name: 'Hus', c1: '#a8322b', c2: '#3c4149', group: 'bygg',
    make: (b, c, roof) => {
      const w = '#f6f3ec';
      b.box(4, 2.5, 3, [0, 1.35, 0], c).box(4.1, 0.2, 3.1, [0, 0.1, 0], '#9a9a98');
      const tri = new THREE.Shape([new THREE.Vector2(-1.5, 0), new THREE.Vector2(1.5, 0), new THREE.Vector2(0, 1.3)]);
      b.add(new THREE.ExtrudeGeometry(tri, { depth: 4, bevelEnabled: false }), c, [-2, 2.6, 0], { r: [0, Math.PI / 2, 0] });
      for (const s of [1, -1]) b.box(4.5, 0.1, 2.15, [0, 3.2, s * 0.83], roof, { r: [s * 0.714, 0, 0] });
      for (const x of [-2, 2]) for (const z of [-1.5, 1.5]) b.box(0.14, 2.5, 0.14, [x, 1.35, z], w);
      b.box(0.95, 1.85, 0.08, [0, 1.12, 1.52], w).box(0.78, 1.72, 0.1, [0, 1.08, 1.53], '#3f6b57').ball(0.04, [0.28, 1.1, 1.6], '#e0bd57', {}, 8).box(1.2, 0.16, 0.5, [0, 0.1, 1.75], '#9a9a98');
      const win = (x: number, y: number, z: number, ry: number) => b.box(0.9, 0.95, 0.06, [x, y, z], w, { r: [0, ry, 0] }).box(0.74, 0.79, 0.09, [x, y, z], '#ffe3a0', { r: [0, ry, 0], mat: 'lyser' }).box(0.05, 0.8, 0.11, [x, y, z], w, { r: [0, ry, 0] }).box(0.75, 0.05, 0.11, [x, y, z], w, { r: [0, ry, 0] });
      win(-1.25, 1.5, 1.52, 0); win(1.25, 1.5, 1.52, 0); win(-2.02, 1.5, 0, 1.571); win(2.02, 1.5, 0, 1.571); win(-1, 1.5, -1.52, 0); win(1, 1.5, -1.52, 0);
      b.box(0.45, 1, 0.45, [1.1, 3.7, -0.5], '#8d5a48').box(0.55, 0.1, 0.55, [1.1, 4.2, -0.5], '#5e5e60');
    },
  },
  tower: {
    name: 'Borgtorn', c1: '#a3a39d', c2: '#3b5b92', group: 'bygg',
    make: (b, c, r) => {
      b.cyl(1.1, 1.25, 4.4, [0, 2.2, 0], c, {}, 20).cyl(1.4, 1.2, 0.45, [0, 4.6, 0], shade(c, 0.9), {}, 20);
      for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; b.box(0.36, 0.4, 0.24, [Math.sin(a) * 1.27, 5, Math.cos(a) * 1.27], c, { r: [0, a, 0] }); }
      b.cone(1.05, 1.9, [0, 5.8, 0], r, {}, 20).cyl(0.025, 0.025, 1, [0, 7.1, 0], '#5a4632', {}, 6).box(0.55, 0.3, 0.02, [0.28, 7.4, 0], '#d8433a');
      b.box(0.8, 1.3, 0.2, [0, 0.65, 1.18], '#5f4330').cyl(0.4, 0.4, 0.2, [0, 1.3, 1.18], '#5f4330', { r: [1.571, 0, 0] });
      for (const [a, y] of [[0, 2.8], [1.7, 2.2], [3.3, 3.2], [4.8, 2.5]]) b.box(0.22, 0.6, 0.2, [Math.sin(a) * 1.12, y, Math.cos(a) * 1.12], '#ffd98a', { r: [0, a, 0], mat: 'lyser' });
    },
  },
  skyscraper: {
    name: 'Höghus', c1: '#6f7f93', c2: '#ffe7ad', group: 'bygg',
    make: (b, c, l) => {
      b.box(3, 9, 3, [0, 4.5, 0], c).box(3.1, 0.25, 3.1, [0, 9.05, 0], shade(c, 0.7)).box(1, 0.7, 1, [0.5, 9.5, 0], shade(c, 0.8));
      const r = rng(7);
      for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) for (let f = 0; f < 4; f++) {
        const on = r() > 0.4;
        const a = (f * Math.PI) / 2;
        const u = -1.05 + x * 0.7;
        b.box(0.45, 0.62, 0.05, [Math.cos(a) * u + Math.sin(a) * 1.5, 1.1 + y, -Math.sin(a) * u + Math.cos(a) * 1.5], on ? l : '#2c3947', { r: [0, a, 0], mat: on ? 'fönster' : 'blank' });
      }
    },
  },
  fence: { name: 'Staket', c1: '#f4f1ea', c2: '#e3dfd5', group: 'bygg', make: (b, c, d) => { for (let i = 0; i < 8; i++) b.box(0.12, 0.8, 0.04, [-0.88 + i * 0.25, 0.45, 0.03], c).cone(0.085, 0.12, [-0.88 + i * 0.25, 0.9, 0.03], c, { r: [0, 0.785, 0], s: [1, 1, 0.4] }, 4); b.box(2, 0.09, 0.04, [0, 0.28, -0.01], d).box(2, 0.09, 0.04, [0, 0.66, -0.01], d); } },
  bridge: { name: 'Bro', c1: '#9b6a41', c2: '#7a5236', group: 'bygg', make: (b, c, d) => { for (let i = 0; i < 13; i++) { const k = (i - 6) / 6; const y = 0.65 * (1 - k * k); b.box(0.3, 0.08, 1.4, [k * 1.95, y + 0.06, 0], i % 2 ? c : shade(c, 0.9), { r: [0, 0, -k * 0.62] }); if (i % 3 === 0) for (const z of [-0.66, 0.66]) b.box(0.08, 0.75, 0.08, [k * 1.95, y + 0.4, z], d); if (i < 12) { const k2 = k + 1 / 12; for (const z of [-0.66, 0.66]) b.box(0.42, 0.07, 0.1, [k2 * 1.95, 0.65 * (1 - k2 * k2) + 0.76, z], d, { r: [0, 0, -k2 * 0.62] }); } } } },
  lamp: { name: 'Gatlykta', c1: '#2d3238', c2: '#ffdf9a', group: 'bygg', light: [2.7, '#ffd08a', 9], make: (b, c, l) => b.cyl(0.05, 0.07, 2.6, [0, 1.3, 0], c).cyl(0.14, 0.18, 0.18, [0, 0.09, 0], c).ball(0.17, [0, 2.75, 0], l, { mat: 'lyser' }).cone(0.26, 0.2, [0, 2.97, 0], c).cyl(0.14, 0.1, 0.08, [0, 2.58, 0], c) },
  tent: { name: 'Tält', c1: '#e08a3c', c2: '#f3e2c3', group: 'bygg', make: (b, c, d) => { for (const s of [1, -1]) b.box(2.3, 0.04, 1.75, [0, 0.72, s * 0.5], c, { r: [s * 0.96, 0, 0] }); const t = new THREE.Shape([new THREE.Vector2(-0.98, 0), new THREE.Vector2(0.98, 0), new THREE.Vector2(0, 1.4)]); b.add(new THREE.ExtrudeGeometry(t, { depth: 0.03, bevelEnabled: false }), d, [-1.08, 0, 0], { r: [0, Math.PI / 2, 0] }).add(new THREE.ExtrudeGeometry(t, { depth: 0.03, bevelEnabled: false }), d, [1.05, 0, 0], { r: [0, Math.PI / 2, 0] }); const o = new THREE.Shape([new THREE.Vector2(-0.35, 0), new THREE.Vector2(0.35, 0), new THREE.Vector2(0, 1.1)]); b.add(new THREE.ExtrudeGeometry(o, { depth: 0.05, bevelEnabled: false }), '#5b4433', [1.06, 0, 0], { r: [0, Math.PI / 2, 0] }); } },
  stage: { name: 'Scen', c1: '#5a3f7a', c2: '#e9b949', group: 'bygg', make: (b, c, d) => { b.cyl(2, 2.1, 0.3, [0, 0.15, 0], c, {}, 48).cyl(2.12, 2.12, 0.06, [0, 0.03, 0], d, {}, 48); for (let i = 0; i < 16; i++) b.ball(0.07, [Math.cos((i / 16) * 6.283) * 2.06, 0.2, Math.sin((i / 16) * 6.283) * 2.06], d, { mat: 'lyser' }, 10); } },

  campfire: { name: 'Vedhög', c1: '#6d4a30', c2: '#8b8f94', group: 'saker', make: (b, c, s) => { for (let i = 0; i < 5; i++) b.cyl(0.055, 0.065, 0.7, [Math.cos(i * 1.257) * 0.13, 0.17, Math.sin(i * 1.257) * 0.13], i % 2 ? c : shade(c, 0.8), { r: [Math.sin(i * 1.257) * 0.95, 0, -Math.cos(i * 1.257) * -0.95] }, 9); for (let i = 0; i < 9; i++) b.lump(0.12, [Math.cos((i / 9) * 6.283) * 0.5, 0.07, Math.sin((i / 9) * 6.283) * 0.5], s, i, {}, 1); } },
  log: { name: 'Stock', c1: WOOD, c2: '#d9b58a', group: 'saker', make: (b, c, d) => b.cyl(0.2, 0.2, 1.5, [0, 0.2, 0], c, { r: [0, 0, 1.571] }, 16).cyl(0.16, 0.16, 1.52, [0, 0.2, 0], d, { r: [0, 0, 1.571] }, 16) },
  bench: { name: 'Bänk', c1: '#9a6a43', c2: '#33383e', group: 'saker', make: (b, c, d) => { for (let i = 0; i < 3; i++) b.box(1.5, 0.05, 0.13, [0, 0.44, -0.15 + i * 0.15], c); for (let i = 0; i < 2; i++) b.box(1.5, 0.13, 0.04, [0, 0.64 + i * 0.18, -0.26 - i * 0.03], c, { r: [-0.15, 0, 0] }); for (const x of [-0.6, 0.6]) b.box(0.06, 0.44, 0.42, [x, 0.21, 0], d).box(0.06, 0.5, 0.05, [x, 0.66, -0.28], d, { r: [-0.15, 0, 0] }); } },
  table: { name: 'Bord', c1: '#b98555', c2: '#8f6540', group: 'saker', make: (b, c, d) => { b.box(1.5, 0.06, 0.85, [0, 0.74, 0], c); for (const x of [-0.66, 0.66]) for (const z of [-0.34, 0.34]) b.box(0.08, 0.72, 0.08, [x, 0.36, z], d); } },
  chair: { name: 'Stol', c1: '#c9925c', c2: '#8f6540', group: 'saker', make: (b, c, d) => { b.box(0.46, 0.05, 0.46, [0, 0.43, 0], c).box(0.46, 0.3, 0.04, [0, 0.8, -0.21], c); for (const x of [-0.19, 0.19]) { b.box(0.05, 0.42, 0.05, [x, 0.21, 0.19], d).box(0.05, 0.92, 0.05, [x, 0.46, -0.21], d); } } },
  sofa: { name: 'Soffa', c1: '#4f7a8c', c2: '#e9c46a', group: 'saker', make: (b, c, d) => { b.box(2, 0.3, 0.85, [0, 0.25, 0], c).box(2, 0.5, 0.22, [0, 0.62, -0.34], c); for (const x of [-0.92, 0.92]) b.box(0.2, 0.4, 0.85, [x, 0.45, 0], shade(c, 0.88)); for (const x of [-0.42, 0.42]) b.box(0.8, 0.12, 0.62, [x, 0.45, 0.08], shade(c, 1.12)); b.box(0.36, 0.34, 0.12, [-0.6, 0.66, -0.14], d, { r: [-0.25, 0.2, 0.1] }); } },
  bed: { name: 'Säng', c1: '#6c8ebf', c2: '#f7f5f0', group: 'saker', make: (b, c, w) => b.box(1.5, 0.28, 2.1, [0, 0.24, 0], WOOD).box(1.42, 0.2, 2.02, [0, 0.45, 0], w).box(1.5, 0.12, 1.35, [0, 0.54, 0.34], c).box(1.5, 0.9, 0.08, [0, 0.55, -1.05], WOOD).box(0.55, 0.14, 0.36, [-0.35, 0.6, -0.76], w).box(0.55, 0.14, 0.36, [0.35, 0.6, -0.76], w) },
  crate: { name: 'Låda', c1: '#c08d54', c2: '#94683b', group: 'saker', make: (b, c, d) => { b.box(0.74, 0.74, 0.74, [0, 0.4, 0], c); for (const x of [-0.37, 0.37]) for (const y of [0.04, 0.76]) b.box(0.08, 0.08, 0.8, [x, y, 0], d).box(0.8, 0.08, 0.08, [0, y, x], d); for (const x of [-0.37, 0.37]) for (const z of [-0.37, 0.37]) b.box(0.08, 0.8, 0.08, [x, 0.4, z], d); } },
  chest: { name: 'Skattkista', c1: '#8a5a33', c2: '#e6b93e', group: 'saker', make: (b, c, g) => b.box(1, 0.45, 0.6, [0, 0.23, 0], c).add(new THREE.CylinderGeometry(0.3, 0.3, 1, 20, 1, false, 0, Math.PI), c, [0, 0.45, 0], { r: [0, 0, 1.571], s: [0.85, 1, 1] }).box(0.09, 0.47, 0.63, [-0.36, 0.24, 0], g, { mat: 'metall' }).box(0.09, 0.47, 0.63, [0.36, 0.24, 0], g, { mat: 'metall' }).box(0.16, 0.18, 0.05, [0, 0.45, 0.31], g, { mat: 'metall' }) },
  gift: { name: 'Present', c1: '#cf3f4a', c2: '#f4d35e', group: 'saker', make: (b, c, r) => b.box(0.6, 0.5, 0.6, [0, 0.25, 0], c).box(0.66, 0.12, 0.66, [0, 0.52, 0], c).box(0.12, 0.6, 0.68, [0, 0.3, 0], r).box(0.68, 0.6, 0.12, [0, 0.3, 0], r).add(new THREE.TorusGeometry(0.1, 0.03, 8, 18), r, [0.1, 0.67, 0], { r: [0, 0, 0.5] }).add(new THREE.TorusGeometry(0.1, 0.03, 8, 18), r, [-0.1, 0.67, 0], { r: [0, 0, -0.5] }) },
  football: { name: 'Fotboll', c1: '#ffffff', c2: '#22262b', group: 'saker', make: (b, c, d) => { b.ball(0.24, [0, 0.24, 0], c, {}, 26); const t = (1 + Math.sqrt(5)) / 2; for (const s of [1, -1]) for (const u of [1, -1]) for (const v of [[0, s, u * t], [s, u * t, 0], [u * t, 0, s]]) { const n = new THREE.Vector3(...(v as P3)).normalize(); b.ball(0.085, [n.x * 0.175, 0.24 + n.y * 0.175, n.z * 0.175], d, {}, 10); } } },
  balloon: { name: 'Ballong', c1: '#e84f5f', c2: '#f3f3f3', group: 'saker', make: (b, c, s) => b.ball(0.26, [0, 1.25, 0], c, { s: [1, 1.18, 1], mat: 'blank' }, 24).cone(0.05, 0.07, [0, 0.93, 0], c).cyl(0.006, 0.006, 0.9, [0, 0.47, 0], s, {}, 5) },
  sword: { name: 'Svärd', c1: '#cfd6dd', c2: '#c79a35', group: 'saker', make: (b, c, g) => b.box(0.075, 0.85, 0.02, [0, 0.55, 0], c, { mat: 'metall' }).cone(0.053, 0.14, [0, 1.04, 0], c, { r: [0, 0.785, 0], s: [1, 1, 0.3], mat: 'metall' }, 4).box(0.28, 0.05, 0.06, [0, 0.12, 0], g, { mat: 'metall' }).cyl(0.022, 0.022, 0.2, [0, 0, 0], '#5a3a26', {}, 10).ball(0.04, [0, -0.12, 0], g, { mat: 'metall' }) },
  wand: { name: 'Trollspö', c1: '#4a2f22', c2: '#ffe27a', group: 'saker', make: (b, c, g) => b.cyl(0.012, 0.022, 0.55, [0, 0.2, 0], c, {}, 9).ball(0.05, [0, 0.5, 0], g, { mat: 'lyser' }, 12) },
  guitar: { name: 'Gitarr', c1: '#c46b2c', c2: '#3a2417', group: 'saker', make: (b, c, d) => b.ball(0.2, [0, 0, 0], c, { s: [1, 1, 0.28] }).ball(0.155, [0, 0.24, 0], c, { s: [1, 1, 0.36] }).cyl(0.06, 0.06, 0.02, [0, 0.13, 0.055], d, { r: [1.571, 0, 0] }).box(0.05, 0.62, 0.035, [0, 0.62, 0.03], d).box(0.09, 0.15, 0.03, [0, 0.98, 0.02], c) },
  snowman: { name: 'Snögubbe', c1: '#fbfdff', c2: '#d8433a', group: 'saker', make: (b, c, s) => { b.ball(0.48, [0, 0.44, 0], c).ball(0.34, [0, 1.08, 0], c).ball(0.24, [0, 1.56, 0], c).cone(0.04, 0.24, [0, 1.55, 0.32], '#f0862d', { r: [1.571, 0, 0] }).add(new THREE.TorusGeometry(0.22, 0.055, 8, 24), s, [0, 1.36, 0], { r: [1.571, 0, 0] }).box(0.1, 0.36, 0.05, [0.12, 1.17, 0.32], s, { r: [-0.15, 0, 0.1] }).cyl(0.17, 0.17, 0.26, [0, 1.9, 0], '#23262b').cyl(0.27, 0.27, 0.03, [0, 1.77, 0], '#23262b'); for (const x of [-0.08, 0.08]) b.ball(0.028, [x, 1.62, 0.215], '#1b1d20', {}, 8); for (let i = 0; i < 3; i++) b.ball(0.03, [0, 0.95 + i * 0.13, 0.325 - Math.abs(i - 1) * 0.015], '#1b1d20', {}, 8); for (const x of [-1, 1]) b.cyl(0.018, 0.024, 0.65, [x * 0.55, 1.22, 0], '#5a4030', { r: [0, 0, x * -1.05] }, 6); } },

  car: {
    name: 'Bil', c1: '#d8433a', c2: '#24303b', group: 'fordon',
    make: (b, c, g) => {
      const side = new THREE.Shape();
      side.moveTo(-1.5, 0.35); side.lineTo(1.5, 0.35); side.lineTo(1.52, 0.7); side.quadraticCurveTo(1.4, 0.86, 0.85, 0.9); side.lineTo(-1.35, 0.94); side.quadraticCurveTo(-1.55, 0.8, -1.5, 0.35);
      b.add(new THREE.ExtrudeGeometry(side, { depth: 1.2, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 3 }), c, [0.6, 0, 0], { r: [0, -Math.PI / 2, 0], mat: 'blank' });
      const cab = new THREE.Shape([new THREE.Vector2(-1.1, 0.9), new THREE.Vector2(0.65, 0.9), new THREE.Vector2(0.22, 1.36), new THREE.Vector2(-0.85, 1.36)]);
      b.add(new THREE.ExtrudeGeometry(cab, { depth: 1.08, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }), g, [0.54, 0, 0], { r: [0, -Math.PI / 2, 0], mat: 'blank' });
      b.box(1.1, 0.06, 1.05, [0, 1.42, -0.32], c, { mat: 'blank' });
      for (const x of [-0.62, 0.62]) { for (const z of [-0.92, 0.92]) b.cyl(0.32, 0.32, 0.2, [x, 0.32, z], '#1d2024', { r: [0, 0, 1.571] }, 24).cyl(0.17, 0.17, 0.22, [x, 0.32, z], '#c9ced4', { r: [0, 0, 1.571], mat: 'metall' }, 16); b.ball(0.11, [x * 0.75, 0.66, 1.55], '#fff3c4', { s: [1, 1, 0.5], mat: 'lyser' }).box(0.2, 0.1, 0.05, [x * 0.8, 0.72, -1.57], '#ff4a3d', { mat: 'lyser' }); }
      b.box(1.35, 0.12, 0.1, [0, 0.4, 1.55], '#c9ced4').box(1.35, 0.12, 0.1, [0, 0.4, -1.55], '#c9ced4');
    },
  },
  rocket: { name: 'Raket', c1: '#f2f3f5', c2: '#d8433a', group: 'fordon', make: (b, c, r) => { b.add(new THREE.LatheGeometry([[0.28, 0.4], [0.46, 0.75], [0.52, 1.4], [0.48, 2.2], [0.3, 2.85]].map(([x, y]) => new THREE.Vector2(x, y)), 32), c, [0, 0, 0], { mat: 'blank' }).add(new THREE.LatheGeometry([[0.3, 2.85], [0.17, 3.2], [0.001, 3.5]].map(([x, y]) => new THREE.Vector2(x, y)), 32), r, [0, 0, 0], { mat: 'blank' }).cyl(0.26, 0.34, 0.25, [0, 0.3, 0], '#4b5159', { mat: 'metall' }); const fin = new THREE.Shape([new THREE.Vector2(0.4, 1.3), new THREE.Vector2(0.98, 0.5), new THREE.Vector2(0.98, 0), new THREE.Vector2(0.38, 0.6)]); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + 0.785; b.add(new THREE.ExtrudeGeometry(fin, { depth: 0.07, bevelEnabled: false }), r, [Math.sin(a) * -0.035, 0, Math.cos(a) * -0.035], { r: [0, a, 0] }); } b.add(new THREE.TorusGeometry(0.2, 0.05, 10, 28), r, [0, 2, 0.48]).ball(0.19, [0, 2, 0.45], '#7cc4ea', { s: [1, 1, 0.4], mat: 'blank' }); } },
  plane: { name: 'Flygplan', c1: '#f3b23a', c2: '#3d6fa8', group: 'fordon', make: (b, c, d) => b.ball(0.42, [0, 0.8, 0], c, { s: [1, 1, 3.4], mat: 'blank' }, 28).box(3.6, 0.08, 0.6, [0, 0.72, 0.3], d).box(1.3, 0.06, 0.36, [0, 0.95, -1.25], d).box(0.07, 0.65, 0.42, [0, 1.25, -1.22], d, { r: [-0.25, 0, 0] }).ball(0.26, [0, 1.12, 0.35], '#9ad0ee', { s: [1, 0.8, 1.7], mat: 'blank' }).ball(0.1, [0, 0.8, 1.45], '#2b3036').box(1.15, 0.11, 0.03, [0, 0.8, 1.5], '#2b3036', { r: [0, 0, 0.6] }).cyl(0.16, 0.16, 0.1, [-0.35, 0.16, 0.45], '#1d2024', { r: [0, 0, 1.571] }).cyl(0.16, 0.16, 0.1, [0.35, 0.16, 0.45], '#1d2024', { r: [0, 0, 1.571] }).box(0.05, 0.4, 0.05, [-0.33, 0.35, 0.45], '#2b3036').box(0.05, 0.4, 0.05, [0.33, 0.35, 0.45], '#2b3036') },
  boat: { name: 'Segelbåt', c1: '#b5673a', c2: '#fbf8f0', group: 'fordon', make: (b, c, s) => { const hull = new THREE.SphereGeometry(1, 28, 12, 0, 6.2832, Math.PI / 2, Math.PI / 2); b.add(hull, c, [0, 0.45, 0], { s: [0.55, 0.5, 1.5] }).cyl(0.99, 0.99, 0.05, [0, 0.45, 0], shade(c, 1.25), { s: [0.55, 1, 1.5] }, 28).cyl(0.035, 0.045, 2.6, [0, 1.7, 0.15], WOOD, {}, 8); const m = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(1.2, 0), new THREE.Vector2(0, 2)]); b.add(new THREE.ExtrudeGeometry(m, { depth: 0.02, bevelEnabled: false }), s, [0.01, 0.9, 0.08], { r: [0, Math.PI / 2, 0] }); const j = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(-0.95, 0), new THREE.Vector2(0, 1.6)]); b.add(new THREE.ExtrudeGeometry(j, { depth: 0.02, bevelEnabled: false }), shade(s, 0.93), [0.01, 0.9, 0.24], { r: [0, Math.PI / 2, 0] }).box(0.36, 0.2, 0.01, [0.18, 2.95, 0.15], '#d8433a'); } },
  ufo: { name: 'Rymdskepp', c1: '#aab4c0', c2: '#7ef0c0', group: 'fordon', make: (b, c, g) => { b.ball(1.2, [0, 0.6, 0], c, { s: [1, 0.24, 1], mat: 'metall' }, 36).ball(0.55, [0, 0.75, 0], '#9adcf2', { s: [1, 0.85, 1], mat: 'glas' }, 24); for (let i = 0; i < 12; i++) b.ball(0.08, [Math.cos((i / 12) * 6.283) * 1.05, 0.57, Math.sin((i / 12) * 6.283) * 1.05], g, { mat: 'lyser' }, 10); b.cyl(0.4, 0.55, 0.12, [0, 0.33, 0], g, { mat: 'lyser' }); } },
};

const cache = new Map<string, Part[]>();
export function propParts(type: string, c1?: string, c2?: string): Part[] {
  const def = PROPS[type] ?? PROPS.crate;
  const a = c1 ?? def.c1;
  const b = c2 ?? def.c2;
  const key = `${type}|${a}|${b}`;
  let parts = cache.get(key);
  if (!parts) {
    const bld = new Builder();
    def.make(bld, a, b);
    parts = bld.parts();
    for (const p of parts) p.geo.userData.shared = true;
    if (cache.size > 160) cache.clear();
    cache.set(key, parts);
  }
  return parts;
}

export function propGroup(type: string, c1?: string, c2?: string, mat = 'matt', opacity = 1): THREE.Group {
  const g = new THREE.Group();
  for (const p of propParts(type, c1, c2)) {
    const m = new THREE.Mesh(p.geo, makeMat(p.color, p.mat === 'matt' ? mat : p.mat, opacity, { double: type === 'boat' || type === 'rocket' }));
    m.castShadow = p.mat !== 'glas';
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

/** Många likadana saker på en gång (utströdda träd, gräs, stenar …). */
export function instanced(type: string, items: { x: number; y: number; z: number; r: number; s: number }[], c1?: string, c2?: string): THREE.Group {
  const g = new THREE.Group();
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (const p of propParts(type, c1, c2)) {
    const m = new THREE.InstancedMesh(p.geo, makeMat(p.color, p.mat), items.length);
    items.forEach((it, i) => m.setMatrixAt(i, m4.compose(new THREE.Vector3(it.x, it.y, it.z), q.setFromAxisAngle(up, it.r), new THREE.Vector3(it.s, it.s, it.s))));
    m.castShadow = true;
    m.receiveShadow = true;
    m.computeBoundingSphere();
    g.add(m);
  }
  return g;
}
