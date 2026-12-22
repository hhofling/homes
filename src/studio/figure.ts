/** Figurer med leder: människor, robotar, monster och djur – och deras färdiga rörelser. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeMat } from './mats';
import { shade } from './props';
import { actAt, clamp, lerp, speedAt, travelled } from './anim';
import type { Look, Obj, Pose, V3 } from './types';

export interface FigureDef {
  name: string;
  body: 'biped' | 'quad' | 'bird';
  color: string;
  color2: string;
  look: Partial<Look>;
  scale?: number;
}

const HUMAN: Look = { skin: '#f0c19c', hair: '#5a3825', hairStyle: 'kort', bottom: '#35507a', shoes: '#2e2a29', hat: 'ingen', hatColor: '#d8433a', outfit: 'byxor', build: 1, head: 1, mood: 'glad' };

export const FIGURES: Record<string, FigureDef> = {
  man: { name: 'Person', body: 'biped', color: '#d9573f', color2: '#ffffff', look: {} },
  woman: { name: 'Person i kjol', body: 'biped', color: '#4b9a8f', color2: '#ffffff', look: { hairStyle: 'långt', hair: '#c98b3c', outfit: 'kjol', bottom: '#e8b04a', build: 0.92 } },
  child: { name: 'Barn', body: 'biped', color: '#f2b632', color2: '#ffffff', look: { hairStyle: 'rufsigt', hair: '#9c5a2b', bottom: '#4a7fb5', head: 1.28, hat: 'ingen' }, scale: 0.66 },
  wizard: { name: 'Trollkarl', body: 'biped', color: '#4b3f8f', color2: '#f4d35e', look: { outfit: 'mantel', bottom: '#4b3f8f', hat: 'trollkarl', hatColor: '#4b3f8f', hair: '#eef0f2', hairStyle: 'långt', mood: 'lugn' } },
  robot: { name: 'Robot', body: 'biped', color: '#8fa3b5', color2: '#ff9f43', look: { skin: '#b9c7d3', bottom: '#6f8294', shoes: '#4b5863', hairStyle: 'ingen', build: 1.1 } },
  monster: { name: 'Monster', body: 'biped', color: '#7a5bc4', color2: '#f0d9a0', look: { skin: '#7a5bc4', bottom: '#7a5bc4', shoes: '#5b4299', hairStyle: 'ingen', build: 1.45, head: 1.25 } },
  alien: { name: 'Rymdvarelse', body: 'biped', color: '#dfe6ee', color2: '#7ef0c0', look: { skin: '#7fcf87', bottom: '#dfe6ee', shoes: '#9aa6b3', hairStyle: 'ingen', build: 0.78, head: 1.4 } },
  dog: { name: 'Hund', body: 'quad', color: '#b9783f', color2: '#f5e6cf', look: { mood: 'glad' } },
  cat: { name: 'Katt', body: 'quad', color: '#5d6470', color2: '#f1f1f1', look: {}, scale: 0.72 },
  horse: { name: 'Häst', body: 'quad', color: '#8a5531', color2: '#2f2018', look: {}, scale: 2.1 },
  dino: { name: 'Drake', body: 'quad', color: '#4d9d5d', color2: '#f2cf5b', look: {}, scale: 1.9 },
  bird: { name: 'Fågel', body: 'bird', color: '#3f8fd0', color2: '#ffffff', look: {} },
};

export const defaultLook = (type: string): Look => ({ ...HUMAN, ...FIGURES[type]?.look });

export const HAIR = ['ingen', 'kort', 'långt', 'tofs', 'rufsigt', 'lockigt'];
export const HATS = ['ingen', 'keps', 'mössa', 'hög hatt', 'krona', 'cowboy', 'trollkarl', 'hjälm'];
export const OUTFITS = ['byxor', 'shorts', 'kjol', 'mantel'];
export const MOODS = ['glad', 'lugn', 'ledsen', 'arg', 'förvånad'];

/** Leder som går att vrida för hand, med namn. */
export const JOINTS: Record<FigureDef['body'], [string, string][]> = {
  biped: [
    ['neck', 'Huvud'], ['spine', 'Överkropp'], ['hips', 'Hela kroppen'],
    ['shL', 'Vänster arm'], ['elL', 'Vänster armbåge'], ['shR', 'Höger arm'], ['elR', 'Höger armbåge'],
    ['hipL', 'Vänster ben'], ['knL', 'Vänster knä'], ['hipR', 'Höger ben'], ['knR', 'Höger knä'],
  ],
  quad: [['neck', 'Huvud'], ['hips', 'Hela kroppen'], ['tail', 'Svans'], ['fl', 'Vänster framben'], ['fr', 'Höger framben'], ['bl', 'Vänster bakben'], ['br', 'Höger bakben']],
  bird: [['neck', 'Huvud'], ['hips', 'Hela kroppen'], ['wl', 'Vänster vinge'], ['wr', 'Höger vinge'], ['tail', 'Stjärt']],
};

/** Ställen där saker kan sättas fast. */
export const SPOTS: Record<FigureDef['body'], [string, string][]> = {
  biped: [['handR', 'Höger hand'], ['handL', 'Vänster hand'], ['top', 'På huvudet'], ['back', 'På ryggen']],
  quad: [['top', 'På huvudet'], ['back', 'På ryggen'], ['mouth', 'I munnen']],
  bird: [['top', 'På huvudet'], ['back', 'På ryggen'], ['mouth', 'I näbben']],
};

export const MOTIONS: Record<FigureDef['body'], [string, string][]> = {
  biped: [
    ['auto', 'Automatiskt (går när den flyttas)'], ['still', 'Stilla'], ['idle', 'Stå och andas'], ['walk', 'Gå'], ['run', 'Springa'], ['sneak', 'Smyga'],
    ['wave', 'Vinka'], ['talk', 'Prata'], ['jump', 'Hoppa'], ['cheer', 'Jubla'], ['clap', 'Klappa händer'], ['dance', 'Dansa'], ['disco', 'Disco'], ['spin', 'Piruett'],
    ['sit', 'Sitta'], ['point', 'Peka'], ['think', 'Fundera'], ['sad', 'Vara ledsen'], ['punch', 'Boxas'], ['swing', 'Svinga med handen'], ['magic', 'Trolla'],
    ['guitar', 'Spela gitarr'], ['push', 'Knuffa'], ['fly', 'Flyga'], ['swim', 'Simma'], ['fall', 'Ramla och ligga'], ['sleep', 'Sova'],
  ],
  quad: [['auto', 'Automatiskt (går när den flyttas)'], ['still', 'Stilla'], ['idle', 'Stå och vifta'], ['walk', 'Gå'], ['run', 'Springa'], ['sit', 'Sitta'], ['jump', 'Hoppa'], ['eat', 'Äta'], ['bark', 'Skälla / ryta'], ['sleep', 'Sova']],
  bird: [['auto', 'Automatiskt (flyger när den flyttas)'], ['still', 'Stilla'], ['idle', 'Stå'], ['fly', 'Flaxa'], ['glide', 'Glida'], ['eat', 'Picka']],
};
export const motionName = (type: string, m: string) => MOTIONS[FIGURES[type]?.body ?? 'biped'].find((x) => x[0] === m)?.[1].replace(/ \(.*/, '') ?? m;

export interface Rig {
  root: THREE.Group;
  joints: Record<string, THREE.Object3D>;
  rest: Record<string, { p: THREE.Vector3; r: THREE.Euler }>;
  body: FigureDef['body'];
}

const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, Math.max(0.001, len), 8, 18);

