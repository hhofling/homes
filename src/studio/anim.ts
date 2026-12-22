/** Räknar ut var allt är vid en viss tid. Rena funktioner, så att tidslinjen kan dras fram och tillbaka. */
import type { CamKey, Doc, Key, Obj, Pose, V3 } from './types';

export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const smooth = (k: number) => k * k * (3 - 2 * k);
const lerp3 = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

const TAU = Math.PI * 2;
/** Vinkeln b uttryckt så nära a som möjligt. */
export const nearAngle = (b: number, a: number) => b + Math.round((a - b) / TAU) * TAU;
const lerpAngle = (a: number, b: number, k: number) => lerp(a, nearAngle(b, a), k);

function bounce(k: number) {
  const n = 7.5625;
  const d = 2.75;
  if (k < 1 / d) return n * k * k;
  if (k < 2 / d) return n * (k -= 1.5 / d) * k + 0.75;
  if (k < 2.5 / d) return n * (k -= 2.25 / d) * k + 0.9375;
  return n * (k -= 2.625 / d) * k + 0.984375;
}
export const easing = (ease: Obj['ease'], k: number) => (ease === 'linear' ? k : ease === 'bounce' ? bounce(k) : smooth(k));

/** Segmentet i nyckelbilderna vid tiden t: index och hur långt in (0–1). */
function segment(keys: { t: number }[], t: number): { i: number; k: number } {
  if (t <= keys[0].t) return { i: 0, k: 0 };
  for (let i = 0; i < keys.length - 1; i++) {
    if (t < keys[i + 1].t) return { i, k: (t - keys[i].t) / Math.max(1e-6, keys[i + 1].t - keys[i].t) };
  }
  return { i: keys.length - 1, k: 0 };
}

export function mixPose(a: Pose | undefined, b: Pose | undefined, k: number): Pose | undefined {
  if (!a && !b) return undefined;
  const out: Pose = {};
  const z: V3 = [0, 0, 0];
  for (const j of new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])) out[j] = lerp3(a?.[j] ?? z, b?.[j] ?? z, k);
  return out;
}

// ----- Banor -----

export function pathLength(pts: [number, number][]) {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return l;
}

export function pointOnPath(pts: [number, number][], dist: number): [number, number] {
  let d = dist;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (d <= l && l > 0) return [lerp(pts[i - 1][0], pts[i][0], d / l), lerp(pts[i - 1][1], pts[i][1], d / l)];
    d -= l;
  }
  return pts[pts.length - 1];
}

const pathK = (o: Obj, t: number) => {
  const k = clamp((t - o.path!.t0) / Math.max(0.01, o.path!.t1 - o.path!.t0), 0, 1);
  return o.ease === 'smooth' ? lerp(k, smooth(k), 0.5) : k;
};

/** Hur långt objektet hunnit förflytta sig (meter längs marken) – styr stegen när en figur går. */
export function travelled(o: Obj, t: number): number {
  if (o.path && o.path.pts.length > 1) return pathK(o, t) * pathLength(o.path.pts);
  if (o.keys.length < 2) return 0;
  const { i, k } = segment(o.keys, t);
  let d = 0;
  const seg = (a: Key, b: Key) => Math.hypot(b.p[0] - a.p[0], b.p[2] - a.p[2]);
  for (let j = 0; j < i; j++) d += seg(o.keys[j], o.keys[j + 1]);
  if (i < o.keys.length - 1) d += seg(o.keys[i], o.keys[i + 1]) * easing(o.ease, k);
  return d;
}

export function speedAt(o: Obj, t: number) {
  const h = 0.06;
  return Math.max(0, (travelled(o, t + h) - travelled(o, t - h)) / (2 * h));
}

const TURN = 0.35;

function yawOfSegment(a: Key, b: Key): number | null {
  const dx = b.p[0] - a.p[0];
  const dz = b.p[2] - a.p[2];
  return Math.hypot(dx, dz) > 0.05 ? Math.atan2(dx, dz) : null;
}

/** Riktning för den som vänder sig dit den går. */
function facingYaw(o: Obj, t: number, i: number, k: number): number {
  const ks = o.keys;
  const plain = i < ks.length - 1 ? lerpAngle(ks[i].r[1], ks[i + 1].r[1], easing(o.ease, k)) : ks[i].r[1];
  if (t <= ks[0].t) return yawOfSegment(ks[0], ks[1]) ?? plain;
  const here = i < ks.length - 1 ? yawOfSegment(ks[i], ks[i + 1]) : null;
  const before = i > 0 ? yawOfSegment(ks[i - 1], ks[i]) : null;
  const target = here ?? plain;
  const start = before ?? (i === 0 ? target : ks[i].r[1]);
  return lerpAngle(start, target, smooth(clamp((t - ks[i].t) / TURN, 0, 1)));
}

