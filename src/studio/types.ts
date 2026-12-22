/** Datamodellen för 3D-studion. Mått i meter, vinklar i radianer (ordning YXZ), tid i sekunder. */
export type V3 = [number, number, number];

export type Kind = 'shape' | 'drawn' | 'figure' | 'prop' | 'fx' | 'light' | 'group' | 'scatter';

export type Pose = Record<string, V3>;

/** En nyckelbild: hur objektet står vid en viss tid. */
export interface Key {
  t: number;
  p: V3;
  r: V3;
  s: V3;
  pose?: Pose;
}

export interface Act {
  t: number;
  m: string;
}

export interface Path {
  pts: [number, number][];
  t0: number;
  t1: number;
  face: boolean;
}

export type DrawMode = 'cut' | 'puff' | 'lathe' | 'pen' | 'road' | 'lake' | 'hill' | 'wall';

export interface Drawn {
  mode: DrawMode;
  /** 2D-punkter (cut, puff, lathe, road, lake, hill, wall) eller 3D-punkter (pen). */
  pts: number[][];
  /** Tjocklek, höjd eller bredd beroende på sort. */
  d: number;
  w?: number;
}

export interface Look {
  skin: string;
  hair: string;
  hairStyle: string;
  bottom: string;
  shoes: string;
  hat: string;
  hatColor: string;
  outfit: string;
  build: number;
  head: number;
  mood: string;
}

export interface Obj {
  id: string;
  name: string;
  kind: Kind;
  type: string;
  parent?: string;
  /** Del av en figur som objektet sitter fast i (t.ex. handR). */
  bone?: string;
  p: V3;
  r: V3;
  s: V3;
  color: string;
  color2?: string;
  mat: string;
  opacity: number;
  hidden?: boolean;
  text?: string;
  keys: Key[];
  ease: 'smooth' | 'linear' | 'bounce';
  path?: Path;
  loop?: { type: string; speed: number; amount: number };
  /** Syns från/till, och hur objektet dyker upp. */
  t0?: number;
  t1?: number;
  enter?: 'direct' | 'pop' | 'fade' | 'rise';
  look?: Look;
  acts?: Act[];
  autoFace?: boolean;
  pose?: Pose;
  fx?: { size: number; amount: number; speed: number; repeat: number };
  power?: number;
  draw?: Drawn;
  clay?: { pos: string; col?: string };
  scatter?: { x: number; y: number; z: number; r: number; s: number }[];
}

export interface CamKey {
  t: number;
  p: V3;
  q: V3;
  cut?: boolean;
}

export interface Env {
  preset: string;
  hour: number;
  hour2: number | null;
  fog: number;
  weather: string;
  density: number;
  ground: string | null;
  bloom: boolean;
  toon: boolean;
}

export interface Doc {
  id: string;
  name: string;
  v: 1;
  duration: number;
  env: Env;
  objects: Obj[];
  camera: CamKey[];
}