export function buildFigure(o: Obj): Rig {
  const def = FIGURES[o.type] ?? FIGURES.man;
  const look = { ...defaultLook(o.type), ...o.look };
  const root = new THREE.Group();
  const scaler = new THREE.Group();
  scaler.scale.setScalar(def.scale ?? 1);
  root.add(scaler);
  const joints: Record<string, THREE.Object3D> = {};
  const mats = new Map<string, THREE.Material>();
  const mat = (c: string, k = o.mat) => {
    const key = c + k;
    if (!mats.has(key)) mats.set(key, makeMat(c, k, o.opacity));
    return mats.get(key)!;
  };
  const joint = (name: string, parent: THREE.Object3D, p: V3) => {
    const g = new THREE.Group();
    g.position.set(...p);
    g.name = name;
    parent.add(g);
    joints[name] = g;
    return g;
  };
  const put = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, p: V3 = [0, 0, 0], r?: V3, s?: V3) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(...p);
    if (r) mesh.rotation.set(...r);
    if (s) mesh.scale.set(...s);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const ball = (r: number) => new THREE.SphereGeometry(r, 24, 18);

  const face = (h: THREE.Object3D, R: number, y: number, eye = 1) => {
    const dark = mat('#22252a', 'blank');
    const white = mat('#ffffff', 'blank');
    const mood = look.mood;
    for (const s of [-1, 1]) {
      const x = s * R * 0.36;
      const big = mood === 'förvånad' ? 1.25 : 1;
      put(h, ball(R * 0.17 * eye * big), white, [x, y + R * 0.1, R * 0.86], undefined, [0.85, 1.1, 0.5]);
      put(h, ball(R * 0.1 * eye), dark, [x * 0.97, y + R * 0.09, R * (0.945 + (eye - 1) * 0.05)], undefined, [0.9, 1.1, 0.5]);
      const tilt = mood === 'arg' ? -0.5 : mood === 'ledsen' ? 0.45 : 0;
      put(h, new THREE.CapsuleGeometry(R * 0.032, R * 0.24, 4, 8), dark, [x, y + R * (mood === 'förvånad' ? 0.47 : 0.38), R * 0.86], [0, 0, Math.PI / 2 - s * tilt]);
    }
    const mz = R * 0.88;
    if (mood === 'förvånad') put(h, ball(R * 0.12), dark, [0, y - R * 0.42, mz * 0.99], undefined, [0.8, 1.1, 0.5]);
    else if (mood === 'lugn') put(h, new THREE.CapsuleGeometry(R * 0.028, R * 0.3, 4, 8), dark, [0, y - R * 0.38, mz * 1.02], [0, 0, Math.PI / 2]);
    else {
      const down = mood === 'ledsen' || mood === 'arg';
      put(h, new THREE.TorusGeometry(R * 0.27, R * 0.034, 8, 20, Math.PI * 0.8), dark, [0, y + (down ? -R * 0.62 : -R * 0.2), mz * (down ? 0.94 : 1)], [down ? 0.35 : 0.2, 0, down ? Math.PI * 0.1 : Math.PI * 1.1]);
    }
  };

  const hatOn = (h: THREE.Object3D, R: number, y: number) => {
    const c = mat(look.hatColor);
    const top = y + R * 0.55;
    switch (look.hat) {
      case 'keps':
        put(h, new THREE.SphereGeometry(R * 1.12, 26, 12, 0, 6.2832, 0, 1.35), c, [0, y + R * 0.12, 0]);
        put(h, new THREE.CylinderGeometry(R * 0.72, R * 0.72, R * 0.08, 24), c, [0, y + R * 0.4, R * 0.92], [0.12, 0, 0], [1, 1, 0.95]);
        break;
      case 'mössa':
        put(h, new THREE.SphereGeometry(R * 1.13, 26, 12, 0, 6.2832, 0, 1.3), c, [0, y + R * 0.14, 0], undefined, [1, 1.12, 1]);
        put(h, new THREE.TorusGeometry(R * 1.04, R * 0.14, 10, 30), mat('#ffffff'), [0, y + R * 0.42, 0], [Math.PI / 2, 0, 0]);
        put(h, ball(R * 0.26), mat('#ffffff'), [0, y + R * 1.5, 0]);
        break;
      case 'hög hatt':
        put(h, new THREE.CylinderGeometry(R * 0.8, R * 0.74, R * 1.2, 28), c, [0, top + R * 0.6, 0]);
        put(h, new THREE.CylinderGeometry(R * 1.35, R * 1.35, R * 0.08, 30), c, [0, top, 0]);
        break;
      case 'krona':
        put(h, new THREE.CylinderGeometry(R * 0.86, R * 0.8, R * 0.42, 28, 1, true), makeMat('#f0bf3a', 'metall', o.opacity, { double: true }), [0, top + R * 0.2, 0]);
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * 6.283;
          put(h, new THREE.ConeGeometry(R * 0.17, R * 0.4, 8), mat('#f0bf3a', 'metall'), [Math.sin(a) * R * 0.85, top + R * 0.58, Math.cos(a) * R * 0.85]);
          put(h, ball(R * 0.08), mat(i % 2 ? '#d8433a' : '#3f8fd0', 'blank'), [Math.sin(a) * R * 0.88, top + R * 0.2, Math.cos(a) * R * 0.88]);
        }
        break;
      case 'cowboy':
        put(h, new THREE.CylinderGeometry(R * 1.75, R * 1.75, R * 0.08, 34), c, [0, top, 0], undefined, [1, 1, 0.8]);
        put(h, new THREE.CylinderGeometry(R * 0.68, R * 0.86, R * 0.75, 26), c, [0, top + R * 0.38, 0]);
        break;
      case 'trollkarl':
        put(h, new THREE.ConeGeometry(R * 0.98, R * 2.6, 28), c, [0, top + R * 1.25, -R * 0.12], [-0.1, 0, 0]);
        put(h, new THREE.CylinderGeometry(R * 1.6, R * 1.6, R * 0.08, 32), c, [0, top, 0]);
        for (let i = 0; i < 6; i++) put(h, new THREE.OctahedronGeometry(R * 0.12), mat('#f4d35e', 'lyser'), [Math.sin(i * 1.4) * R * (0.8 - i * 0.09), top + R * (0.4 + i * 0.25), Math.cos(i * 1.4) * R * (0.8 - i * 0.09)]);
        break;
      case 'hjälm':
        put(h, new THREE.SphereGeometry(R * 1.45, 30, 22), makeMat('#cfe9f7', 'glas', 0.8), [0, y, 0]);
        put(h, new THREE.TorusGeometry(R * 0.95, R * 0.14, 10, 30), mat('#dfe3e8', 'blank'), [0, y - R * 1.05, 0], [Math.PI / 2, 0, 0]);
        break;
    }
  };

  if (def.body === 'biped') {
    const robot = o.type === 'robot';
    const monster = o.type === 'monster';
    const alien = o.type === 'alien';
    const B = look.build;
    const skin = mat(look.skin);
    const shirt = mat(o.color);
    const legM = mat(look.outfit === 'shorts' || look.outfit === 'kjol' || look.outfit === 'mantel' ? look.skin : look.bottom);
    const pants = mat(look.bottom);
    const shoe = mat(look.shoes);
    const hips = joint('hips', scaler, [0, 0.8, 0]);
    const spine = joint('spine', hips, [0, 0.06, 0]);
    // Kropp
    if (robot) {
      put(hips, new RoundedBoxGeometry(0.34 * B, 0.18, 0.24 * B, 3, 0.04), pants, [0, 0, 0]);
      put(spine, new RoundedBoxGeometry(0.46 * B, 0.46, 0.3 * B, 4, 0.06), shirt, [0, 0.25, 0]);
      put(spine, new RoundedBoxGeometry(0.28 * B, 0.2, 0.03, 2, 0.01), mat('#22303c', 'blank'), [0, 0.3, 0.155 * B]);
      for (let i = 0; i < 3; i++) put(spine, ball(0.028), mat(i === 1 ? o.color2 ?? '#ff9f43' : '#7ef0c0', 'lyser'), [-0.08 + i * 0.08, 0.3, 0.17 * B]);
    } else {
      put(hips, capsule(0.135 * B, 0.09), pants, [0, 0.0, 0], [0, 0, Math.PI / 2], [1, 1, 0.92]);
      const pts = [[0.001, -0.06], [0.13, -0.055], [0.155, 0.0], [0.15, 0.12], [0.175, 0.3], [0.165, 0.4], [0.09, 0.47], [0.001, 0.48]];
      put(spine, new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x * B, y))).getPoints(26).map((v) => (v.x = Math.max(0.001, v.x), v)), 28), shirt, [0, 0, 0], undefined, [1.1, 1, 0.82]);
      if (monster) put(spine, ball(0.17 * B), mat(o.color2 ?? '#f0d9a0'), [0, 0.14, 0.055 * B], undefined, [0.85, 1.15, 0.75]);
      if (!monster && !alien && look.outfit !== 'mantel') put(spine, new THREE.TorusGeometry(0.078, 0.02, 8, 22), mat(o.color2 ?? '#ffffff'), [0, 0.455, 0], [Math.PI / 2, 0, 0], [1, 0.95, 1]);
      if (look.outfit === 'kjol') put(hips, new THREE.CylinderGeometry(0.15 * B, 0.29 * B, 0.36, 30), pants, [0, -0.12, 0]);
      if (look.outfit === 'mantel') {
        put(hips, new THREE.CylinderGeometry(0.16 * B, 0.33 * B, 0.76, 32), shirt, [0, -0.36, 0]);
        put(hips, new THREE.CylinderGeometry(0.175 * B, 0.175 * B, 0.05, 30), mat(o.color2 ?? '#f4d35e'), [0, 0.05, 0]);
      }
      if (alien) put(hips, new THREE.CylinderGeometry(0.155 * B, 0.155 * B, 0.05, 30), mat(o.color2 ?? '#7ef0c0', 'lyser'), [0, 0.06, 0]);
    }
    // Huvud
    const neck = joint('neck', spine, [0, 0.47, 0]);
    const R = 0.185 * look.head;
    put(neck, new THREE.CylinderGeometry(0.055, 0.065, 0.12, 16), skin, [0, 0.03, 0]);
    const y = 0.05 + R * 0.95;
    if (robot) {
      put(neck, new RoundedBoxGeometry(R * 2, R * 1.7, R * 1.7, 4, 0.045), skin, [0, y, 0]);
      put(neck, new RoundedBoxGeometry(R * 1.6, R * 0.62, 0.03, 3, 0.012), mat('#1e2933', 'blank'), [0, y + R * 0.18, R * 0.85]);
      for (const s of [-1, 1]) {
        put(neck, ball(R * 0.2), mat(o.color2 ?? '#ff9f43', 'lyser'), [s * R * 0.42, y + R * 0.18, R * 0.92], undefined, [1, 1, 0.5]);
        put(neck, new THREE.CylinderGeometry(R * 0.28, R * 0.28, R * 0.24, 18), pants, [s * R * 1.08, y, 0], [0, 0, Math.PI / 2]);
      }
      for (let i = 0; i < 4; i++) put(neck, new THREE.BoxGeometry(R * 0.16, R * 0.2, 0.02), mat('#1e2933'), [(-0.36 + i * 0.24) * R, y - R * 0.45, R * 0.86]);
      put(neck, new THREE.CylinderGeometry(0.01, 0.01, 0.14, 8), pants, [0, y + R * 1.1, 0]);
      put(neck, ball(0.034), mat(o.color2 ?? '#ff9f43', 'lyser'), [0, y + R * 1.3, 0]);
    } else {
      put(neck, new THREE.SphereGeometry(R, 32, 24), skin, [0, y, 0], undefined, alien ? [1, 1.12, 0.95] : [0.96, 1.05, 0.96]);
      if (alien) {
        for (const s of [-1, 1]) {
          put(neck, ball(R * 0.34), mat('#16191d', 'blank'), [s * R * 0.42, y + R * 0.08, R * 0.74], [0, s * 0.35, s * -0.5], [0.7, 1.15, 0.45]);
          put(neck, new THREE.CylinderGeometry(0.008, 0.01, 0.16, 8), skin, [s * R * 0.4, y + R * 1.25, 0], [0, 0, s * -0.3]);
          put(neck, ball(0.03), mat(o.color2 ?? '#7ef0c0', 'lyser'), [s * R * 0.55, y + R * 1.55, 0]);
        }
        put(neck, new THREE.CapsuleGeometry(R * 0.025, R * 0.2, 4, 8), mat('#2c5a35'), [0, y - R * 0.5, R * 0.86], [0, 0, Math.PI / 2]);
      } else {
        face(neck, R, y, monster ? 1.3 : 1);
        if (monster) {
          for (const s of [-1, 1]) {
            put(neck, new THREE.ConeGeometry(R * 0.2, R * 0.75, 14), mat(o.color2 ?? '#f0d9a0'), [s * R * 0.62, y + R * 1.0, 0], [0, 0, s * -0.45]);
            put(neck, new THREE.ConeGeometry(R * 0.07, R * 0.22, 8), mat('#ffffff'), [s * R * 0.17, y - R * 0.42, R * 0.93], [Math.PI, 0, 0]);
          }
        } else {
          put(neck, ball(R * 0.115), mat(shade(look.skin, 0.94)), [0, y - R * 0.1, R * 0.98]);
          for (const s of [-1, 1]) put(neck, ball(R * 0.19), skin, [s * R * 0.96, y - R * 0.02, 0], undefined, [0.5, 1, 0.8]);
        }
      }
      const hair = mat(look.hair);
      const cap = (k: number, a: number) => put(neck, new THREE.SphereGeometry(R * k, 30, 16, 0, 6.2832, 0, a), hair, [0, y + R * 0.06, -R * 0.07], [-0.42, 0, 0], [1, 1.04, 1]);
      if (look.hairStyle !== 'ingen') cap(1.07, 1.5);
      if (look.hairStyle === 'långt') put(neck, capsule(R * 0.72, R * 0.85), hair, [0, y - R * 0.5, -R * 0.52], [0.06, 0, 0], [1.3, 1, 0.62]);
      if (look.hairStyle === 'tofs') {
        put(neck, ball(R * 0.3), hair, [0, y + R * 0.55, -R * 1.05]);
        put(neck, capsule(R * 0.22, R * 0.75), hair, [0, y - R * 0.05, -R * 1.3], [0.3, 0, 0]);
      }
      if (look.hairStyle === 'rufsigt') for (let i = 0; i < 13; i++) {
        const a = i * 2.4;
        const e = 0.15 + (i / 13) * 1.05;
        put(neck, new THREE.ConeGeometry(R * 0.24, R * 0.52, 7), hair, [Math.sin(a) * Math.sin(e) * R * 1.02, y + R * 0.12 + Math.cos(e) * R * 1.02, Math.cos(a) * Math.sin(e) * R * 0.95 - R * 0.16], [Math.cos(a) * e, 0, -Math.sin(a) * e]);
      }
      if (look.hairStyle === 'lockigt') for (let i = 0; i < 24; i++) {
        const a = i * 2.4;
        const e = 0.1 + (i / 24) * 1.55;
        put(neck, ball(R * 0.31), hair, [Math.sin(a) * Math.sin(e) * R * 0.98, y + R * 0.2 + Math.cos(e) * R * 0.95, Math.cos(a) * Math.sin(e) * R * 0.85 - R * 0.28]);
      }
      if (o.type === 'wizard') put(neck, new THREE.ConeGeometry(R * 0.62, R * 1.9, 20), hair, [0, y - R * 1.2, R * 0.62], [Math.PI - 0.22, 0, 0], [1, 1, 0.55]);
    }
    hatOn(neck, R, y);
    const topY = y + R * (look.hat === 'ingen' ? 1.02 : 1.7);
    joint('top', neck, [0, topY, 0]);
    joint('back', spine, [0, 0.28, -0.16 * B]);
    // Armar
    for (const [n, s] of [['L', 1], ['R', -1]] as const) {
      const sh = joint(`sh${n}`, spine, [s * 0.205 * B, 0.385, 0]);
      const r = 0.052 * (monster ? 1.35 : alien ? 0.8 : 1) * Math.sqrt(B);
      if (robot) {
        put(sh, ball(0.075), pants);
        put(sh, new RoundedBoxGeometry(0.085, 0.24, 0.085, 2, 0.02), shirt, [s * 0.015, -0.14, 0]);
      } else {
        put(sh, ball(r * 1.32), shirt, [0, -0.01, 0]);
        put(sh, capsule(r * 1.12, 0.17), shirt, [s * 0.012, -0.12, 0]);
      }
      const el = joint(`el${n}`, sh, [s * 0.015, -0.26, 0]);
      const long = robot || look.outfit === 'mantel' || monster || alien;
      if (robot) {
        put(el, ball(0.052), pants);
        put(el, new RoundedBoxGeometry(0.1, 0.2, 0.1, 2, 0.02), shirt, [0, -0.13, 0]);
      } else put(el, capsule(r * 0.92, 0.17), long ? shirt : skin, [0, -0.11, 0]);
      put(el, ball(r * 1.25), robot ? pants : skin, [0, -0.26, 0], undefined, [0.9, 1.1, 0.8]);
      if (!robot) put(el, capsule(r * 0.36, 0.03), skin, [-s * r * 0.2, -0.25, r * 1.05], [0.7, 0, 0]);
      const hand = joint(`hand${n}`, el, [0, -0.275, 0]);
      hand.rotation.x = Math.PI / 2;
    }
    // Ben
    for (const [n, s] of [['L', 1], ['R', -1]] as const) {
      const hip = joint(`hip${n}`, hips, [s * 0.09 * B, -0.03, 0]);
      const r = 0.075 * (alien ? 0.78 : 1) * Math.sqrt(B);
      if (robot) put(hip, new RoundedBoxGeometry(0.12, 0.3, 0.12, 2, 0.025), pants, [0, -0.17, 0]);
      else {
        put(hip, capsule(r, 0.24), legM, [0, -0.17, 0]);
        if (look.outfit === 'shorts') put(hip, new THREE.CylinderGeometry(r * 1.12, r * 1.3, 0.27, 20), pants, [0, -0.13, 0]);
      }
      const kn = joint(`kn${n}`, hip, [0, -0.36, 0]);
      if (robot) {
        put(kn, ball(0.065), shirt);
        put(kn, new RoundedBoxGeometry(0.13, 0.28, 0.13, 2, 0.03), pants, [0, -0.17, 0]);
      } else put(kn, capsule(r * 0.82, 0.24), legM, [0, -0.16, 0]);
      put(kn, robot ? new RoundedBoxGeometry(0.15, 0.1, 0.27, 3, 0.03) : new RoundedBoxGeometry(0.115 * Math.sqrt(B), 0.095, 0.25, 4, 0.045), shoe, [0, -0.363, 0.05]);
    }
  } else if (def.body === 'quad') {
    const horse = o.type === 'horse';
    const cat = o.type === 'cat';
    const dragon = o.type === 'dino';
    const c1 = mat(o.color);
    const c2 = mat(o.color2 ?? '#ffffff');
    const legL = horse ? 0.4 : cat ? 0.27 : 0.3;
    const hips = joint('hips', scaler, [0, legL + 0.1, 0]);
    put(hips, capsule(horse ? 0.155 : 0.145, 0.4), c1, [0, 0.03, 0], [Math.PI / 2, 0, 0], [1, 1, 1]);
    put(hips, ball(0.165), c1, [0, 0.045, 0.21]);
    if (!horse) put(hips, ball(0.135), c2, [0, -0.01, 0.255], undefined, [0.8, 1, 0.9]);
    if (dragon) {
      for (let i = 0; i < 6; i++) put(hips, new THREE.ConeGeometry(0.05, 0.12, 4), c2, [0, 0.21 - Math.abs(i - 2) * 0.008, 0.25 - i * 0.11], undefined, [0.4, 1, 1]);
      for (const s of [-1, 1]) {
        const w = joint(s > 0 ? 'wl' : 'wr', hips, [s * 0.1, 0.16, 0.1]);
        const sh = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.26, 0.16), new THREE.Vector2(0.6, 0.1), new THREE.Vector2(0.44, -0.06), new THREE.Vector2(0.4, -0.2), new THREE.Vector2(0.26, -0.13), new THREE.Vector2(0.16, -0.24), new THREE.Vector2(0.05, -0.15)]);
        const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.014, bevelEnabled: false });
        put(w, geo, c2, [0, 0, 0], [Math.PI / 2, 0, 0], [s, 1, 1]).material = makeMat(o.color2 ?? '#f2cf5b', o.mat, o.opacity, { double: true });
      }
    }
    const neck = joint('neck', hips, [0, 0.13, 0.27]);
    let hy: number;
    let hz: number;
    let R: number;
    if (horse || dragon) {
      R = 0.105;
      hy = horse ? 0.36 : 0.3;
      hz = 0.2;
      put(neck, new THREE.CylinderGeometry(0.075, 0.125, 0.42, 18), c1, [0, 0.14, 0.07], [0.5, 0, 0]);
      put(neck, ball(R), c1, [0, hy, hz]);
      put(neck, capsule(0.07, 0.15), c1, [0, hy - 0.06, hz + 0.13], [Math.PI / 2 + 0.45, 0, 0]);
      if (horse) for (let i = 0; i < 6; i++) put(neck, ball(0.05), c2, [0, hy + 0.09 - i * 0.075, hz - 0.075 - i * 0.045], undefined, [0.5, 1.1, 1]);
      for (const s of [-1, 1]) {
        put(neck, ball(0.024), mat('#1b1d20', 'blank'), [s * 0.085, hy + 0.03, hz + 0.06]);
        put(neck, new THREE.ConeGeometry(0.03, horse ? 0.1 : 0.17, 9), horse ? c1 : c2, [s * 0.055, hy + 0.12, hz - 0.03], [horse ? 0 : -0.5, 0, s * -0.2]);
        put(neck, ball(0.012), mat('#2a1d18'), [s * 0.03, hy - 0.09, hz + 0.265]);
      }
    } else {
      R = cat ? 0.135 : 0.14;
      hy = 0.13;
      hz = 0.13;
      put(neck, ball(R), c1, [0, hy, hz], undefined, [1.05, 1, 0.95]);
      put(neck, capsule(cat ? 0.045 : 0.06, cat ? 0.01 : 0.07), c2, [0, hy - 0.045, hz + (cat ? 0.11 : 0.15)], [Math.PI / 2, 0, 0], [1.15, 1, 1]);
      put(neck, ball(cat ? 0.018 : 0.03), mat(cat ? '#e58a9a' : '#22252a', 'blank'), [0, hy - 0.02, hz + (cat ? 0.165 : 0.245)]);
      for (const s of [-1, 1]) {
        put(neck, ball(0.024), mat(cat ? '#8fd06a' : '#1b1d20', 'blank'), [s * 0.055, hy + 0.035, hz + 0.115]);
        if (cat) put(neck, ball(0.014), mat('#111315', 'blank'), [s * 0.055, hy + 0.035, hz + 0.134], undefined, [0.55, 1, 0.5]);
        if (cat) put(neck, new THREE.ConeGeometry(0.05, 0.1, 4), c1, [s * 0.08, hy + 0.145, hz - 0.01], [0, 0.78, s * -0.2]);
        else put(neck, capsule(0.038, 0.09), mat(shade(o.color, 0.72)), [s * 0.14, hy + 0.01, hz - 0.01], [0, 0, s * 0.3], [0.6, 1, 1]);
      }
      if (!cat) put(neck, new THREE.TorusGeometry(0.1, 0.018, 8, 24), mat('#d8433a'), [0, 0.035, 0.055], [1.1, 0, 0]);
    }
    joint('top', neck, [0, hy + R, hz]);
    joint('mouth', neck, [0, hy - (horse || dragon ? 0.12 : 0.07), hz + (horse || dragon ? 0.28 : 0.2)]);
    joint('back', hips, [0, 0.19, 0]);
    const tail = joint('tail', hips, [0, 0.08, -0.3]);
    if (horse) put(tail, capsule(0.055, 0.34), c2, [0, -0.17, -0.07], [0.35, 0, 0]);
    else if (dragon) for (let i = 0; i < 7; i++) put(tail, ball(0.11 - i * 0.013), i === 6 ? c2 : c1, [0, -0.04 - i * 0.012 + i * i * 0.004, -0.02 - i * 0.095]);
    else put(tail, capsule(cat ? 0.026 : 0.034, cat ? 0.36 : 0.22), c1, [0, cat ? 0.17 : 0.11, -0.08], [-0.45, 0, 0]);
    const lr = horse ? 0.048 : dragon ? 0.06 : 0.045;
    for (const [n, x, z] of [['fl', 1, 0.21], ['fr', -1, 0.21], ['bl', 1, -0.2], ['br', -1, -0.2]] as const) {
      const leg = joint(n, hips, [x * 0.095, -0.02, z]);
      put(leg, capsule(lr * 1.25, legL * 0.3), c1, [0, -legL * 0.18, 0]);
      const kn = joint(`${n}2`, leg, [0, -legL * 0.5, 0]);
      put(kn, capsule(lr, legL * 0.42), c1, [0, -legL * 0.2, 0]);
      put(kn, horse ? new THREE.CylinderGeometry(lr * 1.05, lr * 1.3, 0.07, 14) : ball(lr * 1.3), horse || dragon ? c2 : cat ? c2 : c1, [0, -legL * 0.5 - 0.035, horse ? 0 : 0.02], undefined, horse ? undefined : [1, 0.75, 1.3]);
    }
  } else {
    const c1 = mat(o.color);
    const c2 = mat(o.color2 ?? '#ffffff');
    const hips = joint('hips', scaler, [0, 0.26, 0]);
    put(hips, ball(0.14), c1, [0, 0, 0], [0.35, 0, 0], [0.9, 0.95, 1.35]);
    put(hips, ball(0.115), c2, [0, -0.03, 0.05], [0.35, 0, 0], [0.85, 0.95, 1.2]);
    const neck = joint('neck', hips, [0, 0.09, 0.12]);
    put(neck, ball(0.1), c1, [0, 0.06, 0.03]);
    put(neck, new THREE.ConeGeometry(0.035, 0.11, 10), mat('#f0a030'), [0, 0.05, 0.16], [Math.PI / 2, 0, 0]);
    for (const s of [-1, 1]) {
      put(neck, ball(0.026), mat('#ffffff', 'blank'), [s * 0.055, 0.085, 0.1]);
      put(neck, ball(0.015), mat('#17191c', 'blank'), [s * 0.06, 0.087, 0.12]);
      const w = joint(s > 0 ? 'wl' : 'wr', hips, [s * 0.11, 0.05, 0.02]);
      put(w, ball(0.2), c1, [s * 0.19, 0, -0.02], [0, s * -0.12, 0], [1, 0.08, 0.5]);
      put(w, ball(0.14), mat(shade(o.color, 0.75)), [s * 0.36, 0, -0.06], [0, s * -0.4, 0], [1, 0.07, 0.42]);
      const leg = joint(s > 0 ? 'legL' : 'legR', hips, [s * 0.05, -0.1, 0]);
      put(leg, new THREE.CylinderGeometry(0.01, 0.01, 0.13, 7), mat('#f0a030'), [0, -0.07, 0]);
      put(leg, new THREE.BoxGeometry(0.05, 0.012, 0.09), mat('#f0a030'), [0, -0.145, 0.025]);
    }
    const tail = joint('tail', hips, [0, 0.0, -0.16]);
    put(tail, ball(0.1), mat(shade(o.color, 0.75)), [0, 0.01, -0.07], undefined, [0.7, 0.14, 1.2]);
    joint('top', neck, [0, 0.16, 0.03]);
    joint('mouth', neck, [0, 0.04, 0.21]);
    joint('back', hips, [0, 0.12, -0.03]);
  }

  const rest: Rig['rest'] = {};
  for (const n in joints) rest[n] = { p: joints[n].position.clone(), r: joints[n].rotation.clone() };
  root.traverse((x) => (x.userData.joint = nearestJoint(x, joints)));
  return { root, joints, rest, body: def.body };
}

