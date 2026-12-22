/**
 * Partikeleffekter. Varje partikel räknas fram direkt ur tiden (ingen historik), så att effekten
 * ser likadan ut när man drar i tidslinjen, spelar upp och sparar som film.
 */
import * as THREE from 'three';

export interface FxDef {
  name: string;
  color: string;
  color2: string;
  n: number;
  life: number;
  /** Alla partiklar på en gång (smäll) i stället för en ström. */
  burst?: number;
  add?: boolean;
  shape: number;
  light?: number;
  kind: 'effekt' | 'väder';
}

// Former i skuggaren: 0 mjuk, 1 ring, 2 stjärna, 3 ruta, 4 hjärta, 5 streck, 6 rund skarp, 7 löv
export const FX: Record<string, FxDef> = {
  fire: { name: 'Eld', color: '#ff7a1a', color2: '#ffd257', n: 150, life: 1.1, add: true, shape: 0, light: 1, kind: 'effekt' },
  smoke: { name: 'Rök', color: '#8a8f96', color2: '#d5d9de', n: 90, life: 3.6, shape: 0, kind: 'effekt' },
  sparks: { name: 'Gnistor', color: '#ffb52e', color2: '#fff2b0', n: 130, life: 1, add: true, shape: 0, light: 0.5, kind: 'effekt' },
  explosion: { name: 'Explosion', color: '#ff6a1f', color2: '#ffe08a', n: 260, life: 1.5, burst: 1.5, add: true, shape: 0, light: 3, kind: 'effekt' },
  fireworks: { name: 'Fyrverkeri', color: '#ff4f7b', color2: '#5ec8ff', n: 480, life: 2, add: true, shape: 0, light: 0.6, kind: 'effekt' },
  magic: { name: 'Trolldamm', color: '#b07bff', color2: '#ffe27a', n: 110, life: 1.8, add: true, shape: 2, light: 0.4, kind: 'effekt' },
  confetti: { name: 'Konfetti', color: '#ff4f7b', color2: '#38b6ff', n: 220, life: 4, shape: 3, kind: 'effekt' },
  hearts: { name: 'Hjärtan', color: '#ff4668', color2: '#ff9db0', n: 22, life: 2.6, shape: 4, kind: 'effekt' },
  bubbles: { name: 'Bubblor', color: '#c8f0ff', color2: '#ffffff', n: 46, life: 4, shape: 1, kind: 'effekt' },
  fountain: { name: 'Vattenstråle', color: '#6ec3f2', color2: '#ffffff', n: 320, life: 1.35, shape: 0, kind: 'effekt' },
  jet: { name: 'Raketmotor', color: '#ff8a2a', color2: '#fff1b8', n: 190, life: 0.55, add: true, shape: 0, light: 1.6, kind: 'effekt' },
  dust: { name: 'Damm', color: '#cdb891', color2: '#e6dac0', n: 60, life: 1.7, shape: 0, kind: 'effekt' },
  portal: { name: 'Portal', color: '#3fd0ff', color2: '#b47bff', n: 260, life: 1.6, add: true, shape: 0, light: 1, kind: 'effekt' },
  fireflies: { name: 'Eldflugor', color: '#d8ff7a', color2: '#fff7b0', n: 36, life: 5, add: true, shape: 0, kind: 'effekt' },
};

const VERT = `
attribute float size; attribute vec4 tint; attribute float rot;
uniform float scale; varying vec4 vC; varying float vR;
void main(){ vC=tint; vR=rot; vec4 mv=modelViewMatrix*vec4(position,1.0);
 float s=length(modelMatrix[0].xyz);
 gl_PointSize=clamp(size*s*scale/max(0.1,-mv.z),0.0,900.0); gl_Position=projectionMatrix*mv; }`;
