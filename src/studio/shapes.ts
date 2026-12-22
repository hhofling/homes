/** Grundformer, ritade former, terräng och lera. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Drawn } from './types';

/** Alla grundformer är ungefär 1 m stora och står på marken (y = 0). */
export function shapeGeometry(type: string): THREE.BufferGeometry {
  const up = (g: THREE.BufferGeometry, y = 0.5) => (g.translate(0, y, 0), g);
  switch (type) {
    case 'sphere':
      return up(new THREE.SphereGeometry(0.5, 40, 28));
    case 'round':
      return up(new RoundedBoxGeometry(1, 1, 1, 5, 0.14));
    case 'cylinder':
      return up(new THREE.CylinderGeometry(0.5, 0.5, 1, 48));
    case 'cone':
      return up(new THREE.ConeGeometry(0.5, 1, 48));
    case 'pyramid': {
      const g = new THREE.ConeGeometry(0.7071, 1, 4).toNonIndexed();
      g.rotateY(Math.PI / 4);
      g.computeVertexNormals();
      return up(g);
    }
    case 'capsule':
      return up(new THREE.CapsuleGeometry(0.28, 0.44, 12, 32));
    case 'torus':
      return up(new THREE.TorusGeometry(0.37, 0.13, 22, 56));
    case 'tube':
      return latheOf([[0.32, 0], [0.5, 0], [0.5, 1], [0.32, 1], [0.32, 0]]);
    case 'half':
      return new THREE.SphereGeometry(0.5, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2);
    case 'wedge':
      return extrude([[-0.5, 0], [0.5, 0], [0.5, 1]], 1, 0);
    case 'star': {
      const p: number[][] = [];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
        const r = i % 2 ? 0.23 : 0.52;
        p.push([Math.cos(a) * r, Math.sin(a) * r + 0.5]);
      }
      return extrude(p, 0.2, 0.03);
    }
    case 'heart': {
      const p: number[][] = [];
      for (let i = 0; i < 44; i++) {
        if (i !== 22 && Math.abs(i - 22) < 4) continue; // spetsen: undvik punkter som ligger för tätt
        const a = (i / 44) * Math.PI * 2;
        p.push([(16 * Math.sin(a) ** 3) / 33, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 33 + 0.52]);
      }
      return extrude(p, 0.22, 0.03);
    }
    case 'gem': {
      const g = new THREE.IcosahedronGeometry(0.5, 0);
      return up(g);
    }
    case 'plate':
      return up(new THREE.BoxGeometry(1, 0.08, 1), 0.04);
    default:
      return up(new THREE.BoxGeometry(1, 1, 1));
  }
}

function latheOf(pts: number[][], seg = 48) {
  // Dubbla hörn så att kanterna blir skarpa.
  const geo = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(Math.max(0, x), y)), seg);
  const g = geo.toNonIndexed();
  g.computeVertexNormals();
  return g;
}

function extrude(pts: number[][], depth: number, bevel: number) {
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.005, depth - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelOffset: -bevel,
    bevelSegments: 4,
    curveSegments: 12,
  });
  g.translate(0, 0, -Math.max(0.005, depth - bevel * 2) / 2);
  return g;
}

// ----- Linjer -----

/** Förenklar en frihandslinje (Ramer–Douglas–Peucker). */
export function simplify<T extends number[]>(pts: T[], tol: number): T[] {
  if (pts.length < 3) return pts;
  const a = pts[0];
  const b = pts[pts.length - 1];
  let best = 0;
  let at = -1;
  const ab = b.map((v, i) => v - a[i]);
  const l2 = ab.reduce((s, v) => s + v * v, 0);
  for (let i = 1; i < pts.length - 1; i++) {
    const ap = pts[i].map((v, j) => v - a[j]);
    const k = l2 ? Math.min(1, Math.max(0, ap.reduce((s, v, j) => s + v * ab[j], 0) / l2)) : 0;
    const d = Math.hypot(...ap.map((v, j) => v - ab[j] * k));
    if (d > best) {
      best = d;
      at = i;
    }
  }
  if (best <= tol) return [a, b];
  return [...simplify(pts.slice(0, at + 1), tol).slice(0, -1), ...simplify(pts.slice(at), tol)];
}

/** Rundar av en linje (Chaikin). */
export function soften<T extends number[]>(pts: T[], closed: boolean, rounds = 2): T[] {
  let p = pts;
  for (let r = 0; r < rounds && p.length > 2; r++) {
    const out: T[] = [];
    if (!closed) out.push(p[0]);
    const n = closed ? p.length : p.length - 1;
    for (let i = 0; i < n; i++) {
      const a = p[i];
      const b = p[(i + 1) % p.length];
      out.push(a.map((v, j) => v * 0.75 + b[j] * 0.25) as T, a.map((v, j) => v * 0.25 + b[j] * 0.75) as T);
    }
    if (!closed) out.push(p[p.length - 1]);
    p = out;
  }
  return p;
}