function nearestJoint(x: THREE.Object3D, joints: Record<string, THREE.Object3D>): string | undefined {
  for (let n: THREE.Object3D | null = x; n; n = n.parent) if (n.name && joints[n.name] === n && !['top', 'back', 'mouth', 'handL', 'handR'].includes(n.name)) return n.name;
  return undefined;
}

// ----- Rörelser -----
// Varje rörelse ger vridning per led och hur hela kroppen flyttas (_p). Framåt är +z; armar/ben framåt = negativ x.

type M = Pose & { _p?: V3 };
const S = Math.sin;
const C = Math.cos;
const T = Math.PI * 2;

/** ph = steg (2π per dubbelsteg), t = tid i sekunder. */
function biped(m: string, t: number, ph: number): M {
  switch (m) {
    case 'walk': {
      const a = 0.55;
      const s = S(ph);
      return {
        hipL: [-s * a, 0, 0], hipR: [s * a, 0, 0],
        knL: [Math.max(0, C(ph)) * 0.95 + 0.06, 0, 0], knR: [Math.max(0, -C(ph)) * 0.95 + 0.06, 0, 0],
        shL: [s * 0.5, 0, 0.09], shR: [-s * 0.5, 0, -0.09], elL: [-0.28 - Math.max(0, -s) * 0.3, 0, 0], elR: [-0.28 - Math.max(0, s) * 0.3, 0, 0],
        spine: [0.03, s * 0.1, 0], neck: [0, -s * 0.07, 0], hips: [0, -s * 0.06, S(ph) * 0.02], _p: [0, -0.035 + Math.abs(C(ph)) * 0.035, 0],
      };
    }
    case 'run': {
      const s = S(ph);
      return {
        hipL: [-s * 0.95 - 0.15, 0, 0], hipR: [s * 0.95 - 0.15, 0, 0],
        knL: [Math.max(0, C(ph)) * 1.6 + 0.25, 0, 0], knR: [Math.max(0, -C(ph)) * 1.6 + 0.25, 0, 0],
        shL: [s * 1.0, 0, 0.12], shR: [-s * 1.0, 0, -0.12], elL: [-1.45, 0, 0], elR: [-1.45, 0, 0],
        spine: [0.2, s * 0.18, 0], neck: [-0.12, -s * 0.12, 0], hips: [0.05, -s * 0.1, 0], _p: [0, -0.05 + Math.abs(C(ph)) * 0.1, 0],
      };
    }
    case 'sneak': {
      const w = biped('walk', t, ph);
      return { ...w, spine: [0.5, 0, 0], neck: [-0.35, S(t * 1.3) * 0.5, 0], shL: [-0.8 + S(ph) * 0.2, 0, 0.2], shR: [-0.8 - S(ph) * 0.2, 0, -0.2], elL: [-1.3, 0, 0], elR: [-1.3, 0, 0], hipL: [w.hipL[0] - 0.55, 0, 0.05], hipR: [w.hipR[0] - 0.55, 0, -0.05], knL: [w.knL[0] * 0.7 + 0.85, 0, 0], knR: [w.knR[0] * 0.7 + 0.85, 0, 0], _p: [0, -0.13, 0] };
    }
    case 'wave':
      return { ...biped('idle', t, 0), shR: [0, 0, -2.55], elR: [0, 0, -0.3 + S(t * 9) * 0.42], neck: [0, 0, 0.1], spine: [0, 0, 0.05] };
    case 'talk':
      return { ...biped('idle', t, 0), shL: [-0.35 + S(t * 3.1) * 0.2, 0, 0.2], elL: [-1.25 + S(t * 4.3) * 0.4, 0, 0.1], shR: [-0.4 + S(t * 2.7 + 1) * 0.25, 0, -0.2], elR: [-1.3 + S(t * 3.9 + 2) * 0.45, 0, -0.1], neck: [S(t * 5) * 0.07, S(t * 1.7) * 0.15, S(t * 2.3) * 0.05] };
    case 'jump': {
      const k = (t * 1.1) % 1;
      const air = k > 0.25 && k < 0.8 ? S(((k - 0.25) / 0.55) * Math.PI) : 0;
      const q = k < 0.25 ? S((k / 0.25) * Math.PI) : k > 0.8 ? S(((k - 0.8) / 0.2) * Math.PI) * 0.7 : 0;
      return { hipL: [-q * 1.0 - air * 0.25, 0, 0], hipR: [-q * 1.0 - air * 0.25, 0, 0], knL: [q * 1.8 + air * 0.5, 0, 0], knR: [q * 1.8 + air * 0.5, 0, 0], shL: [q * 0.8 - air * 0.6, 0, 0.15 + air * 2.2], shR: [q * 0.8 - air * 0.6, 0, -0.15 - air * 2.2], elL: [-0.3, 0, 0], elR: [-0.3, 0, 0], spine: [q * 0.45, 0, 0], neck: [-q * 0.2, 0, 0], _p: [0, air * 0.55 - q * 0.17, 0] };
    }
    case 'cheer': {
      const b = Math.abs(S(t * 6));
      return { shL: [0, 0, 2.6 + S(t * 12) * 0.18], shR: [0, 0, -2.6 - S(t * 12) * 0.18], elL: [0, 0, 0.25], elR: [0, 0, -0.25], hipL: [-0.1, 0, 0.06], hipR: [-0.1, 0, -0.06], knL: [0.2, 0, 0], knR: [0.2, 0, 0], neck: [-0.15, 0, 0], _p: [0, b * 0.16 - 0.01, 0] };
    }
    case 'clap': {
      const k = 0.5 + 0.5 * S(t * 13);
      return { ...biped('idle', t, 0), shL: [-0.95, -0.35 - k * 0.3, 0.05], shR: [-0.95, 0.35 + k * 0.3, -0.05], elL: [-1.0, -0.35, 0], elR: [-1.0, 0.35, 0], neck: [0.05 * S(t * 13), 0, 0] };
    }
    case 'dance': {
      const b = t * T * 1.0;
      const s = S(b);
      return { hips: [0, s * 0.35, s * 0.12], spine: [0.05, -s * 0.3, -s * 0.2], neck: [S(b * 2) * 0.1, 0, s * 0.18], shL: [-0.7 + S(b * 2) * 0.5, 0, 0.55 + s * 0.5], shR: [-0.7 - S(b * 2) * 0.5, 0, -0.55 + s * 0.5], elL: [-1.5, 0, 0], elR: [-1.5, 0, 0], hipL: [-0.15 - Math.max(0, s) * 0.5, 0, 0.12 - s * 0.12], hipR: [-0.15 - Math.max(0, -s) * 0.5, 0, -0.12 - s * 0.12], knL: [0.3 + Math.max(0, s) * 0.8, 0, 0], knR: [0.3 + Math.max(0, -s) * 0.8, 0, 0], _p: [s * 0.06, -0.035 + Math.abs(C(b)) * 0.045, 0] };
    }
    case 'disco': {
      const b = t * T * 1.05;
      const up = S(b / 2) > 0 ? 1 : 0;
      const k = Math.abs(S(b / 2)) ** 0.35;
      return { hips: [0, 0.25 * S(b), S(b) * 0.1], spine: [0, 0.2 * S(b), 0], neck: [0, -0.4 * (up ? k : -k) * 0.6, 0], shR: up ? [-0.3 * k, 0, -2.4 * k] : [-0.7 * k, 0.9 * k, -0.2], elR: up ? [0, 0, -0.1] : [-0.5 * k, 0, 0], shL: [0.35, 0, 0.75], elL: [-1.5, 0, 0.3], hipL: [-0.18, 0, 0.18], hipR: [-0.18, 0, -0.18], knL: [0.3 + S(b * 2) * 0.12, 0, 0], knR: [0.3 - S(b * 2) * 0.12, 0, 0], _p: [S(b) * 0.05, -0.03 + S(b * 2) * 0.02, 0] };
    }
    case 'spin': {
      const y = t * T * 0.9;
      return { hips: [0, y, 0], shL: [-0.7, 0, 1.0], shR: [-0.7, 0, -1.0], elL: [-0.9, 0, 0], elR: [-0.9, 0, 0], hipR: [-0.95, 0, -0.35], knR: [1.7, 0, 0], _p: [0, 0.0, 0] };
    }
    case 'sit':
      return { hipL: [-1.5, 0, 0.08], hipR: [-1.5, 0, -0.08], knL: [1.45, 0, 0], knR: [1.45, 0, 0], shL: [-0.55, 0, 0.1], shR: [-0.55, 0, -0.1], elL: [-0.7, 0, 0], elR: [-0.7, 0, 0], spine: [-0.03 + S(t * 1.7) * 0.015, 0, 0], neck: [S(t * 0.9) * 0.04, S(t * 0.6) * 0.18, 0], _p: [0, -0.3, 0] };
    case 'point':
      return { ...biped('idle', t, 0), shR: [-1.5, 0.12, -0.05], elR: [-0.05, 0, 0], spine: [0.04, 0.18, 0], neck: [0, 0.05, 0] };
    case 'think':
      return { ...biped('idle', t, 0), shR: [-1.05, 0.55, -0.05], elR: [-2.05, 0, 0], shL: [-0.55, -0.6, 0.05], elL: [-1.5, 0, 0], neck: [0.12, S(t * 0.8) * 0.12 - 0.1, 0.1] };
    case 'sad':
      return { spine: [0.28 + S(t * 1.5) * 0.02, 0, 0], neck: [0.5, S(t * 1.1) * 0.12, 0], shL: [-0.25, 0, 0.03], shR: [-0.25, 0, -0.03], elL: [-0.1, 0, 0], elR: [-0.1, 0, 0] };
    case 'punch': {
      const a = Math.max(0, S(t * 7)) ** 2;
      const b = Math.max(0, S(t * 7 + Math.PI)) ** 2;
      return { shL: [lerp(-0.6, -1.5, a), 0, 0.2], elL: [lerp(-2.1, -0.1, a), 0, 0], shR: [lerp(-0.6, -1.5, b), 0, -0.2], elR: [lerp(-2.1, -0.1, b), 0, 0], spine: [0.12, (b - a) * 0.45, 0], hipL: [-0.35, 0, 0.1], hipR: [0.2, 0, -0.1], knL: [0.45, 0, 0], knR: [0.35, 0, 0], _p: [0, -0.04 + Math.abs(S(t * 7)) * 0.02, 0] };
    }
    case 'swing': {
      const k = (t * 0.9) % 1;
      const u = k < 0.4 ? S((k / 0.4) * (Math.PI / 2)) : k < 0.58 ? 1 - ((k - 0.4) / 0.18) * 1.35 : -0.35 + ((k - 0.58) / 0.42) * 0.35;
      return { ...biped('idle', t, 0), shR: [-0.75 - u * 1.75, 0.2 - u * 0.2, -0.15], elR: [-0.3 - Math.max(0, u) * 1.0, 0, 0], spine: [0.08 - u * 0.12, -u * 0.35, 0], hipL: [-0.28, 0, 0.05], hipR: [0.22, 0, -0.05], knL: [0.3, 0, 0], knR: [0.15, 0, 0], _p: [0, -0.02, 0] };
    }
    case 'magic':
      return { ...biped('idle', t, 0), shR: [-1.75 + S(t * 4) * 0.28, 0, -0.25 + C(t * 4) * 0.28], elR: [-0.35, 0, 0], shL: [-0.5, 0, 0.7 + S(t * 2) * 0.1], elL: [-0.7, 0, 0], spine: [-0.05, 0.12, 0], neck: [-0.1, 0, 0] };
    case 'guitar': {
      const b = t * T * 1.6;
      return { ...biped('idle', t, 0), shL: [-0.75, 0, 0.75], elL: [-1.25 + S(t * 2.2) * 0.12, -0.3, 0], shR: [-0.3, 0.3, -0.25], elR: [-1.35 + S(b) * 0.3, 0.5, 0], spine: [0.05, 0, S(t * 2.5) * 0.06], neck: [0.2 + Math.abs(S(b / 2)) * 0.2, 0.15, 0], hipL: [-0.12, 0, 0.12], hipR: [-0.12, 0, -0.12], knL: [0.22 + S(b) * 0.06, 0, 0], knR: [0.22 - S(b) * 0.06, 0, 0], _p: [0, -0.015, 0] };
    }
    case 'push': {
      const w = biped('walk', t, t * 5);
      return { ...w, spine: [0.45, 0, 0], neck: [-0.3, 0, 0], shL: [-1.75, 0, 0.05], shR: [-1.75, 0, -0.05], elL: [-0.35, 0, 0], elR: [-0.35, 0, 0], _p: [0, -0.06, 0] };
    }
    case 'fly':
      return { hips: [1.35, 0, S(t * 1.4) * 0.12], shL: [-2.95, 0, 0.12], shR: [-2.95, 0, -0.12], elL: [0, 0, 0], elR: [0, 0, 0], neck: [-0.95, 0, 0], hipL: [0.05 + S(t * 3) * 0.06, 0, 0.03], hipR: [0.05 - S(t * 3) * 0.06, 0, -0.03], knL: [0.1, 0, 0], knR: [0.18, 0, 0], _p: [0, 0.35 + S(t * 2) * 0.07, 0] };
    case 'swim': {
      const w = t * 4;
      return { hips: [1.4, S(w) * 0.0, S(w) * 0.2], shL: [-w, 0, 0.1], shR: [-w + Math.PI, 0, -0.1], elL: [-0.2, 0, 0], elR: [-0.2, 0, 0], neck: [-0.7, S(w) * 0.25, 0], hipL: [S(w * 2.5) * 0.3, 0, 0], hipR: [-S(w * 2.5) * 0.3, 0, 0], knL: [0.2, 0, 0], knR: [0.2, 0, 0], _p: [0, -0.55 + S(w) * 0.03, 0] };
    }
    case 'fall': {
      const k = clamp(t / 0.7, 0, 1);
      const e = k * k;
      return { hips: [-1.5 * e, 0, 0], shL: [-0.4 * e, 0, 1.25 * e], shR: [-0.4 * e, 0, -1.25 * e], hipL: [-0.12 * e, 0, 0.2 * e], hipR: [-0.35 * e, 0, -0.15 * e], knL: [0.1 * e, 0, 0], knR: [0.6 * e, 0, 0], neck: [0.15 * e, 0.3 * e, 0], _p: [0, -0.66 * e, 0] };
    }
    case 'sleep':
      return { hips: [-1.5, 0, 0], shL: [-0.45, -0.3, 0.25], shR: [-0.45, 0.3, -0.25], elL: [-1.3, -0.2, 0], elR: [-1.3, 0.2, 0], neck: [0.1, 0, 0], spine: [S(t * 1.6) * 0.03, 0, 0], _p: [0, -0.66, 0] };
    case 'still':
      return { shL: [0, 0, 0.1], shR: [0, 0, -0.1] };
    default:
      return { shL: [S(t * 1.6) * 0.03, 0, 0.1 + S(t * 1.6) * 0.02], shR: [S(t * 1.6 + 0.4) * 0.03, 0, -0.1 - S(t * 1.6) * 0.02], elL: [-0.14, 0, 0], elR: [-0.14, 0, 0], spine: [S(t * 1.6) * 0.018, 0, 0], neck: [S(t * 1.6 + 1) * 0.02, S(t * 0.5) * 0.1, 0] };
  }
}

