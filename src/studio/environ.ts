/** Miljön runt scenen: himmel, mark, ljus, bakgrund och väder. */
import * as THREE from 'three';
import type { Env } from './types';
import { instanced, rng, shade } from './props';
import { Weather, rnd } from './fx';
import { clamp, lerp, smooth } from './anim';
import { makeMat } from './mats';

interface Scatter {
  type: string;
  n: number;
  r0: number;
  r1: number;
  s: [number, number];
  c1?: string;
  c2?: string;
  y?: [number, number];
}

export interface Preset {
  name: string;
  ground: string;
  /** Egna himmelsfärger i stället för dygnets: [upp, horisont]. */
  sky?: [string, string];
  hills?: number;
  scatter: Scatter[];
  water?: string;
  hour: number;
  fog: number;
  weather?: string;
  icon: string;
}

export const PRESETS: Record<string, Preset> = {
  studio: { name: 'Tom studio', ground: '#e9e7e2', sky: ['#f4f3f0', '#e4e1da'], scatter: [], hour: 11, fog: 0, icon: 'round' },
  meadow: { name: 'Äng', ground: '#83b85a', hills: 5, hour: 13, fog: 0.15, icon: 'flower', scatter: [
    { type: 'tree', n: 34, r0: 15, r1: 48, s: [1, 1.9] }, { type: 'birch', n: 12, r0: 14, r1: 40, s: [1.1, 1.7] }, { type: 'bush', n: 26, r0: 10, r1: 36, s: [0.8, 1.7] },
    { type: 'grass', n: 260, r0: 2, r1: 26, s: [0.6, 1.2] }, { type: 'flower', n: 70, r0: 4, r1: 20, s: [0.6, 1] }, { type: 'flower', n: 50, r0: 4, r1: 20, s: [0.6, 1], c1: '#f7f7fb' }, { type: 'cloud', n: 9, r0: 30, r1: 70, s: [3, 6], y: [17, 26] } ] },
  forest: { name: 'Skog', ground: '#5f8248', hills: 4, hour: 15, fog: 0.4, icon: 'pine', scatter: [
    { type: 'pine', n: 130, r0: 8.5, r1: 46, s: [1.2, 2.6] }, { type: 'birch', n: 24, r0: 9, r1: 32, s: [1.2, 2] }, { type: 'rock', n: 26, r0: 6, r1: 30, s: [0.5, 1.8] },
    { type: 'mushroom', n: 26, r0: 4, r1: 15, s: [0.4, 0.9] }, { type: 'grass', n: 220, r0: 2, r1: 24, s: [0.7, 1.3], c1: '#4f7f3c', c2: '#6b9a4c' }, { type: 'bush', n: 26, r0: 7, r1: 28, s: [0.8, 1.4], c1: '#477f3d' } ] },
  beach: { name: 'Strand', ground: '#ecd7a4', water: '#2fa3c4', hour: 14, fog: 0.1, icon: 'palm', scatter: [
    { type: 'palm', n: 16, r0: 8, r1: 26, s: [1, 1.6] }, { type: 'rock', n: 16, r0: 7, r1: 24, s: [0.4, 1.4], c1: '#a99c86' }, { type: 'grass', n: 50, r0: 7, r1: 24, s: [0.8, 1.6], c1: '#9db05a' }, { type: 'cloud', n: 7, r0: 35, r1: 75, s: [3, 6], y: [16, 24] } ] },
  snow: { name: 'Vinter', ground: '#f1f6fb', hills: 7, hour: 11, fog: 0.35, weather: 'snow', icon: 'snowman', scatter: [
    { type: 'pine', n: 80, r0: 10, r1: 46, s: [1.1, 2.3], c1: '#7fa79b' }, { type: 'rock', n: 18, r0: 8, r1: 30, s: [0.6, 1.8], c1: '#a4adb8', c2: '#ffffff' }, { type: 'mountain', n: 8, r0: 62, r1: 80, s: [4, 7] } ] },
  desert: { name: 'Öken', ground: '#e0ab6b', hills: 7, hour: 16, fog: 0.25, icon: 'cactus', scatter: [
    { type: 'cactus', n: 28, r0: 8, r1: 42, s: [0.9, 2] }, { type: 'rock', n: 32, r0: 6, r1: 42, s: [0.5, 3], c1: '#b8744a', c2: '#c98a5c' }, { type: 'mountain', n: 7, r0: 60, r1: 80, s: [4, 7], c1: '#b06a45', c2: '#c98a5c' } ] },
  city: { name: 'Stad', ground: '#878c93', hour: 13.5, fog: 0.3, icon: 'skyscraper', scatter: [] },
  room: { name: 'Rum', ground: '#b98a5b', sky: ['#efe6d6', '#efe6d6'], hour: 13, fog: 0, icon: 'sofa', scatter: [] },
  space: { name: 'Rymden', ground: '#8d9099', sky: ['#05070f', '#0b1022'], hills: 6, hour: 10, fog: 0, icon: 'rocket', scatter: [
    { type: 'rock', n: 60, r0: 7, r1: 45, s: [0.4, 3], c1: '#7f828b', c2: '#9b9ea7' }, { type: 'planet', n: 1, r0: 62, r1: 64, s: [11, 12], y: [22, 24] } ] },
  sea: { name: 'Under vattnet', ground: '#c9bd8c', sky: ['#2f9fc0', '#0f5c86'], hills: 4, hour: 12, fog: 0.75, weather: 'bubbles', icon: 'boat', scatter: [
    { type: 'rock', n: 40, r0: 6, r1: 32, s: [0.5, 2.6], c1: '#5b7f86', c2: '#d96f7f' }, { type: 'grass', n: 170, r0: 3, r1: 26, s: [1.6, 4], c1: '#2f8f6d', c2: '#5bb98a' }, { type: 'mushroom', n: 22, r0: 6, r1: 22, s: [0.8, 2], c1: '#e8759a' }, { type: 'cactus', n: 16, r0: 8, r1: 24, s: [0.5, 1.2], c1: '#e58b5a' } ] },
  candy: { name: 'Sagoland', ground: '#f3b3cf', sky: ['#8fd3f4', '#fbe4f0'], hills: 5, hour: 12, fog: 0.25, icon: 'mushroom', scatter: [
    { type: 'tree', n: 30, r0: 12, r1: 44, s: [1, 2], c1: '#ff8fb8', c2: '#fff4e4' }, { type: 'tree', n: 22, r0: 12, r1: 44, s: [1, 1.9], c1: '#7fd8d0', c2: '#fff4e4' }, { type: 'mushroom', n: 34, r0: 6, r1: 30, s: [1, 4.5], c1: '#b58af0' }, { type: 'flower', n: 80, r0: 3, r1: 22, s: [1, 2.2], c1: '#ffe27a', c2: '#ff8fb8' }, { type: 'cloud', n: 12, r0: 26, r1: 60, s: [2.5, 5], c1: '#fff5fa', c2: '#ffe3ef', y: [11, 20] } ] },
};