export interface XForm {
  p: V3;
  r: V3;
  s: V3;
  pose?: Pose;
}

/** Objektets läge vid tiden t (utan färdiga rörelser som snurra/studsa). */
export function xform(o: Obj, t: number): XForm {
  let out: XForm;
  if (!o.keys.length) out = { p: [...o.p], r: [...o.r], s: [...o.s], pose: o.pose };
  else {
    const { i, k } = segment(o.keys, t);
    const a = o.keys[i];
    const b = o.keys[Math.min(i + 1, o.keys.length - 1)];
    const e = easing(o.ease, k);
    out = {
      p: lerp3(a.p, b.p, e),
      r: lerp3(a.r, b.r, e),
      s: lerp3(a.s, b.s, e),
      pose: mixPose(a.pose ?? o.pose, b.pose ?? o.pose, e),
    };
    if (o.autoFace && o.keys.length > 1 && !o.path) out.r[1] = facingYaw(o, t, i, k);
  }
  if (o.path && o.path.pts.length > 1) {
    const len = pathLength(o.path.pts);
    const d = pathK(o, t) * len;
    const [x, z] = pointOnPath(o.path.pts, d);
    out.p[0] = x;
    out.p[2] = z;
    if (o.path.face) {
      const w = Math.min(0.35, len / 4);
      const a = pointOnPath(o.path.pts, clamp(d - w, 0, len));
      const b = pointOnPath(o.path.pts, clamp(d + w, 0, len));
      out.r[1] += Math.atan2(b[0] - a[0], b[1] - a[1]);
    }
  }
  return out;
}

export interface Edit {
  dp?: V3;
  dr?: V3;
  /** Skalfaktorer. */
  sf?: V3;
  /** Ändring av leder (läggs till). */
  dpose?: Pose;
}

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, b: V3): V3 => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
function addPose(a: Pose | undefined, b: Pose): Pose {
  const out: Pose = { ...(a ?? {}) };
  for (const j in b) out[j] = add(out[j] ?? [0, 0, 0], b[j]);
  return out;
}

/**
 * Gör en ändring på objektet. Med record sparas den som en nyckelbild vid tiden t,
 * annars flyttas hela rörelsen med.
 */
export function applyEdit(o: Obj, t: number, e: Edit, record: boolean) {
  if (e.dp && o.path) {
    o.path.pts = o.path.pts.map(([x, z]) => [x + e.dp![0], z + e.dp![2]]);
    e = { ...e, dp: [0, e.dp[1], 0] };
  }
  const change = (k: { p: V3; r: V3; s: V3; pose?: Pose }) => {
    if (e.dp) k.p = add(k.p, e.dp);
    if (e.dr) k.r = add(k.r, e.dr);
    if (e.sf) k.s = mul(k.s, e.sf);
    if (e.dpose) k.pose = addPose(k.pose, e.dpose);
  };
  if (!record) {
    if (o.keys.length) {
      for (const k of o.keys) if (!(e.dpose && !e.dp && !e.dr && !e.sf && !k.pose)) change(k);
      if (e.dpose) o.pose = addPose(o.pose, e.dpose);
    } else change(o);
    return;
  }
  const k = ensureKey(o, t);
  if (e.dpose && !k.pose) k.pose = { ...(o.pose ?? {}) };
  change(k);
  if (o.autoFace && e.dp && !e.dr) {
    const i = o.keys.indexOf(k);
    const yaw = i > 0 ? yawOfSegment(o.keys[i - 1], k) : null;
    if (yaw !== null) k.r[1] = yaw;
  }
}

/** Nyckelbilden vid tiden t. Skapas om den saknas; första gången sparas också utgångsläget vid 0. */
export function ensureKey(o: Obj, t: number): Key {
  const near = o.keys.find((k) => Math.abs(k.t - t) < 0.05);
  if (near) return near;
  const make = (at: number): Key => {
    const saved = o.path;
    o.path = undefined;
    const x = xform(o, at);
    o.path = saved;
    return { t: at, p: x.p, r: x.r, s: x.s, pose: o.keys.some((k) => k.pose) && x.pose ? structuredClone(x.pose) : undefined };
  };
  if (!o.keys.length && t > 0.05) o.keys.push(make(0));
  const k = make(Math.round(t * 100) / 100);
  o.keys.push(k);
  o.keys.sort((a, b) => a.t - b.t);
  return k;
}