function quad(m: string, t: number, ph: number): M {
  const wag: V3 = [0, S(t * 8) * 0.45, 0];
  switch (m) {
    case 'walk': {
      const l = (o: number): V3 => [-S(ph + o) * 0.5, 0, 0];
      const k = (o: number): V3 => [Math.max(0, C(ph + o)) * 0.8, 0, 0];
      return { fl: l(0), br: l(0.5), fr: l(Math.PI), bl: l(Math.PI + 0.5), fl2: k(0), br2: k(0.5), fr2: k(Math.PI), bl2: k(Math.PI + 0.5), neck: [S(ph * 2) * 0.05, 0, 0], tail: [0, S(ph) * 0.3, 0], hips: [0, 0, S(ph) * 0.03], _p: [0, Math.abs(S(ph)) * 0.015, 0], wl: [0, 0, 0.75], wr: [0, 0, -0.75] };
    }
    case 'run': {
      const f = S(ph);
      const g = S(ph + 2.3);
      return { fl: [-f * 0.95, 0, 0], fr: [-S(ph - 0.45) * 0.95, 0, 0], bl: [-g * 0.95, 0, 0], br: [-S(ph + 1.85) * 0.95, 0, 0], fl2: [Math.max(0, C(ph)) * 1.2, 0, 0], fr2: [Math.max(0, C(ph - 0.45)) * 1.2, 0, 0], bl2: [Math.max(0, C(ph + 2.3)) * 1.1, 0, 0], br2: [Math.max(0, C(ph + 1.85)) * 1.1, 0, 0], hips: [S(ph + 1) * 0.13, 0, 0], neck: [-S(ph + 1) * 0.15 - 0.05, 0, 0], tail: [0.3 + S(ph) * 0.2, 0, 0], _p: [0, Math.max(0, S(ph + 0.6)) * 0.09, 0], wl: [0, 0, 0.5], wr: [0, 0, -0.5] };
    }
    case 'sit':
      return { hips: [-0.62, 0, 0], fl: [0.62, 0, 0], fr: [0.62, 0, 0], bl: [-0.95, 0, 0.15], br: [-0.95, 0, -0.15], bl2: [1.35, 0, 0], br2: [1.35, 0, 0], neck: [0.5 + S(t * 0.9) * 0.05, S(t * 0.7) * 0.3, 0], tail: [0.75, S(t * 7) * 0.5, 0], _p: [0, -0.085, 0], wl: [0, 0, 0.9], wr: [0, 0, -0.9] };
    case 'jump': {
      const k = (t * 1.2) % 1;
      const a = k > 0.2 ? S(((k - 0.2) / 0.8) * Math.PI) : 0;
      const q = k < 0.2 ? S((k / 0.2) * Math.PI) : 0;
      return { hips: [-a * 0.25 + q * 0.12, 0, 0], fl: [-a * 0.8, 0, 0], fr: [-a * 0.7, 0, 0], bl: [a * 0.6 - q * 0.4, 0, 0], br: [a * 0.7 - q * 0.4, 0, 0], fl2: [a * 0.5 + q * 0.5, 0, 0], fr2: [a * 0.6 + q * 0.5, 0, 0], bl2: [q * 0.7, 0, 0], br2: [q * 0.7, 0, 0], tail: wag, _p: [0, a * 0.42 - q * 0.05, 0], wl: [0, 0, 0.4 + a * 0.5], wr: [0, 0, -0.4 - a * 0.5] };
    }
    case 'eat':
      return { neck: [1.05 + S(t * 6) * 0.09, S(t * 1.1) * 0.15, 0], hips: [0.1, 0, 0], fl: [-0.18, 0, 0], fr: [0.05, 0, 0], tail: [0, S(t * 3) * 0.35, 0], wl: [0, 0, 0.9], wr: [0, 0, -0.9] };
    case 'bark': {
      const b = Math.max(0, S(t * 10)) ** 3;
      return { neck: [-0.15 - b * 0.4, 0, 0], hips: [-b * 0.05, 0, 0], tail: wag, _p: [0, b * 0.03, -b * 0.03], wl: [0, 0, 0.2 + S(t * 6) * 0.3], wr: [0, 0, -0.2 - S(t * 6) * 0.3] };
    }
    case 'sleep':
      return { hips: [0, 0, 0], fl: [-1.45, 0, 0.1], fr: [-1.4, 0, -0.1], bl: [-1.35, 0, 0.2], br: [-1.35, 0, -0.2], bl2: [0.3, 0, 0], br2: [0.3, 0, 0], neck: [0.55 + S(t * 1.4) * 0.03, 0.35, 0], tail: [-0.3, 0.7, 0], _p: [0, -0.24, 0], wl: [0, 0, -0.1], wr: [0, 0, 0.1] };
    case 'still':
      return { wl: [0, 0, 0.8], wr: [0, 0, -0.8] };
    default:
      return { neck: [S(t * 1.5) * 0.03, S(t * 0.6) * 0.2, 0], tail: wag, wl: [0, 0, 0.75 + S(t * 1.5) * 0.08], wr: [0, 0, -0.75 - S(t * 1.5) * 0.08] };
  }
}