export const WEATHERS: [string, string][] = [['none', 'Uppehåll'], ['rain', 'Regn'], ['snow', 'Snö'], ['leaves', 'Löv som faller'], ['bubbles', 'Bubblor']];

const SKY: [number, string, string, string, number, number][] = [
  // timme, himmel, horisont, solfärg, solstyrka, himlens styrka
  [0, '#0a1230', '#1d2a52', '#a9bdf0', 0.75, 0.5],
  [4.5, '#16204a', '#4a4a78', '#b9b6e8', 0.6, 0.55],
  [6, '#4b6aa8', '#f3a67a', '#ffb27a', 1.5, 0.8],
  [8, '#5fa0dc', '#e6e8dc', '#ffe6c0', 2.4, 1.15],
  [12, '#3f8edb', '#cfe6f5', '#fff8ea', 3, 1.3],
  [17, '#4c93d6', '#f0e2c4', '#ffe3b5', 2.6, 1.15],
  [19.5, '#46569a', '#f58f5c', '#ff9d5e', 1.7, 0.85],
  [21, '#1c2857', '#8a5c86', '#c8a7dd', 0.8, 0.6],
  [22.5, '#0c1534', '#23305c', '#a9bdf0', 0.7, 0.5],
  [24, '#0a1230', '#1d2a52', '#a9bdf0', 0.75, 0.5],
];