function inside(pts: number[][], x: number, y: number) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

function nearestOnOutline(pts: number[][], x: number, y: number): [number, number] {
  let best = Infinity;
  let out: [number, number] = [x, y];
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[j];
    const dx = pts[i][0] - ax;
    const dy = pts[i][1] - ay;
    const l = dx * dx + dy * dy;
    const k = l ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
    const px = ax + dx * k;
    const py = ay + dy * k;
    const d = (px - x) ** 2 + (py - y) ** 2;
    if (d < best) {
      best = d;
      out = [px, py];
    }
  }
  return out;
}

/** Blåser upp en kontur till en puffig form: höjden är noll vid kanten och störst i mitten. */
export function inflate(pts: number[][], opts: { bothSides: boolean; height?: number; res?: number; profile?: 'round' | 'hill' }) {
  const N = opts.res ?? 46;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const w = Math.max(...xs) - minX;
  const h = Math.max(...ys) - minY;
  const step = Math.max(w, h, 1e-3) / N;
  const nx = Math.ceil(w / step) + 3;
  const ny = Math.ceil(h / step) + 3;
  const X = (i: number) => minX + (i - 1) * step;
  const Y = (j: number) => minY + (j - 1) * step;
  const isIn = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) isIn[j * nx + i] = inside(pts, X(i), Y(j)) ? 1 : 0;
  // Löser ∇²u = −4 inuti konturen; √u ger en rund tvärsnittsform.
  const u = new Float32Array(nx * ny);
  const omega = 1.86;
  for (let it = 0; it < 160; it++) {
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const q = j * nx + i;
        if (isIn[q]) u[q] += omega * ((u[q - 1] + u[q + 1] + u[q - nx] + u[q + nx] + 4 * step * step) / 4 - u[q]);
      }
  }
  const max = Math.max(...u, 1e-9);
  const z = (q: number) => {
    const k = u[q] / max;
    if (opts.profile === 'hill') return (opts.height ?? 1) * (k * k * (3 - 2 * k));
    return opts.height !== undefined ? opts.height * Math.sqrt(k) : Math.sqrt(u[q]);
  };
  const pos: number[] = [];
  const idx: number[] = [];
  const front = new Map<number, number>();
  const back = new Map<number, number>();
  const vert = (i: number, j: number, side: 1 | -1) => {
    const q = j * nx + i;
    const map = side === 1 || !isIn[q] ? front : back;
    let v = map.get(q);
    if (v === undefined) {
      v = pos.length / 3;
      if (isIn[q]) pos.push(X(i), Y(j), z(q) * side);
      else pos.push(...nearestOnOutline(pts, X(i), Y(j)), 0);
      map.set(q, v);
    }
    return v;
  };
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      if (!(isIn[j * nx + i] || isIn[j * nx + i + 1] || isIn[(j + 1) * nx + i] || isIn[(j + 1) * nx + i + 1])) continue;
      for (const s of (opts.bothSides ? [1, -1] : [1]) as (1 | -1)[]) {
        const a = vert(i, j, s);
        const b = vert(i + 1, j, s);
        const c = vert(i + 1, j + 1, s);
        const d = vert(i, j + 1, s);
        if (s === 1) idx.push(a, b, c, a, c, d);
        else idx.push(a, c, b, a, d, c);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Ett band längs en linje på marken (väg) eller en mur med höjd. */
function ribbon(pts: number[][], width: number, height: number) {
  const n = pts.length;
  const L: number[][] = [];
  const R: number[][] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const ox = (-(b[1] - a[1]) / l) * (width / 2);
    const oz = ((b[0] - a[0]) / l) * (width / 2);
    L.push([pts[i][0] + ox, pts[i][1] + oz]);
    R.push([pts[i][0] - ox, pts[i][1] - oz]);
  }
  const pos: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  const at = (p: number[], y: number) => [p[0], y, p[1]];
  for (let i = 0; i < n - 1; i++) {
    quad(at(L[i], height), at(L[i + 1], height), at(R[i + 1], height), at(R[i], height));
    quad(at(L[i], 0), at(L[i + 1], 0), at(L[i + 1], height), at(L[i], height));
    quad(at(R[i], height), at(R[i + 1], height), at(R[i + 1], 0), at(R[i], 0));
  }
  quad(at(L[0], height), at(R[0], height), at(R[0], 0), at(L[0], 0));
  quad(at(R[n - 1], height), at(L[n - 1], height), at(L[n - 1], 0), at(R[n - 1], 0));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function drawnGeometry(d: Drawn): THREE.BufferGeometry {
  const pts = d.pts;
  switch (d.mode) {
    case 'cut':
      return extrude(pts, d.d, Math.min(0.03, d.d * 0.2));
    case 'puff': {
      const g = inflate(pts, { bothSides: true });
      g.scale(1, 1, d.d);
      g.computeVertexNormals();
      return g;
    }
    case 'lathe': {
      const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(Math.max(0.001, x), y)), 56);
      return g;
    }
    case 'pen': {
      const c = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      const g = new THREE.TubeGeometry(c, Math.min(240, Math.max(8, pts.length * 5)), d.d, 10);
      return g;
    }
    case 'lake': {
      const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))));
      g.rotateX(-Math.PI / 2);
      g.translate(0, 0.035, 0);
      return g;
    }
    case 'hill': {
      const g = inflate(pts.map(([x, z]) => [x, -z]), { bothSides: false, height: d.d, profile: 'hill', res: 40 });
      g.rotateX(-Math.PI / 2);
      return g;
    }
    case 'road':
      return ribbon(pts, d.w ?? 1.4, 0.03);
    case 'wall':
      return ribbon(pts, d.w ?? 0.2, d.d);
  }
}

