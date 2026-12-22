/** Färdiga filmer att titta på, ändra i och lära sig av. */
import { emptyDoc, newObj } from './store';
import type { CamKey, Doc, Key, Obj, V3 } from './types';

const key = (t: number, p: V3, ry = 0, s: V3 = [1, 1, 1]): Key => ({ t, p, r: [0, ry, 0], s });
const cam = (t: number, p: V3, q: V3, cut = false): CamKey => ({ t, p, q, cut });
const prop = (type: string, name: string, p: V3, x: Partial<Obj> = {}) => newObj('prop', type, name, { p, ...x });
const fig = (type: string, name: string, p: V3, x: Partial<Obj> = {}) => {
  const o = newObj('figure', type, name, { p });
  return Object.assign(o, x, { look: { ...o.look!, ...x.look } });
};
const fx = (type: string, name: string, p: V3, x: Partial<Obj> = {}) => {
  const o = newObj('fx', type, name, { p });
  return Object.assign(o, x, { fx: { ...o.fx!, ...x.fx } });
};
const sit = (m: string) => [{ t: 0, m }];

function campfire(): Doc {
  const d = emptyDoc('Kväll vid lägerelden', 'forest');
  d.duration = 16;
  Object.assign(d.env, { hour: 19.4, hour2: 21.6, fog: 0.35 });
  const kid = fig('child', 'Alva', [-7, 0, 1.6], {
    keys: [key(0, [-7.5, 0, 2.4], 1.6), key(5, [-1.75, 0, 1.05], 1.9)],
    ease: 'linear',
    acts: [{ t: 0, m: 'auto' }, { t: 5.2, m: 'wave' }, { t: 7.6, m: 'cheer' }, { t: 12, m: 'dance' }],
    look: { hairStyle: 'tofs', hat: 'mössa', hatColor: '#d8433a' } as any,
  });
  const dog = fig('dog', 'Hunden Bosse', [-9, 0, 2], {
    path: { pts: [[-9.5, 2.6], [-6, 3], [-3, 2.8], [0, 3], [2, 2.4], [2.6, 0.9], [1.9, -0.9], [0, -1.8], [-1.8, -1], [-2.5, 0.2]], t0: 0.5, t1: 7.5, face: true },
    acts: [{ t: 0, m: 'auto' }, { t: 7.6, m: 'sit' }, { t: 11.5, m: 'bark' }],
  });
  const guitarist = fig('man', 'Olle', [1.55, 0, -0.35], { r: [0, -1.15, 0], acts: sit('guitar'), color: '#3f7f6e', look: { hat: 'cowboy', hatColor: '#8a5a33', hairStyle: 'kort' } as any });
  const guitar = prop('guitar', 'Gitarr', [0.02, 0.0, 0.33], { parent: guitarist.id, bone: 'back', r: [0.05, 0, 1.15], s: [0.95, 0.95, 0.95] });
  const woman = fig('woman', 'Maja', [-0.75, 0.06, -1.52], { r: [0, 0.35, 0], acts: [{ t: 0, m: 'sit' }, { t: 7.8, m: 'sit' }], color: '#b5548a' });
  d.objects = [
    prop('campfire', 'Vedhög', [0, 0, 0]),
    fx('fire', 'Eld', [0, 0.12, 0], { fx: { size: 1.15 } as any }),
    fx('smoke', 'Rök', [0, 1.1, 0], { fx: { size: 0.7, amount: 0.7 } as any }),
    fx('sparks', 'Gnistor', [0, 0.4, 0], { fx: { size: 0.8, amount: 0.5, speed: 0.6 } as any }),
    prop('log', 'Stock', [-0.75, 0, -1.6], { r: [0, 0.3, 0], s: [1.2, 1.05, 1.05] }),
    prop('tent', 'Tält', [3.9, 0, -3.4], { r: [0, 2.35, 0], s: [1.35, 1.35, 1.35] }),
    prop('lamp', 'Lykta', [-3.7, 0, -2.6], { s: [0.75, 0.75, 0.75] }),
    kid, dog, guitarist, guitar, woman,
    fx('fireflies', 'Eldflugor', [-0.5, 0.2, 0.5], { t0: 6, fx: { size: 1.6, amount: 1.4 } as any }),
  ];
  d.camera = [cam(0, [-6.5, 1.7, 7.5], [-5, 0.9, 1.6]), cam(5, [1.2, 1.9, 6.8], [-0.5, 0.8, 0]), cam(10, [5, 2.3, 4.6], [0, 0.8, -0.2]), cam(16, [-2.4, 3.8, 8.6], [0, 1.1, -0.6])];
  return d;
}