/** Aktuell och föregående rörelse för en figur, med övertoning mellan dem. */
export function actAt(o: Obj, t: number): { m: string; since: number; prev?: string; prevSince: number; k: number } {
  const acts = o.acts?.length ? o.acts : [{ t: 0, m: 'auto' }];
  let i = 0;
  while (i < acts.length - 1 && t >= acts[i + 1].t) i++;
  const since = t - acts[i].t;
  if (i === 0) return { m: acts[0].m, since: t, k: 1, prevSince: 0 };
  return { m: acts[i].m, since, prev: acts[i - 1].m, prevSince: t - acts[i - 1].t, k: smooth(clamp(since / 0.4, 0, 1)) };
}

/** 0 = syns inte, 1 = syns helt. Under in- och uttoning däremellan. */
export function presence(o: Obj, t: number, duration: number): number {
  const t0 = o.t0 ?? 0;
  const t1 = o.t1 ?? Infinity;
  if (t < t0 - 1e-6 || t > t1 + 1e-6) return 0;
  if (!o.enter || o.enter === 'direct') return 1;
  const D = 0.5;
  const a = t0 > 0 || o.enter !== 'fade' ? (t - t0) / D : 1;
  const b = t1 < duration ? (t1 - t) / D : 1;
  return clamp(Math.min(t0 <= 0 ? 1 : a, b), 0.0001, 1);
}

/** Färdiga rörelser som läggs ovanpå objektets läge. */
export function loopOffset(l: Obj['loop'], t: number): XForm {
  const p: V3 = [0, 0, 0];
  const r: V3 = [0, 0, 0];
  const s: V3 = [1, 1, 1];
  if (!l) return { p, r, s };
  const a = l.amount;
  const w = t * l.speed * TAU;
  switch (l.type) {
    case 'spin':
      r[1] = w * 0.5;
      break;
    case 'roll':
      r[0] = w * 0.5;
      break;
    case 'bounce': {
      const h = Math.abs(Math.sin(w / 2));
      p[1] = h * a;
      const q = clamp(1 - h * 5, 0, 1) * 0.22;
      s[1] = 1 - q;
      s[0] = s[2] = 1 + q * 0.6;
      break;
    }
    case 'float':
      p[1] = (Math.sin(w / 2) * 0.5 + 0.5) * a * 0.6;
      r[2] = Math.sin(w / 2.7) * 0.06;
      break;
    case 'swing':
      r[2] = Math.sin(w / 2) * 0.5 * a;
      break;
    case 'pulse': {
      const k = 1 + Math.sin(w) * 0.15 * a;
      s[0] = s[1] = s[2] = k;
      break;
    }
    case 'orbit':
      p[0] = Math.sin(w / 4) * a * 2;
      p[2] = Math.cos(w / 4) * a * 2;
      r[1] = w / 4 + Math.PI / 2;
      break;
    case 'shake':
      p[0] = Math.sin(t * l.speed * 47) * 0.05 * a;
      p[2] = Math.sin(t * l.speed * 61 + 1) * 0.05 * a;
      r[2] = Math.sin(t * l.speed * 53) * 0.05 * a;
      break;
    case 'fly':
      p[0] = Math.sin(w / 4) * a * 2.5;
      p[2] = Math.sin(w / 2) * a * 1.2;
      p[1] = Math.sin(w / 3) * a * 0.4;
      r[1] = Math.atan2(Math.cos(w / 4) * 2.5, Math.cos(w / 2) * 2.4);
      break;
  }
  return { p, r, s };
}

export function cameraAt(cam: CamKey[], t: number): { p: V3; q: V3 } | null {
  if (!cam.length) return null;
  const { i, k } = segment(cam, t);
  const a = cam[i];
  const b = cam[i + 1];
  if (!b || b.cut) return { p: a.p, q: a.q };
  const e = smooth(k);
  // Runt målet: interpolera avstånd och vinkel så att kameran åker i en båge i stället för genom motivet.
  const q = lerp3(a.q, b.q, e);
  const pol = (c: CamKey) => {
    const d: V3 = [c.p[0] - c.q[0], c.p[1] - c.q[1], c.p[2] - c.q[2]];
    const rad = Math.hypot(...d);
    return { rad, yaw: Math.atan2(d[0], d[2]), pitch: Math.asin(clamp(d[1] / Math.max(rad, 1e-6), -1, 1)) };
  };
  const A = pol(a);
  const B = pol(b);
  const rad = lerp(A.rad, B.rad, e);
  const yaw = lerpAngle(A.yaw, B.yaw, e);
  const pitch = lerp(A.pitch, B.pitch, e);
  return { p: [q[0] + Math.sin(yaw) * Math.cos(pitch) * rad, q[1] + Math.sin(pitch) * rad, q[2] + Math.cos(yaw) * Math.cos(pitch) * rad], q };
}

export const hourAt = (d: Doc, t: number) => (d.env.hour2 === null ? d.env.hour : lerp(d.env.hour, d.env.hour2, clamp(t / d.duration, 0, 1)));
