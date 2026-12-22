/** Filmerna: ändringar, ångra-historik, markering och lagring i webbläsaren. */
import { uid } from '../geometry';
import type { CamKey, Doc, Env, Key, Obj, V3 } from './types';
import { PRESETS } from './environ';
import { PROPS } from './props';
import { FX } from './fx';
import { FIGURES, defaultLook } from './figure';

const KEY = 'studio3d.docs.v1';
const CUR = 'studio3d.current.v1';

export const emptyEnv = (preset = 'meadow'): Env => ({
  preset,
  hour: PRESETS[preset].hour,
  hour2: null,
  fog: PRESETS[preset].fog,
  weather: PRESETS[preset].weather ?? 'none',
  density: 1,
  ground: null,
  bloom: true,
  toon: false,
});

export const emptyDoc = (name = 'Min film', preset = 'meadow'): Doc => ({ id: uid('film'), name, v: 1, duration: 10, env: emptyEnv(preset), objects: [], camera: [] });

export function newObj(kind: Obj['kind'], type: string, name: string, patch: Partial<Obj> = {}): Obj {
  const o: Obj = { id: uid('o'), name, kind, type, p: [0, 0, 0], r: [0, 0, 0], s: [1, 1, 1], color: '#5b8def', mat: 'matt', opacity: 1, keys: [], ease: 'smooth' };
  if (kind === 'prop' || kind === 'scatter') Object.assign(o, { color: PROPS[type].c1, color2: PROPS[type].c2 });
  if (kind === 'fx') Object.assign(o, { color: FX[type].color, color2: FX[type].color2, fx: { size: 1, amount: 1, speed: 1, repeat: 0 } });
  if (kind === 'figure') Object.assign(o, { color: FIGURES[type].color, color2: FIGURES[type].color2, look: defaultLook(type), acts: [{ t: 0, m: 'auto' }], autoFace: true });
  if (kind === 'light') Object.assign(o, { color: '#ffd9a0', power: 1, p: [0, 2.5, 0] });
  return Object.assign(o, patch);
}

// ----- Inläsning: rättar till det som saknas eller är fel -----

const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
const v3 = (x: any, d: V3): V3 => (Array.isArray(x) ? [num(x[0], d[0]), num(x[1], d[1]), num(x[2], d[2])] : [...d]);
const str = (x: unknown, d: string) => (typeof x === 'string' ? x : d);
const col = (x: unknown, d: string) => (typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x) ? x : d);
const KINDS = ['shape', 'drawn', 'figure', 'prop', 'fx', 'light', 'group', 'scatter'];

function normalizeObj(x: any): Obj | null {
  if (!x || !KINDS.includes(x.kind)) return null;
  const type = str(x.type, '');
  if ((x.kind === 'prop' || x.kind === 'scatter') && !PROPS[type]) return null;
  if (x.kind === 'fx' && !FX[type]) return null;
  if (x.kind === 'figure' && !FIGURES[type]) return null;
  if (x.kind === 'drawn' && !Array.isArray(x.draw?.pts)) return null;
  const base = newObj(x.kind, type, str(x.name, 'Objekt'));
  const key = (k: any): Key => ({ t: Math.max(0, num(k?.t, 0)), p: v3(k?.p, [0, 0, 0]), r: v3(k?.r, [0, 0, 0]), s: v3(k?.s, [1, 1, 1]), pose: k?.pose && typeof k.pose === 'object' ? k.pose : undefined });
  const o: Obj = {
    ...base,
    ...x,
    id: str(x.id, base.id).replace(/[^\w-]/g, ''),
    name: base.name,
    type,
    p: v3(x.p, base.p),
    r: v3(x.r, base.r),
    s: v3(x.s, base.s),
    color: col(x.color, base.color),
    color2: x.color2 === undefined ? base.color2 : col(x.color2, base.color2 ?? '#ffffff'),
    mat: str(x.mat, 'matt'),
    opacity: num(x.opacity, 1),
    keys: Array.isArray(x.keys) ? x.keys.map(key).sort((a: Key, b: Key) => a.t - b.t) : [],
    ease: ['smooth', 'linear', 'bounce'].includes(x.ease) ? x.ease : 'smooth',
  };
  if (x.kind === 'figure') {
    const l: any = { ...base.look, ...(x.look ?? {}) };
    for (const k of ['skin', 'hair', 'bottom', 'shoes', 'hatColor'] as const) l[k] = col(l[k], base.look![k]);
    o.look = l;
  }
  if (x.kind === 'fx') o.fx = { size: num(x.fx?.size, 1), amount: num(x.fx?.amount, 1), speed: Math.max(0.05, num(x.fx?.speed, 1)), repeat: num(x.fx?.repeat, 0) };
  return o;
}