const FRAG = `
uniform int shape; varying vec4 vC; varying float vR;
void main(){ vec2 p=gl_PointCoord*2.0-1.0; p.y=-p.y; float c=cos(vR),s=sin(vR); p=mat2(c,-s,s,c)*p; float r=length(p); float a=1.0; vec3 col=vC.rgb;
 if(shape==0){ a=pow(max(0.0,1.0-r),1.6); }
 else if(shape==1){ a=smoothstep(1.0,0.93,r)*(0.12+0.8*smoothstep(0.7,0.95,r))+smoothstep(0.22,0.08,length(p-vec2(-0.4,0.45)))*0.9; }
 else if(shape==2){ float d=pow(abs(p.x),0.55)+pow(abs(p.y),0.55); a=smoothstep(1.0,0.55,d)+max(0.0,0.35-r); }
 else if(shape==3){ if(abs(p.x)>0.55||abs(p.y)>0.38*abs(cos(vR*2.3))+0.05) discard; }
 else if(shape==4){ vec2 q=vec2(abs(p.x)*1.15,p.y*1.1+0.25-0.0); q.y-=sqrt(max(0.0,q.x))*0.62; a=smoothstep(0.72,0.62,length(q)); }
 else if(shape==5){ a=smoothstep(0.05,0.0,abs(gl_PointCoord.x-0.5))*0.8; }
 else if(shape==6){ a=smoothstep(1.0,0.75,r); }
 else { a=smoothstep(1.0,0.9,length(vec2(p.x*(1.9+p.y*0.5),p.y))); }
 a*=vC.a; if(a<0.004) discard; gl_FragColor=vec4(col,a);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;

/** Slumptal 0–1 som alltid blir likadant för samma nummer. */
export const rnd = (i: number, k = 0) => {
  const x = Math.sin(i * 127.1 + k * 311.7 + 74.7) * 43758.5453;
  return x - Math.floor(x);
};

class Points {
  pts: THREE.Points;
  pos: Float32Array;
  size: Float32Array;
  tint: Float32Array;
  rot: Float32Array;
  mat: THREE.ShaderMaterial;
  constructor(readonly n: number, shape: number, add: boolean) {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    this.tint = new Float32Array(n * 4);
    this.rot = new Float32Array(n);
    for (const [k, a, s] of [['position', this.pos, 3], ['size', this.size, 1], ['tint', this.tint, 4], ['rot', this.rot, 1]] as const) {
      const at = new THREE.BufferAttribute(a, s);
      at.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(k, at);
    }
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { scale: { value: 600 }, shape: { value: shape } }, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.pts = new THREE.Points(g, this.mat);
    this.pts.frustumCulled = false;
    this.pts.renderOrder = 5;
    this.pts.userData.fx = true;
  }
  set(i: number, x: number, y: number, z: number, size: number, c: THREE.Color, a: number, rot = 0) {
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.size[i] = size;
    this.tint[i * 4] = c.r;
    this.tint[i * 4 + 1] = c.g;
    this.tint[i * 4 + 2] = c.b;
    this.tint[i * 4 + 3] = a;
    this.rot[i] = rot;
  }
  hide(i: number) {
    this.size[i] = 0;
    this.tint[i * 4 + 3] = 0;
  }
  flush() {
    const g = this.pts.geometry;
    for (const k of ['position', 'size', 'tint', 'rot']) (g.getAttribute(k) as THREE.BufferAttribute).needsUpdate = true;
  }
  dispose() {
    this.pts.geometry.dispose();
    this.mat.dispose();
  }
}

export interface FxOpts {
  size: number;
  amount: number;
  speed: number;
  repeat: number;
}

const PARTY = ['#ff4f7b', '#ffb52e', '#ffe94d', '#4fd17a', '#38b6ff', '#a56bff'].map((c) => new THREE.Color(c));

export class Effect {
  readonly root = new THREE.Group();
  private p: Points;
  private light: THREE.PointLight | null = null;
  private a: THREE.Color;
  private b: THREE.Color;
  private def: FxDef;
  private c = new THREE.Color();
  constructor(readonly type: string, color: string, color2: string, readonly o: FxOpts) {
    this.def = FX[type] ?? FX.fire;
    this.a = new THREE.Color(color);
    this.b = new THREE.Color(color2);
    this.p = new Points(Math.max(1, Math.round(this.def.n * o.amount)), this.def.shape, !!this.def.add);
    this.root.add(this.p.pts);
    if (this.def.light) {
      this.light = new THREE.PointLight(color, 0, 14 * o.size, 1.6);
      this.light.position.y = type === 'fireworks' ? 5 * o.size : 0.7 * o.size;
      this.root.add(this.light);
    }
  }

  /** t = tid sedan start; end = när strömmen stängs av (partiklar som redan finns lever klart). */
  update(t: number, end: number, scale: number) {
    this.p.mat.uniforms.scale.value = scale;
    const { life, burst } = this.def;
    const sp = this.o.speed;
    const L = life / sp;
    const n = this.p.n;
    let lit = 0;
    if (burst || this.type === 'fireworks') {
      const every = this.type === 'fireworks' ? 0 : this.o.repeat;
      for (let i = 0; i < n; i++) {
        let start = 0;
        let seed = i;
        if (this.type === 'fireworks') {
          const groups = 6;
          const g = i % groups;
          const period = (L + 1.1) * 1.15;
          const off = (g / groups) * period + rnd(g, 9) * 0.25;
          const round = Math.floor((t - off) / period);
          start = off + round * period;
          seed = i + round * 977;
          if (round < 0 || start > end) {
            this.p.hide(i);
            continue;
          }
          lit = Math.max(lit, this.firework(i, g + round * 31, seed, t - start, L));
          continue;
        }
        if (every > 0) {
          const round = Math.floor(t / Math.max(every, L));
          start = round * Math.max(every, L);
          seed = i + round * 977;
        }
        const age = t - start;
        if (t < 0 || age < 0 || age > L || start > end) {
          this.p.hide(i);
          continue;
        }
        this.explode(i, seed, age / L);
        lit = Math.max(lit, (1 - age / L) ** 3);
      }
    } else {
      for (let i = 0; i < n; i++) {
        const cyc = t / L + rnd(i, 1);
        const round = Math.floor(cyc);
        const k = cyc - round;
        const birth = t - k * L;
        if (t < 0 || birth < -1e-6 || birth > end) {
          this.p.hide(i);
          continue;
        }
        this.stream(i, i + (round % 53) * 131, k, t);
      }
      const on = t >= 0 && t <= end + L * 0.5;
      lit = on ? Math.min(1, t / 0.4 + 0.1) * (0.85 + Math.sin(t * 17) * 0.09 + Math.sin(t * 29 + 1) * 0.07) : 0;
    }
    if (this.light) this.light.intensity = lit * 11 * this.def.light! * this.o.size;
    this.p.flush();
  }

  private mix(k: number) {
    return this.c.copy(this.a).lerp(this.b, k);
  }

  private explode(i: number, s: number, k: number) {
    const z = this.o.size;
    const th = rnd(s, 2) * 6.283;
    const cy = rnd(s, 3) * 1.6 - 0.6;
    const q = Math.sqrt(Math.max(0, 1 - Math.min(1, cy * cy)));
    const smoke = i % 3 === 0;
    const v = (smoke ? 1.3 : 2.9) * (0.35 + rnd(s, 4) * 0.75);
    const d = (1 - (1 - k) ** 3) * v * z;
    const y = 0.4 * z + cy * d - (smoke ? -k * 0.9 : k * k * 1.1) * z;
    if (smoke) this.p.set(i, Math.cos(th) * q * d, y, Math.sin(th) * q * d, (0.7 + k * 1.7) * z, this.c.set('#6b3a1e').lerp(this.b, 0.15), (1 - k) ** 2 * 0.5);
    else this.p.set(i, Math.cos(th) * q * d, Math.max(0.02, y), Math.sin(th) * q * d, (0.75 * (1 - k) + 0.08) * z, this.mix(rnd(s, 5) * (1 - k)), (1 - k) ** 1.2 * 0.55);
  }

  private firework(i: number, g: number, s: number, age: number, L: number): number {
    const z = this.o.size;
    const up = 1.1;
    const x0 = (rnd(g, 1) - 0.5) * 5 * z;
    const z0 = (rnd(g, 2) - 0.5) * 3 * z;
    const h = (4 + rnd(g, 3) * 2.5) * z;
    if (age < up) {
      const j = Math.floor(i / 6);
      if (j > 9) {
        this.p.hide(i);
        return 0;
      }
      const k = Math.max(0, age / up - j * 0.02);
      const e = 1 - (1 - k) ** 2;
      this.p.set(i, x0 * k, h * e, z0 * k, (0.16 - j * 0.012) * z, this.c.set('#ffe9b0'), 1 - j / 10);
      return 0;
    }
    const k = (age - up) / L;
    if (k > 1) {
      this.p.hide(i);
      return 0;
    }
    const u = rnd(s, 5) * 2 - 1;
    const a = rnd(s, 6) * 6.283;
    const q = Math.sqrt(1 - u * u);
    const d = (1 - (1 - k) ** 3) * (1.9 + rnd(s, 7) * 0.35) * z;
    const pick = rnd(g, 8);
    this.c.copy(pick < 0.35 ? this.a : pick < 0.7 ? this.b : PARTY[Math.floor(rnd(g, 4) * PARTY.length)]);
    const tw = 0.6 + 0.4 * Math.sin(k * 60 + i);
    this.p.set(i, x0 + Math.cos(a) * q * d, h + u * d - k * k * 1.3 * z, z0 + Math.sin(a) * q * d, (0.3 * (1 - k * 0.6)) * z, this.c, (1 - k) ** 1.1 * (k > 0.5 ? tw : 1));
    return (1 - k) ** 4;
  }

  private stream(i: number, s: number, k: number, t: number) {
    const z = this.o.size;
    const a = rnd(s, 2) * 6.283;
    const r = Math.sqrt(rnd(s, 3));
    const u = rnd(s, 4);
    const P = this.p;
    const fade = Math.min(1, k * 8) * Math.min(1, (1 - k) * 4);
    switch (this.type) {
      case 'fire': {
        const w = r * 0.28 * (1 - k * 0.75) * z;
        const wob = Math.sin(t * 6 + s) * 0.05 * k * z;
        P.set(i, Math.cos(a) * w + wob, (0.05 + k * (0.7 + u * 0.55)) * z, Math.sin(a) * w, (0.5 * (1 - k * 0.72) + 0.05) * z, this.mix((1 - k) ** 1.6 * 0.85), fade * 0.3 * (1 - k * 0.4));
        break;
      }
      case 'smoke':
        P.set(i, Math.cos(a) * r * (0.12 + k * 0.45) * z + k * k * 0.45 * z, k * (2.2 + u * 0.8) * z, Math.sin(a) * r * (0.12 + k * 0.45) * z, (0.35 + k * 1.15) * z, this.mix(u * 0.5 + k * 0.4), fade * 0.3 * (1 - k * 0.6), a);
        break;
      case 'sparks': {
        const v = (0.9 + u * 1.5) * z;
        P.set(i, Math.cos(a) * r * v * k, Math.max(0.01, (1.9 * k * (0.6 + u) - 2.1 * k * k) * z + 0.1 * z), Math.sin(a) * r * v * k, 0.09 * z * (1.2 - k), this.mix(1 - k), (1 - k) * 1.2);
        break;
      }
      case 'magic':
        P.set(i, Math.cos(a + k * 3) * (0.3 + r * 0.55) * z, (0.05 + k * (1.1 + u * 0.8)) * z, Math.sin(a + k * 3) * (0.3 + r * 0.55) * z, (0.1 + u * 0.16) * z * Math.abs(Math.sin(k * 9 + s)), this.mix(u), fade);
        break;
      case 'confetti': {
        const v = (0.5 + u * 1.3) * z;
        const y = k < 0.18 ? (1 - (1 - k / 0.18) ** 2) * (2.1 + u) : (2.1 + u) * (1 - ((k - 0.18) / 0.82) ** 1.15);
        const pick = i % 3 === 0 ? this.a : i % 3 === 1 ? this.b : PARTY[i % PARTY.length];
        P.set(i, Math.cos(a) * v * Math.min(1, k * 5) + Math.sin(t * 2 + s) * 0.12 * z, Math.max(0.02, y * z), Math.sin(a) * v * Math.min(1, k * 5) + Math.cos(t * 1.7 + s) * 0.12 * z, 0.13 * z, pick, Math.min(1, (1 - k) * 8), t * (3 + u * 5) + s);
        break;
      }
      case 'hearts':
        P.set(i, Math.cos(a) * r * 0.5 * z + Math.sin(t * 2.4 + s) * 0.09 * z, k * (1.4 + u * 0.7) * z, Math.sin(a) * r * 0.5 * z, (0.17 + u * 0.14) * z * Math.min(1, k * 6), this.mix(u), Math.min(1, (1 - k) * 3), Math.sin(t * 2 + s) * 0.3);
        break;
      case 'bubbles':
        P.set(i, Math.cos(a) * r * 0.7 * z + Math.sin(t * 1.6 + s) * 0.14 * z, k * (2.3 + u) * z, Math.sin(a) * r * 0.7 * z, (0.1 + u * 0.2) * z, this.mix(u), k > 0.96 ? 0 : Math.min(1, k * 8));
        break;
      case 'fountain': {
        const v = (0.25 + r * 0.4) * z;
        P.set(i, Math.cos(a) * v * k * 1.7, Math.max(0.01, (5.6 * k * (0.85 + u * 0.2) - 5.6 * k * k) * z), Math.sin(a) * v * k * 1.7, (0.09 + k * 0.1) * z, this.mix(u * 0.7), fade * 0.75);
        break;
      }
      case 'jet': {
        const w = r * (0.12 + k * 0.16) * z;
        P.set(i, Math.cos(a) * w, -k * (1.3 + u * 0.5) * z, Math.sin(a) * w, (0.42 * (1 - k * 0.55)) * z, this.mix((1 - k) ** 3), (1 - k) * 0.4);
        break;
      }
      case 'dust':
        P.set(i, Math.cos(a) * (0.2 + k * 0.9 * (0.5 + u)) * z, (0.06 + k * 0.4 * u) * z, Math.sin(a) * (0.2 + k * 0.9 * (0.5 + u)) * z, (0.25 + k * 0.6) * z, this.mix(u), fade * 0.38);
        break;
      case 'portal': {
        const R = (0.85 - k * 0.75 * (i % 4 === 0 ? 1 : 0.12)) * z;
        const an = a + t * 2.2 + k * 2.5;
        P.set(i, Math.cos(an) * R, 1.05 * z + Math.sin(an) * R * 1.15, (u - 0.5) * 0.1 * z, (0.16 + u * 0.14) * z, this.mix(rnd(i, 7)), fade * 0.55);
        break;
      }
      case 'fireflies':
        P.set(i, (Math.cos(a) * r * 2.6 + Math.sin(t * 0.7 + s) * 0.45) * z, (0.3 + u * 1.5 + Math.sin(t * 0.9 + s * 2) * 0.25) * z, (Math.sin(a) * r * 2.6 + Math.cos(t * 0.6 + s) * 0.45) * z, 0.085 * z, this.mix(u), fade * (0.25 + 0.75 * Math.max(0, Math.sin(t * 2.3 + s))));
        break;
    }
  }

  dispose() {
    this.p.dispose();
  }
}

/** Väder över hela scenen. */
export class Weather {
  readonly root = new THREE.Group();
  private p: Points;
  constructor(readonly type: string) {
    const n = type === 'rain' ? 2600 : type === 'snow' ? 1700 : type === 'bubbles' ? 260 : 330;
    this.p = new Points(n, type === 'rain' ? 5 : type === 'snow' ? 6 : type === 'bubbles' ? 1 : 7, false);
    this.root.add(this.p.pts);
  }
  update(t: number, scale: number) {
    this.p.mat.uniforms.scale.value = scale;
    const R = 34;
    const H = 15;
    const c = new THREE.Color();
    const leaves = ['#d9822b', '#c4512d', '#e3b23c', '#9c5b2a'].map((x) => new THREE.Color(x));
    for (let i = 0; i < this.p.n; i++) {
      const x = (rnd(i, 1) - 0.5) * R;
      const z = (rnd(i, 2) - 0.5) * R;
      const v = rnd(i, 4);
      const speed = this.type === 'rain' ? 13 + v * 4 : this.type === 'snow' ? 1 + v * 0.8 : this.type === 'bubbles' ? -(0.7 + v) : 1.1 + v;
      const y = H * (1 - ((((t * speed) / H + rnd(i, 3)) % 1) + 1) % 1);
      const sway = this.type === 'rain' ? 0 : 0.6;
      const px = x + Math.sin(t * (0.6 + v) + i) * sway + (this.type === 'leaves' ? (H - y) * 0.25 : 0);
      const pz = z + Math.cos(t * (0.5 + v) + i * 2) * sway;
      if (this.type === 'rain') this.p.set(i, px, y, pz, 0.62, c.set('#b9d2e6'), 0.55);
      else if (this.type === 'snow') this.p.set(i, px, y, pz, 0.055 + v * 0.06, c.set('#ffffff'), 0.95);
      else if (this.type === 'bubbles') this.p.set(i, px, y, pz, 0.07 + v * 0.14, c.set('#dff6ff'), 0.7);
      else this.p.set(i, px, y, pz, 0.2, leaves[i % 4], 1, t * (1 + v * 2) + i);
    }
    this.p.flush();
  }
  dispose() {
    this.p.dispose();
  }
}