const skyMat = () =>
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sun: { value: new THREE.Vector3(0, 1, 0) }, sunC: { value: new THREE.Color() }, disk: { value: 1 } },
    vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top,hor,sun,sunC; uniform float disk; varying vec3 d;
      void main(){ vec3 n=normalize(d); float h=clamp(n.y,0.0,1.0); vec3 c=mix(hor,top,pow(h,0.5)); float s=max(0.0,dot(n,normalize(sun)));
      c+=sunC*disk*(pow(s,900.0)*1.4+pow(s,60.0)*0.22+pow(s,8.0)*0.09); gl_FragColor=vec4(c,1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });

export class Environ {
  readonly root = new THREE.Group();
  /** Ytor som går att rita och ställa saker på. */
  ground!: THREE.Mesh;
  readonly sun = new THREE.DirectionalLight('#ffffff', 3);
  private hemi = new THREE.HemisphereLight('#ffffff', '#888888', 1);
  private sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private stars: THREE.Points;
  private content = new THREE.Group();
  private water: THREE.Mesh | null = null;
  private weather: Weather | null = null;
  private sig = '';
  private env!: Env;
  /** Hur starkt omgivningen speglas (mindre på natten). */
  reflect = 0.3;
  readonly fog = new THREE.Fog('#ffffff', 20, 100);
  grid = new THREE.GridHelper(40, 40, '#5b6673', '#8c96a1');