// ----- Lera: former som går att dra i -----

export const CLAY_TYPES = ['sphere', 'box', 'round', 'cylinder', 'cone', 'capsule', 'torus'];

function clayBase(type: string): THREE.BufferGeometry {
  const lathe = (corners: number[][]) => {
    const out: THREE.Vector2[] = [];
    for (let i = 0; i < corners.length - 1; i++) {
      const [ax, ay] = corners[i];
      const [bx, by] = corners[i + 1];
      const n = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) * 24));
      for (let k = 0; k < n; k++) out.push(new THREE.Vector2(ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n));
    }
    const l = corners[corners.length - 1];
    out.push(new THREE.Vector2(l[0], l[1]));
    return new THREE.LatheGeometry(out, 44);
  };
  switch (type) {
    case 'box':
      return new THREE.BoxGeometry(1, 1, 1, 18, 18, 18).translate(0, 0.5, 0);
    case 'round':
      return new RoundedBoxGeometry(1, 1, 1, 9, 0.2).translate(0, 0.5, 0);
    case 'cylinder':
      return lathe([[0, 0], [0.5, 0], [0.5, 1], [0, 1]]);
    case 'cone':
      return lathe([[0, 0], [0.5, 0], [0, 1]]);
    case 'capsule': {
      const p: number[][] = [];
      for (let i = 0; i <= 12; i++) p.push([Math.sin((i / 12) * (Math.PI / 2)) * 0.28, 0.28 - Math.cos((i / 12) * (Math.PI / 2)) * 0.28]);
      for (let i = 0; i <= 12; i++) p.push([Math.cos((i / 12) * (Math.PI / 2)) * 0.28, 0.72 + Math.sin((i / 12) * (Math.PI / 2)) * 0.28]);
      return lathe(p);
    }
    case 'torus':
      return new THREE.TorusGeometry(0.37, 0.13, 20, 60).translate(0, 0.5, 0);
    default:
      return new THREE.SphereGeometry(0.5, 56, 40).translate(0, 0.5, 0);
  }
}

const clayIndex = new Map<string, THREE.BufferGeometry>();
export function clayStart(type: string): THREE.BufferGeometry {
  let g = clayIndex.get(type);
  if (!g) {
    g = clayBase(type);
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    g = mergeVertices(g, 1e-4);
    clayIndex.set(type, g);
  }
  return g.clone();
}

const SCALE = 4096;
const b64 = (a: Uint8Array) => {
  let s = '';
  for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192));
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function packClay(g: THREE.BufferGeometry) {
  const p = g.getAttribute('position').array;
  const q = new Int16Array(p.length);
  for (let i = 0; i < p.length; i++) q[i] = Math.max(-32767, Math.min(32767, Math.round(p[i] * SCALE)));
  const c = g.getAttribute('color')?.array;
  return {
    pos: b64(new Uint8Array(q.buffer)),
    col: c ? b64(Uint8Array.from(c, (v) => Math.round(Math.min(1, Math.max(0, v)) * 255))) : undefined,
  };
}

export function clayGeometry(type: string, clay: { pos: string; col?: string }) {
  const g = clayStart(type);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  try {
    const q = new Int16Array(unb64(clay.pos).buffer);
    if (q.length === p.array.length) for (let i = 0; i < q.length; i++) p.array[i] = q[i] / SCALE;
    if (clay.col) {
      const c = unb64(clay.col);
      if (c.length === p.array.length) g.setAttribute('color', new THREE.Float32BufferAttribute(Float32Array.from(c, (v) => v / 255), 3));
    }
  } catch {
    /* skadad fil: visa grundformen */
  }
  g.computeVertexNormals();
  return g;
}