export function normalizeDoc(x: any): Doc {
  if (!x || typeof x !== 'object' || !Array.isArray(x.objects)) throw new Error('Filen är inte en film från 3D-studion.');
  const env = { ...emptyEnv(PRESETS[x.env?.preset] ? x.env.preset : 'meadow'), ...(x.env ?? {}) };
  if (!PRESETS[env.preset]) env.preset = 'meadow';
  env.ground = env.ground ? col(env.ground, PRESETS[env.preset].ground) : null;
  const objects = x.objects.map(normalizeObj).filter(Boolean) as Obj[];
  const ids = new Set(objects.map((o) => o.id));
  for (const o of objects) if (o.parent && (!ids.has(o.parent) || o.parent === o.id)) delete o.parent;
  for (const o of objects) {
    // Bryt ringar av föräldrar i trasiga filer.
    const seen = new Set([o.id]);
    for (let p = o.parent; p; p = objects.find((q) => q.id === p)?.parent) {
      if (seen.has(p)) {
        delete o.parent;
        break;
      }
      seen.add(p);
    }
  }
  return {
    id: str(x.id, uid('film')),
    name: str(x.name, 'Min film'),
    v: 1,
    duration: Math.min(120, Math.max(1, num(x.duration, 10))),
    env,
    objects,
    camera: Array.isArray(x.camera) ? x.camera.map((c: any): CamKey => ({ t: Math.max(0, num(c.t, 0)), p: v3(c.p, [0, 3, 9]), q: v3(c.q, [0, 1, 0]), cut: !!c.cut })).sort((a: CamKey, b: CamKey) => a.t - b.t) : [],
  };
}

export class Store {
  docs: Doc[] = [];
  doc!: Doc;
  sel: string[] = [];
  time = 0;
  record = false;
  private past: string[] = [];
  private future: string[] = [];
  private mergeKey = '';
  private mergeAt = 0;
  private subs: (() => void)[] = [];
  private timer = 0;
  storageOk = true;

  load(first: () => Doc) {
    try {
      const list = JSON.parse(localStorage.getItem(KEY) ?? '[]');
      for (const d of Array.isArray(list) ? list : []) {
        try {
          this.docs.push(normalizeDoc(d));
        } catch {
          /* hoppa över trasig film */
        }
      }
    } catch {
      this.storageOk = false;
    }
    if (!this.docs.length) this.docs.push(first());
    let cur: string | null = null;
    try {
      cur = localStorage.getItem(CUR);
    } catch {
      /* ignorera */
    }
    this.doc = this.docs.find((d) => d.id === cur) ?? this.docs[0];
  }