function disco(): Doc {
  const d = emptyDoc('Robotdisco', 'city');
  d.duration = 14;
  Object.assign(d.env, { hour: 22.6, fog: 0.35 });
  const robot = fig('robot', 'Robot', [0, 0.3, 0], { acts: [{ t: 0, m: 'idle' }, { t: 1.5, m: 'disco' }, { t: 7, m: 'spin' }, { t: 9, m: 'dance' }, { t: 12.4, m: 'cheer' }] });
  const alien = fig('alien', 'Zorp', [-3.4, 0, 1.4], { r: [0, 0.4, 0], keys: [key(0, [-7, 0, 1.8], 1.5), key(3, [-1.9, 0, 1.7], 0.3)], acts: [{ t: 0, m: 'auto' }, { t: 3.1, m: 'dance' }, { t: 12.4, m: 'cheer' }] });
  const monster = fig('monster', 'Mullvard', [3.4, 0, 1.4], { keys: [key(0, [7.5, 0, 1.4], -1.5), key(4, [2, 0, 1.6], -0.3)], acts: [{ t: 0, m: 'auto' }, { t: 4.1, m: 'disco' }, { t: 9, m: 'jump' }, { t: 12.4, m: 'cheer' }] });
  const ball = newObj('shape', 'gem', 'Discokula', { p: [0, 3.3, 0], s: [0.8, 0.8, 0.8], color: '#e6ebf2', mat: 'metall', loop: { type: 'spin', speed: 0.5, amount: 1 } });
  const light = (name: string, color: string, r: number, sp: number) => newObj('light', 'point', name, { p: [0, r, 0.4], color, power: 1.3, loop: { type: 'orbit', speed: sp, amount: 1.2 } });
  d.objects = [
    prop('stage', 'Scen', [0, 0, 0]), robot, alien, monster, ball,
    light('Rosa ljus', '#ff4fb0', 2.4, 1), light('Blått ljus', '#3fb0ff', 2.9, -0.8),
    newObj('shape', 'text', 'Skylt', { text: 'DISCO', p: [0, 3.9, -1.2], color: '#ff5fc0', color2: '#3a1150', mat: 'lyser', s: [2.1, 2.1, 2.1], t0: 1.5, enter: 'pop', loop: { type: 'pulse', speed: 1, amount: 0.4 } }),
    fx('magic', 'Glitter', [0, 0.4, 0], { t0: 7, t1: 9.4, fx: { size: 1.7, amount: 1.5 } as any, color: '#7ef0ff', color2: '#ff9be0' }),
    fx('confetti', 'Konfetti', [0, 0.6, 0.2], { t0: 11.6, fx: { size: 1.7, amount: 1.6 } as any }),
    fx('fireworks', 'Fyrverkeri', [0, 2, -9], { t0: 9.5, fx: { size: 1.7 } as any }),
  ];
  d.camera = [cam(0, [0, 1.5, 9.5], [0, 1.6, 0]), cam(4, [3.8, 2, 6.2], [0, 1.5, 0]), cam(7, [-1.4, 1.5, 4.4], [0, 1.5, 0]), cam(9.5, [-3, 1.1, 7], [0, 2.4, -1]), cam(14, [2.5, 1.2, 10], [0, 3.1, -2])];
  return d;
}

function space(): Doc {
  const d = emptyDoc('Raketuppskjutning', 'space');
  d.duration = 13;
  const rocket = prop('rocket', 'Raket', [0, 0.35, -1.2], { s: [1.35, 1.35, 1.35], ease: 'smooth', keys: [key(0, [0, 0.35, -1.2], 0, [1.35, 1.35, 1.35]), key(5, [0, 0.35, -1.2], 0, [1.35, 1.35, 1.35]), key(12, [0, 42, -8], 1.4, [1.35, 1.35, 1.35])] });
  const astro = fig('man', 'Astronaut', [-2.6, 0, 2], { r: [0, 2.3, 0], color: '#eef1f5', color2: '#e8743b', look: { bottom: '#eef1f5', shoes: '#9aa4b0', hat: 'hjälm', build: 1.2 } as any, acts: [{ t: 0, m: 'point' }, { t: 2.6, m: 'talk' }, { t: 5.4, m: 'cheer' }, { t: 10, m: 'wave' }] });
  const alien = fig('alien', 'Rymdvarelse', [2.7, 0, 1.9], { r: [0, -2.4, 0], acts: [{ t: 0, m: 'idle' }, { t: 5.4, m: 'jump' }, { t: 10, m: 'wave' }] });
  const num = (t: number, s: string) => newObj('shape', 'text', `Nedräkning ${s}`, { text: s, p: [0, 5.5, -1.4], s: [2.4, 2.4, 2.4], color: '#ffe27a', color2: '#7a3a10', t0: t, t1: t + 0.95, enter: 'pop' });
  d.objects = [
    newObj('shape', 'cylinder', 'Startplatta', { p: [0, 0, -1.2], s: [3.6, 0.3, 3.6], color: '#69717d', mat: 'metall' }),
    rocket,
    fx('jet', 'Raketmotor', [0, 0.2, 0], { parent: rocket.id, t0: 4.4, fx: { size: 1.4, amount: 1.5 } as any }),
    fx('smoke', 'Startrök', [0, 0.2, -1.2], { t0: 4.3, t1: 7.4, fx: { size: 2.6, amount: 2, speed: 1.1 } as any, color: '#b9bec8', color2: '#f1f3f6' }),
    fx('dust', 'Damm', [0, 0, -1.2], { t0: 4.6, t1: 7, fx: { size: 3.4, amount: 1.6 } as any, color: '#8d9099', color2: '#c9ccd4' }),
    astro, alien, num(1.2, '3'), num(2.2, '2'), num(3.2, '1'),
    prop('ufo', 'Rymdskepp', [-9, 7, -12], { keys: [key(6, [-22, 9, -16], 0), key(11.5, [14, 6.5, -11], 0.4)], loop: { type: 'float', speed: 0.8, amount: 0.6 }, t0: 6 }),
  ];
  d.camera = [cam(0, [-6.6, 1.9, 7.6], [-0.4, 2.3, 0]), cam(4.2, [0.4, 1.2, 9.4], [0, 2.9, -1]), cam(6.6, [1, 1, 10.6], [0, 4, -1.4]), cam(9.6, [2.4, 1, 11.6], [0, 13, -4]), cam(13, [0.3, 1.8, 9.6], [0, 1.9, 0])];
  return d;
}

export const EXAMPLES: [string, string, () => Doc][] = [
  ['eld', 'Kväll vid lägerelden', campfire],
  ['disco', 'Robotdisco', disco],
  ['rymd', 'Raketuppskjutning', space],
];