function birdM(m: string, t: number): M {
  const fold: M = { wl: [0, 1.25, -0.9], wr: [0, -1.25, 0.9] };
  switch (m) {
    case 'fly': {
      const f = S(t * 17);
      return { wl: [0, 0, 0.1 + f * 0.8], wr: [0, 0, -0.1 - f * 0.8], legL: [1.2, 0, 0], legR: [1.2, 0, 0], hips: [0.1, 0, 0], neck: [-0.1, 0, 0], _p: [0, -f * 0.03, 0] };
    }
    case 'glide':
      return { wl: [0, 0, 0.12 + S(t * 2) * 0.05], wr: [0, 0, -0.12 - S(t * 2) * 0.05], legL: [1.2, 0, 0], legR: [1.2, 0, 0], hips: [0.1, 0, S(t * 1.2) * 0.2] };
    case 'eat': {
      const k = Math.max(0, S(t * 7)) ** 2;
      return { ...fold, hips: [0.35 * k + 0.1, 0, 0], legL: [-0.35 * k - 0.1, 0, 0], legR: [-0.35 * k - 0.1, 0, 0], neck: [0.8 * k, 0, 0] };
    }
    case 'still':
      return fold;
    default:
      return { ...fold, neck: [0, Math.round(S(t * 1.3) * 1.6) * 0.35, Math.round(S(t * 0.9)) * 0.15], tail: [S(t * 5) * 0.1, 0, 0] };
  }
}