  on(fn: () => void) {
    this.subs.push(fn);
  }
  changed() {
    for (const f of this.subs) f();
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.save(), 400);
  }
  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.docs));
      localStorage.setItem(CUR, this.doc.id);
      this.storageOk = true;
    } catch {
      this.storageOk = false;
    }
  }

  /** Sparar läget före en ändring. Med samma nyckel tätt efter varandra blir det ett enda ångra-steg. */
  mark(merge = '') {
    const now = Date.now();
    if (merge && merge === this.mergeKey && now - this.mergeAt < 900) {
      this.mergeAt = now;
      return;
    }
    this.mergeKey = merge;
    this.mergeAt = now;
    this.past.push(JSON.stringify(this.doc));
    if (this.past.length > 60) this.past.shift();
    this.future = [];
  }
  edit(fn: () => void, merge = '') {
    this.mark(merge);
    fn();
    this.changed();
  }
  get canUndo() {
    return this.past.length > 0;
  }
  get canRedo() {
    return this.future.length > 0;
  }
  private restore(from: string[], to: string[]) {
    const s = from.pop();
    if (!s) return;
    to.push(JSON.stringify(this.doc));
    const d = JSON.parse(s) as Doc;
    this.docs[this.docs.indexOf(this.doc)] = d;
    this.doc = d;
    this.mergeKey = '';
    this.sel = this.sel.filter((id) => d.objects.some((o) => o.id === id));
    this.changed();
  }
  undo() {
    this.restore(this.past, this.future);
  }
  redo() {
    this.restore(this.future, this.past);
  }

  open(d: Doc) {
    if (!this.docs.includes(d)) {
      if (this.docs.some((x) => x.id === d.id)) d.id = uid('film');
      this.docs.push(d);
    }
    this.doc = d;
    this.past = [];
    this.future = [];
    this.sel = [];
    this.time = 0;
    this.record = false;
    this.changed();
  }
  removeDoc() {
    this.docs = this.docs.filter((d) => d !== this.doc);
    if (!this.docs.length) this.docs.push(emptyDoc());
    this.open(this.docs[0]);
  }

  get(id: string | undefined) {
    return id ? this.doc.objects.find((o) => o.id === id) : undefined;
  }
  get selected(): Obj | undefined {
    return this.get(this.sel[this.sel.length - 1]);
  }
  children(id: string) {
    return this.doc.objects.filter((o) => o.parent === id);
  }
  /** Objektet och allt som sitter fast i det. */
  withChildren(ids: string[]): Obj[] {
    const out = new Set<string>();
    const walk = (id: string) => {
      if (out.has(id)) return;
      out.add(id);
      this.children(id).forEach((c) => walk(c.id));
    };
    ids.forEach(walk);
    return this.doc.objects.filter((o) => out.has(o.id));
  }
  select(ids: string[]) {
    this.sel = ids;
    for (const f of this.subs) f();
  }
  add(...objs: Obj[]) {
    this.edit(() => {
      this.doc.objects.push(...objs);
      this.sel = [objs[0].id];
    });
  }
  remove(ids = this.sel) {
    if (!ids.length) return;
    const gone = new Set(this.withChildren(ids).map((o) => o.id));
    this.edit(() => {
      this.doc.objects = this.doc.objects.filter((o) => !gone.has(o.id));
      this.sel = this.sel.filter((id) => !gone.has(id));
    });
  }
  duplicate(ids = this.sel, offset: V3 = [0.8, 0, 0.4]) {
    if (!ids.length) return;
    const src = this.withChildren(ids);
    const map = new Map(src.map((o) => [o.id, uid('o')]));
    const copies = src.map((o) => {
      const c = structuredClone(o);
      c.id = map.get(o.id)!;
      if (o.parent && map.has(o.parent)) c.parent = map.get(o.parent);
      if (ids.includes(o.id)) {
        const mv = (p: V3): V3 => [p[0] + offset[0], p[1] + offset[1], p[2] + offset[2]];
        c.p = mv(c.p);
        for (const k of c.keys) k.p = mv(k.p);
        if (c.path) c.path.pts = c.path.pts.map(([x, z]) => [x + offset[0], z + offset[2]]);
      }
      return c;
    });
    this.edit(() => {
      this.doc.objects.push(...copies);
      this.sel = ids.map((id) => map.get(id)!);
    });
  }
}