  constructor() {
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 20), skyMat());
    this.sky.renderOrder = -10;
    const p: number[] = [];
    for (let i = 0; i < 1300; i++) {
      const v = new THREE.Vector3(rnd(i, 1) * 2 - 1, rnd(i, 2) * 1.1 - 0.05, rnd(i, 3) * 2 - 1).normalize().multiplyScalar(170);
      p.push(v.x, v.y, v.z);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 1.7, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }));
    this.stars.renderOrder = -9;
    const s = this.sun;
    s.castShadow = true;
    s.shadow.mapSize.set(2048, 2048);
    const c = s.shadow.camera;
    c.left = c.bottom = -17;
    c.right = c.top = 17;
    c.near = 1;
    c.far = 90;
    s.shadow.bias = -0.0004;
    s.shadow.normalBias = 0.03;
    (this.grid.material as THREE.Material).transparent = true;
    (this.grid.material as THREE.Material).opacity = 0.28;
    this.grid.position.y = 0.012;
    this.root.add(this.sky, this.stars, s, s.target, this.hemi, this.content, this.grid);
  }

  set(env: Env) {
    this.env = env;
    const sig = JSON.stringify([env.preset, env.ground, env.density, env.toon]);
    if (sig !== this.sig) {
      this.sig = sig;
      this.build();
    }
    if ((this.weather?.type ?? 'none') !== env.weather) {
      this.weather?.root.removeFromParent();
      this.weather?.dispose();
      this.weather = env.weather === 'none' ? null : new Weather(env.weather);
      if (this.weather) this.root.add(this.weather.root);
    }
  }

  private clear() {
    this.content.traverse((x) => {
      const m = x as THREE.Mesh;
      if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose();
      if (m.material) for (const k of Array.isArray(m.material) ? m.material : [m.material]) k.dispose();
      if ((x as THREE.InstancedMesh).isInstancedMesh) (x as THREE.InstancedMesh).dispose();
    });
    this.content.clear();
    this.water = null;
  }

  private build() {
    this.clear();
    const env = this.env;
    const pre = PRESETS[env.preset] ?? PRESETS.meadow;
    const col = env.ground ?? pre.ground;
    const hill = pre.hills ?? 0;
    const height = (x: number, z: number) => {
      const r = Math.hypot(x, z);
      if (pre.water) return z < -9 ? -Math.min(3, (-9 - z) * 0.16) : 0;
      if (!hill) return 0;
      const k = smooth(clamp((r - 19) / 40, 0, 1));
      return k * hill * (0.55 + 0.45 * Math.sin(x * 0.09 + 1.3) * Math.cos(z * 0.08) + 0.35 * Math.sin(x * 0.03 - z * 0.05));
    };
    if (env.preset === 'room') this.buildRoom(col);
    else {
      const g = new THREE.PlaneGeometry(300, 300, 150, 150).rotateX(-Math.PI / 2);
      const p = g.getAttribute('position');
      const cols = new Float32Array(p.count * 3);
      const a = new THREE.Color(col);
      const b = new THREE.Color(shade(col, 0.86));
      const c = new THREE.Color();
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const z = p.getZ(i);
        p.setY(i, height(x, z));
        const n = env.preset === 'studio' ? 0 : 0.5 + 0.5 * Math.sin(x * 0.7 + Math.sin(z * 0.45) * 2) * Math.cos(z * 0.6 + Math.sin(x * 0.3));
        c.copy(a).lerp(b, n * 0.7);
        cols.set([c.r, c.g, c.b], i * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      g.computeVertexNormals();
      this.ground = new THREE.Mesh(g, makeMat('#ffffff', 'matt', 1, { vertexColors: true }));
      this.ground.receiveShadow = true;
      this.content.add(this.ground);
    }
    if (pre.water) {
      this.water = new THREE.Mesh(new THREE.PlaneGeometry(300, 150, 120, 60).rotateX(-Math.PI / 2), makeMat(pre.water, 'blank', 0.86));
      this.water.position.set(0, -0.12, -84);
      this.water.receiveShadow = true;
      this.content.add(this.water);
    }
    if (env.preset === 'city') this.buildCity();
    pre.scatter.forEach((s, k) => {
      const r = rng(101 + k * 37);
      const items: { x: number; y: number; z: number; r: number; s: number }[] = [];
      const n = Math.round(s.n * (s.type === 'planet' ? 1 : env.density));
      let guard = 0;
      while (items.length < n && guard++ < n * 20) {
        const a = r() * Math.PI * 2;
        const d = Math.sqrt(lerp(s.r0 ** 2, s.r1 ** 2, r()));
        const x = Math.cos(a) * d;
        const z = s.type === 'planet' ? -Math.abs(d) * 0.9 : Math.sin(a) * d;
        const sc = lerp(s.s[0], s.s[1], r());
        const rr = r();
        if (pre.water && s.type !== 'cloud' && z < -8) continue;
        // Håll fritt framför motivet där kameran brukar stå.
        if (!s.y && s.type !== 'grass' && s.type !== 'flower' && z > 5 && Math.abs(x) < z * 0.75 && d < 26) continue;
        items.push({ x: s.type === 'planet' ? -24 : x, z, y: s.y ? lerp(s.y[0], s.y[1], rr) : height(x, z) - (s.type === 'rock' ? 0.05 : 0), r: rr * 6.28, s: sc });
      }
      if (!items.length) return;
      const g = instanced(s.type, items, s.c1, s.c2);
      if (s.type === 'cloud' || s.type === 'grass' || s.type === 'flower' || s.type === 'mountain' || s.type === 'planet') g.children.forEach((m) => (m.castShadow = false));
      this.content.add(g);
    });
  }

  private buildRoom(floor: string) {
    const W = 11;
    const D = 9;
    const H = 3.4;
    // Planksgolv
    const g = new THREE.PlaneGeometry(W, D, 1, 1).rotateX(-Math.PI / 2);
    this.ground = new THREE.Mesh(g, makeMat(floor));
    this.ground.receiveShadow = true;
    this.content.add(this.ground);
    for (let i = 0; i <= 26; i++) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.006, D), makeMat(shade(floor, 0.72)));
      l.position.set(-W / 2 + (i * W) / 26, 0, 0);
      this.content.add(l);
    }
    // Väggarna syns bara inifrån, så kameran kan stå utanför.
    const wall = (w: number, x: number, z: number, ry: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), makeMat('#dfe6dd'));
      m.position.set(x, H / 2, z);
      m.rotation.y = ry;
      m.receiveShadow = true;
      this.content.add(m);
      const s = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.16), makeMat('#ffffff'));
      s.position.set(x + Math.sin(ry) * 0.01, 0.08, z + Math.cos(ry) * 0.01);
      s.rotation.y = ry;
      this.content.add(s);
    };
    wall(W, 0, -D / 2, 0);
    wall(W, 0, D / 2, Math.PI);
    wall(D, -W / 2, 0, Math.PI / 2);
    wall(D, W / 2, 0, -Math.PI / 2);
    const add = (w: number, h: number, x: number, y: number, z: number, c: string, k = 'matt') => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), makeMat(c, k));
      m.position.set(x, y, z);
      this.content.add(m);
    };
    for (const x of [-2.6, 2.6]) {
      add(1.9, 1.6, x, 1.9, -D / 2 + 0.01, '#ffffff');
      add(1.7, 1.4, x, 1.9, -D / 2 + 0.02, '#a9d8f2', 'lyser');
      add(0.07, 1.4, x, 1.9, -D / 2 + 0.03, '#ffffff');
      add(1.7, 0.07, x, 1.9, -D / 2 + 0.03, '#ffffff');
    }
  }

  private buildCity() {
    const add = (w: number, d: number, x: number, z: number, y: number, c: string) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), makeMat(c));
      m.position.set(x, y - 0.05, z);
      m.receiveShadow = true;
      this.content.add(m);
    };
    add(140, 6, 0, -8.5, 0.02, '#3f444b');
    for (let i = -20; i <= 20; i++) add(1.5, 0.16, i * 3.4, -8.5, 0.03, '#f0ead6');
    add(140, 2.4, 0, -4.2, 0.1, '#b7bac0');
    add(140, 2.4, 0, -12.8, 0.1, '#b7bac0');
    const r = rng(5);
    const cols = ['#7b8798', '#a0705d', '#8a8377', '#5d7385', '#97a0a8'];
    const lists = cols.map(() => [] as { x: number; y: number; z: number; r: number; s: number }[]);
    for (let row = 0; row < 3; row++)
      for (let i = -9; i <= 9; i++) {
        if (r() > 0.45 + this.env.density * 0.5) continue;
        const s = 1.2 + r() * 0.9 + row * 0.45;
        lists[Math.floor(r() * cols.length)].push({ x: i * 5.6 + r() * 1.2, z: -17 - row * 10 - r() * 2, y: 0, r: 0, s });
      }
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) lists[(i + (s > 0 ? 2 : 0)) % cols.length].push({ x: s * (17 + r() * 3), z: 4 + i * 7, y: 0, r: Math.PI / 2, s: 1.2 + r() * 0.9 });
    lists.forEach((l, i) => l.length && this.content.add(instanced('skyscraper', l, cols[i])));
    this.content.add(instanced('lamp', Array.from({ length: 13 }, (_, i) => ({ x: (i - 6) * 7, z: -4.6, y: 0.1, r: 0, s: 1.25 }))));
    this.content.add(instanced('tree', Array.from({ length: 12 }, (_, i) => ({ x: (i - 5.5) * 7, z: -13, y: 0.1, r: i, s: 1 }))));
  }

  /** Uppdaterar himmel, sol, dimma och väder för klockslaget och tiden i filmen. */
  update(hour: number, t: number, camera: THREE.PerspectiveCamera, scale: number) {
    const pre = PRESETS[this.env.preset] ?? PRESETS.meadow;
    const h = ((hour % 24) + 24) % 24;
    let i = 0;
    while (i < SKY.length - 2 && h >= SKY[i + 1][0]) i++;
    const A = SKY[i];
    const B = SKY[i + 1];
    const k = clamp((h - A[0]) / (B[0] - A[0]), 0, 1);
    const mix = (n: 1 | 2 | 3) => new THREE.Color(A[n]).lerp(new THREE.Color(B[n]), k);
    const top = mix(1);
    const hor = mix(2);
    const sunC = mix(3);
    let power = lerp(A[4], B[4], k);
    let amb = lerp(A[5], B[5], k);
    const day = smooth(clamp(Math.min(h - 4.6, 21.6 - h) / 2, 0, 1));
    const isSun = h > 5 && h < 21;
    const ang = isSun ? ((h - 5) / 16) * Math.PI : (((h < 12 ? h + 24 : h) - 21) / 8) * Math.PI;
    const alt = Math.max(0.16, Math.sin(ang) * 0.95);
    const dir = new THREE.Vector3(Math.cos(ang) * 0.9, alt, 0.52).normalize();
    if (pre.sky) {
      const lit = this.env.preset === 'space' ? 1 : lerp(0.22, 1, day);
      top.set(pre.sky[0]).multiplyScalar(lit);
      hor.set(pre.sky[1]).multiplyScalar(lit);
      if (this.env.preset === 'space') {
        sunC.set('#ffffff');
        power = 3;
        amb = 0.35;
      }
      if (this.env.preset === 'room') {
        power *= 0.75;
        amb *= 1.15;
      }
    }
    if (this.env.weather === 'rain') {
      const g = new THREE.Color('#7e8a96').multiplyScalar(lerp(0.2, 1, day));
      top.lerp(g, 0.75);
      hor.lerp(g, 0.7);
      power *= 0.4;
    }
    const u = this.sky.material.uniforms;
    u.top.value.copy(top);
    u.hor.value.copy(hor);
    u.sun.value.copy(dir).setZ(-dir.z);
    u.sunC.value.copy(sunC);
    u.disk.value = pre.sky && this.env.preset !== 'space' && this.env.preset !== 'candy' ? 0 : this.env.weather === 'rain' ? 0.15 : 1;
    this.sky.position.copy(camera.position);
    this.stars.position.copy(camera.position);
    (this.stars.material as THREE.PointsMaterial).opacity = this.env.preset === 'space' ? 1 : pre.sky ? 0 : 1 - day;
    this.stars.visible = (this.stars.material as THREE.PointsMaterial).opacity > 0.01;
    this.sun.color.copy(sunC);
    this.sun.intensity = power;
    this.sun.position.copy(dir).multiplyScalar(42);
    this.hemi.color.copy(top).lerp(new THREE.Color('#ffffff'), 0.45);
    this.hemi.groundColor.set(this.env.ground ?? pre.ground).multiplyScalar(0.7);
    this.hemi.intensity = amb;
    this.reflect = this.env.preset === 'space' ? 0.25 : lerp(0.06, 0.32, day) * (this.env.weather === 'rain' ? 0.6 : 1);
    this.fog.color.copy(hor);
    const f = this.env.fog;
    this.fog.near = lerp(60, 4, f);
    this.fog.far = lerp(330, 34, Math.sqrt(f));
    if (this.water) {
      const p = this.water.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let n = 0; n < p.count; n++) p.setY(n, Math.sin(p.getX(n) * 0.35 + t * 1.3) * 0.07 + Math.cos(p.getZ(n) * 0.6 + t * 1.7) * 0.07);
      p.needsUpdate = true;
      this.water.geometry.computeVertexNormals();
    }
    this.weather?.update(t, scale);
  }
}