export function motionPose(body: FigureDef['body'], m: string, t: number, phase = t * T): M {
  return body === 'biped' ? biped(m, t, phase) : body === 'quad' ? quad(m, t, phase) : birdM(m, t);
}

function blend(a: M, b: M, k: number): M {
  if (k >= 1) return b;
  if (k <= 0) return a;
  const out: M = {} as M;
  const z: V3 = [0, 0, 0];
  for (const j of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[j] ?? z;
    const y = b[j] ?? z;
    // Snurr räknas av till närmaste varv så att figuren inte snurrar tillbaka hela vägen.
    const near = (u: number, v: number) => u + Math.round((v - u) / T) * T;
    out[j] = [lerp(near(x[0], y[0]), y[0], k), lerp(near(x[1], y[1]), y[1], k), lerp(near(x[2], y[2]), y[2], k)];
  }
  return out;
}

/** Hela posen för en figur vid tiden t: vald rörelse + egen pose. */
export function figurePose(o: Obj, t: number, pose: Pose | undefined): M {
  const body = FIGURES[o.type]?.body ?? 'biped';
  const size = (FIGURES[o.type]?.scale ?? 1) * Math.max(0.05, Math.abs(o.s[1]));
  const v = speedAt(o, t);
  const single = (m: string, since: number): M => {
    if (m !== 'auto') {
      const rate = m === 'run' ? 2.5 : m === 'walk' ? 1.05 : m === 'sneak' ? 0.7 : 1;
      if ((m === 'walk' || m === 'run' || m === 'sneak') && v > 0.05) return motionPose(body, m, since, stepPhase(m, size, o, t));
      return motionPose(body, m, since, since * rate * T);
    }
    const idle = motionPose(body, 'idle', t);
    if (body === 'bird') {
      const y = o.keys.length ? Math.max(...o.keys.map((k) => k.p[1])) : o.p[1];
      return v > 0.1 || y > 0.4 ? motionPose(body, 'fly', t) : idle;
    }
    if (v < 0.03) return idle;
    const vn = v / size;
    const walk = motionPose(body, 'walk', t, stepPhase('walk', size, o, t));
    if (vn < 1.9) return blend(idle, walk, clamp(vn / 0.5, 0, 1));
    return blend(walk, motionPose(body, 'run', t, stepPhase('run', size, o, t)), clamp((vn - 1.9) / 0.7, 0, 1));
  };
  const a = actAt(o, t);
  let m = single(a.m, a.since);
  if (a.prev && a.k < 1) m = blend(single(a.prev, a.prevSince), m, a.k);
  if (pose) {
    m = { ...m };
    for (const j in pose) m[j] = [(m[j]?.[0] ?? 0) + pose[j][0], (m[j]?.[1] ?? 0) + pose[j][1], (m[j]?.[2] ?? 0) + pose[j][2]];
  }
  return m;
}

/** Stegen följer sträckan så att fötterna inte glider. */
function stepPhase(m: string, size: number, o: Obj, t: number) {
  const body = FIGURES[o.type]?.body ?? 'biped';
  const stride = (body === 'quad' ? (m === 'run' ? 1.5 : 0.62) : m === 'run' ? 2.3 : 1.45) * size;
  return (travelled(o, t) / stride) * T;
}

export function applyPose(rig: Rig, m: M) {
  for (const n in rig.joints) {
    const j = rig.joints[n];
    const r = rig.rest[n];
    const v = m[n];
    j.rotation.set(r.r.x + (v?.[0] ?? 0), r.r.y + (v?.[1] ?? 0), r.r.z + (v?.[2] ?? 0));
  }
  const hips = rig.joints.hips;
  const rp = rig.rest.hips.p;
  const p = m._p ?? [0, 0, 0];
  hips.position.set(rp.x + p[0], rp.y + p[1], rp.z + p[2]);
}
