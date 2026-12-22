import { describe, expect, it } from 'vitest';
import { actAt, applyEdit, cameraAt, ensureKey, pathLength, presence, travelled, xform } from '../src/studio/anim';
import { emptyDoc, newObj, normalizeDoc } from '../src/studio/store';
import { EXAMPLES } from '../src/studio/examples';
import { clayGeometry, clayStart, drawnGeometry, inflate, packClay, simplify } from '../src/studio/shapes';
import { MOTIONS, figurePose, motionPose } from '../src/studio/figure';
import { PROPS, propParts } from '../src/studio/props';

const box = () => newObj('shape', 'box', 'Låda');

describe('rörelser', () => {
  it('sparar utgångsläget när den första rörelsen spelas in', () => {
    const o = box();
    applyEdit(o, 2, { dp: [4, 0, 0] }, true);
    expect(o.keys.map((k) => k.t)).toEqual([0, 2]);
    expect(xform(o, 0).p[0]).toBe(0);
    expect(xform(o, 1).p[0]).toBeCloseTo(2);
    expect(xform(o, 9).p[0]).toBe(4);
  });
  it('flyttar hela rörelsen när inspelning är av', () => {
    const o = box();
    applyEdit(o, 2, { dp: [4, 0, 0] }, true);
    applyEdit(o, 1, { dp: [0, 1, 0] }, false);
    expect(xform(o, 0).p).toEqual([0, 1, 0]);
    expect(xform(o, 2).p).toEqual([4, 1, 0]);
  });
  it('figurer vänder sig dit de går', () => {
    const o = newObj('figure', 'man', 'A');
    applyEdit(o, 3, { dp: [5, 0, 0] }, true);
    expect(xform(o, 1.5).r[1]).toBeCloseTo(Math.PI / 2);
    expect(xform(o, 5).r[1]).toBeCloseTo(Math.PI / 2);
  });
  it('följer en ritad väg och räknar sträckan', () => {
    const o = box();
    o.ease = 'linear';
    o.path = { pts: [[0, 0], [4, 0], [4, 4]], t0: 1, t1: 5, face: false };
    expect(pathLength(o.path.pts)).toBe(8);
    expect(xform(o, 0).p).toEqual([0, 0, 0]);
    expect(xform(o, 4).p[0]).toBeCloseTo(4);
    expect(xform(o, 4).p[2]).toBeCloseTo(2);
    expect(travelled(o, 3)).toBeCloseTo(4);
    applyEdit(o, 0, { dp: [1, 0, 1] }, false);
    expect(xform(o, 5).p).toEqual([5, 0, 5]);
  });
  it('har bara en nyckelbild per tidpunkt', () => {
    const o = box();
    ensureKey(o, 1);
    ensureKey(o, 1.02);
    expect(o.keys.length).toBe(2);
  });
  it('byter rörelse vid rätt tid', () => {
    const o = newObj('figure', 'man', 'A', { acts: [{ t: 0, m: 'idle' }, { t: 2, m: 'wave' }] });
    expect(actAt(o, 1).m).toBe('idle');
    expect(actAt(o, 2.1)).toMatchObject({ m: 'wave', prev: 'idle' });
    expect(actAt(o, 3).k).toBe(1);
  });
  it('visar och gömmer', () => {
    const o = newObj('shape', 'box', 'A', { t0: 2, t1: 4, enter: 'fade' });
    expect(presence(o, 1, 10)).toBe(0);
    expect(presence(o, 3, 10)).toBe(1);
    expect(presence(o, 5, 10)).toBe(0);
  });
  it('kameran åker runt utan att gå igenom motivet', () => {
    const c = cameraAt([{ t: 0, p: [0, 0, 5], q: [0, 0, 0] }, { t: 2, p: [5, 0, 0], q: [0, 0, 0] }], 1)!;
    expect(Math.hypot(...c.p)).toBeCloseTo(5);
  });
  it('alla färdiga rörelser ger giltiga vinklar', () => {
    for (const body of ['biped', 'quad', 'bird'] as const)
      for (const [m] of MOTIONS[body]) for (const t of [0, 0.37, 4.2]) for (const v of Object.values(motionPose(body, m, t))) for (const x of v!) expect(Number.isFinite(x)).toBe(true);
    const o = newObj('figure', 'man', 'A');
    expect(figurePose(o, 1, { neck: [0.5, 0, 0] }).neck[0]).toBeGreaterThan(0.4);
  });
});

describe('former', () => {
  const ring = Array.from({ length: 40 }, (_, i) => [Math.cos((i / 40) * 6.283), Math.sin((i / 40) * 6.283)]);
  it('blåser upp en cirkel till ett klot', () => {
    const g = inflate(ring, { bothSides: true });
    g.computeBoundingBox();
    expect(g.boundingBox!.max.z).toBeCloseTo(1, 1);
    expect(g.boundingBox!.min.z).toBeCloseTo(-1, 1);
  });
  it('alla ritsätt ger en yta utan fel', () => {
    for (const mode of ['cut', 'puff', 'lathe', 'lake', 'hill', 'road', 'wall'] as const) {
      const a = drawnGeometry({ mode, pts: ring.map(([x, y]) => [x + 1, y + 1]), d: 0.5, w: 0.4 }).getAttribute('position').array;
      expect(a.length).toBeGreaterThan(0);
      expect(a.every(Number.isFinite)).toBe(true);
    }
    expect(drawnGeometry({ mode: 'pen', pts: [[0, 0, 0], [1, 0, 0]], d: 0.05 }).getAttribute('position').array.every(Number.isFinite)).toBe(true);
  });
  it('sparar lera utan att formen ändras', () => {
    const g = clayStart('sphere');
    g.getAttribute('position').setXYZ(5, 0.7, 0.8, -0.3);
    const p = clayGeometry('sphere', packClay(g)).getAttribute('position');
    expect(p.getX(5)).toBeCloseTo(0.7, 3);
    expect(p.getZ(5)).toBeCloseTo(-0.3, 3);
  });
  it('förenklar raka linjer', () => {
    expect(simplify([[0, 0], [1, 0.001], [2, 0]], 0.01)).toEqual([[0, 0], [2, 0]]);
  });
  it('alla saker går att bygga', () => {
    for (const k in PROPS) for (const p of propParts(k)) expect(p.geo.getAttribute('position').array.every(Number.isFinite), k).toBe(true);
  });
});

describe('filer', () => {
  it('exemplen klarar att sparas och öppnas', () => {
    for (const [, , make] of EXAMPLES) {
      const d = JSON.parse(JSON.stringify(make()));
      expect(JSON.parse(JSON.stringify(normalizeDoc(d)))).toEqual(d);
    }
  });
  it('avvisar fel fil och städar trasigt innehåll', () => {
    expect(() => normalizeDoc({ walls: [] })).toThrow();
    const a = { ...box(), id: 'a', parent: 'b' };
    const b = { ...box(), id: 'b', parent: 'a', color: 'javascript:1' };
    const d = normalizeDoc({ ...emptyDoc(), objects: [a, b, { kind: 'prop', type: 'finnsinte' }, null], duration: 1e9 });
    expect(d.objects.length).toBe(2);
    expect(d.duration).toBe(120);
    expect(d.objects[1].color).toMatch(/^#/);
    expect(d.objects.every((o) => !o.parent)).toBe(false);
    expect(d.objects.filter((o) => o.parent).length).toBe(1);
  });
});
