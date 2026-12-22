/** 3D-ytan: visar filmen, markerar och flyttar saker, ritar i scenen och formar lera. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { Obj, V3 } from './types';
import type { Store } from './store';
import { applyEdit, cameraAt, clamp, hourAt, loopOffset, nearAngle, presence, xform, type Edit } from './anim';
import { applyPose, buildFigure, figurePose, type Rig } from './figure';
import { Effect } from './fx';
import { Environ } from './environ';
import { instanced, PROPS, propGroup } from './props';
import { clayGeometry, clayStart, drawnGeometry, packClay, shapeGeometry, simplify } from './shapes';
import { makeMat, setToon } from './mats';
import { textMesh } from './text';

export interface Node {
  id: string;
  sig: string;
  outer: THREE.Group;
  inner: THREE.Group;
  rig?: Rig;
  fx?: Effect;
  light?: THREE.PointLight;
  helper?: THREE.Object3D;
  faded?: boolean;
}

export type Tool = 'select' | 'pen' | 'road' | 'lake' | 'hill' | 'wall' | 'scatter' | 'path' | 'clay';
export type Brush = 'grab' | 'inflate' | 'push' | 'smooth' | 'paint';

const SURFACE = ['road', 'lake', 'hill', 'wall'];

/** Allt som påverkar hur objektet ser ut (inte var det är) – ändras det byggs modellen om. */
const lookSig = (o: Obj, toon: boolean) => JSON.stringify([o.kind, o.type, o.color, o.color2, o.mat, o.opacity, o.text, o.look, o.draw, o.clay, o.scatter, o.fx, toon]);

export function buildModel(o: Obj): { group: THREE.Group; rig?: Rig } {
  if (o.kind === 'figure') {
    const rig = buildFigure(o);
    return { group: rig.root, rig };
  }
  if (o.kind === 'prop') {
    const g = propGroup(o.type, o.color, o.color2, o.mat, o.opacity);
    return { group: g };
  }
  const g = new THREE.Group();
  if (o.kind === 'scatter') {
    if (o.scatter?.length) g.add(instanced(o.type, o.scatter, o.color, o.color2));
    return { group: g };
  }
  if (o.kind === 'shape' && o.type === 'text') {
    g.add(textMesh(o));
    return { group: g };
  }
  if (o.kind === 'shape' || o.kind === 'drawn') {
    let geo: THREE.BufferGeometry;
    if (o.kind === 'drawn') geo = drawnGeometry(o.draw!);
    else if (o.clay) geo = clayGeometry(o.type, o.clay);
    else geo = shapeGeometry(o.type);
    const painted = !!geo.getAttribute('color');
    const open = o.kind === 'drawn' && ['lathe', 'hill', 'puff', 'road', 'wall'].includes(o.draw!.mode);
    const lake = o.draw?.mode === 'lake';
    const m = new THREE.Mesh(geo, makeMat(painted ? '#ffffff' : o.color, lake && o.mat === 'matt' ? 'blank' : o.mat, o.opacity, { vertexColors: painted, double: open }));
    m.castShadow = !lake && o.mat !== 'glas' && o.draw?.mode !== 'road';
    m.receiveShadow = true;
    g.add(m);
  }
  return { group: g };
}

/** Omgivning som speglas i metall och blanka ytor. */
function reflections(r: THREE.WebGLRenderer) {
  const p = new THREE.PMREMGenerator(r);
  const t = p.fromScene(new RoomEnvironment(), 0.04).texture;
  p.dispose();
  return t;
}

export function disposeTree(root: THREE.Object3D) {
  root.traverse((x) => {
    const m = x as THREE.Mesh;
    if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose();
    if (m.material) for (const k of Array.isArray(m.material) ? m.material : [m.material]) {
      (k as any).map?.dispose?.();
      k.dispose();
    }
  });
}

export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.05, 400);
  readonly orbit: OrbitControls;
  readonly gizmo: TransformControls;
  readonly env = new Environ();
  readonly nodes = new Map<string, Node>();
  private helpers = new THREE.Group();
  private boxes = new Map<string, THREE.Box3Helper>();
  private trail = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: '#1d6fd8', dashSize: 0.18, gapSize: 0.1, depthTest: false, transparent: true, opacity: 0.85 }));
  private trailDots = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: '#1d6fd8', size: 10, sizeAttenuation: false, depthTest: false }));
  private sketch = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#ff5a36', depthTest: false }));
  private ring: THREE.Mesh;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private dirty = true;
  private ready = false;
  /** Filmläge: inga hjälplinjer. */
  clean = false;
  filmCam = false;
  tool: Tool = 'select';
  mode: 'translate' | 'rotate' | 'scale' = 'translate';
  /** Led som vrids när en figur ställs in för hand. */
  joint: string | null = null;
  brush = { kind: 'grab' as Brush, radius: 0.3, strength: 0.5, mirror: true, color: '#2f6fd8' };
  onStroke: (tool: Tool, pts: V3[]) => void = () => {};
  onHint: (s: string) => void = () => {};
  onJoint: (j: string) => void = () => {};
  onFree: () => void = () => {};
  fixedSize: [number, number] | null = null;

  constructor(readonly canvas: HTMLCanvasElement, readonly store: Store) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.scene.fog = this.env.fog;
    this.scene.environment = reflections(this.renderer);
    this.scene.add(this.env.root, this.helpers);
    this.camera.position.set(4.5, 3.4, 8.5);
    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.45, 0.95);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    // Ordningen är viktig: handtagen först, sedan våra egna klick, sist kameran.
    this.gizmo = new TransformControls(this.camera, canvas);
    this.gizmo.setSize(0.85);
    this.scene.add(this.gizmo.getHelper());
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', (e) => this.up(e));
    canvas.addEventListener('dblclick', (e) => this.dbl(e));
    this.orbit = new OrbitControls(this.camera, canvas);
    this.orbit.target.set(0, 0.9, 0);
    this.orbit.maxPolarAngle = Math.PI * 0.495;
    this.orbit.minDistance = 0.6;
    this.orbit.maxDistance = 90;
    this.orbit.addEventListener('change', () => this.invalidate());
    this.orbit.addEventListener('start', () => {
      if (this.filmCam) {
        this.filmCam = false;
        this.onFree();
      }
    });
    this.orbit.update();

    this.gizmo.addEventListener('change', () => this.invalidate());
    this.gizmo.addEventListener('dragging-changed', (e: any) => {
      this.orbit.enabled = !e.value;
      if (e.value) this.gizmoStart();
      else store.changed();
    });
    this.gizmo.addEventListener('objectChange', () => this.gizmoMove());

    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.02, 6, 48), new THREE.MeshBasicMaterial({ color: '#ff5a36', depthTest: false }));
    for (const x of [this.trail, this.trailDots, this.sketch, this.ring]) {
      x.renderOrder = 20;
      x.frustumCulled = false;
      x.visible = false;
      this.helpers.add(x);
    }
    new ResizeObserver(() => this.fixedSize || this.resize()).observe(canvas.parentElement!);
    this.resize();
  }

  invalidate() {
    this.dirty = true;
  }

  resize() {
    const el = this.canvas.parentElement!;
    const [w, h] = this.fixedSize ?? [Math.max(2, el.clientWidth), Math.max(2, el.clientHeight)];
    this.renderer.setPixelRatio(this.fixedSize ? 1 : Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // Rita direkt, annars blinkar ytan till när storleken ändras.
    if (this.ready) this.render(true);
    else this.invalidate();
  }

  // ----- Bygger scenen från filmen -----

  sync() {
    const { doc } = this.store;
    setToon(doc.env.toon);
    this.env.set(doc.env);
    const alive = new Set(doc.objects.map((o) => o.id));
    for (const [id, n] of this.nodes) if (!alive.has(id)) this.drop(id, n);
    for (const o of doc.objects) {
      const sig = lookSig(o, doc.env.toon);
      let n = this.nodes.get(o.id);
      if (!n) {
        n = { id: o.id, sig: '', outer: new THREE.Group(), inner: new THREE.Group() };
        n.outer.rotation.order = 'YXZ';
        n.outer.userData.id = o.id;
        n.outer.add(n.inner);
        this.nodes.set(o.id, n);
      }
      if (n.sig !== sig) {
        n.sig = sig;
        this.rebuild(o, n);
      }
    }
    for (const o of doc.objects) {
      const n = this.nodes.get(o.id)!;
      const pn = o.parent ? this.nodes.get(o.parent) : undefined;
      const parent: THREE.Object3D = pn ? (o.bone && pn.rig?.joints[o.bone]) || pn.inner : this.scene;
      if (n.outer.parent !== parent) parent.add(n.outer);
    }
    this.apply();
    this.attachGizmo();
    this.ready = true;
    this.invalidate();
  }

  private drop(id: string, n: Node) {
    // Barn som sitter fast i figuren ska inte rivas med den.
    for (const m of this.nodes.values()) if (m !== n && this.within(m.outer, n.outer)) this.scene.add(m.outer);
    if (this.gizmo.object && this.within(this.gizmo.object, n.outer)) this.gizmo.detach();
    n.outer.removeFromParent();
    n.fx?.dispose();
    disposeTree(n.outer);
    this.nodes.delete(id);
  }
  private within(x: THREE.Object3D, root: THREE.Object3D) {
    for (let p: THREE.Object3D | null = x; p; p = p.parent) if (p === root) return true;
    return false;
  }

  private rebuild(o: Obj, n: Node) {
    for (const m of this.nodes.values()) if (m !== n && this.within(m.outer, n.outer)) this.scene.add(m.outer);
    if (this.gizmo.object && this.within(this.gizmo.object, n.inner)) this.gizmo.detach();
    n.fx?.dispose();
    disposeTree(n.inner);
    n.inner.clear();
    n.rig = n.fx = n.light = n.helper = undefined;
    n.faded = false;
    if (o.kind === 'fx') {
      n.fx = new Effect(o.type, o.color, o.color2 ?? '#ffffff', o.fx!);
      n.inner.add(n.fx.root);
    } else if (o.kind === 'light') {
      n.light = new THREE.PointLight(o.color, 0, 22, 1.5);
      n.inner.add(n.light);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), makeMat(o.color, 'lyser'));
      n.inner.add(bulb);
    } else {
      const m = buildModel(o);
      n.rig = m.rig;
      n.inner.add(m.group);
      const l = o.kind === 'prop' ? PROPS[o.type].light : undefined;
      if (l) {
        const p = new THREE.PointLight(l[1], l[2], 13, 1.5);
        p.position.y = l[0];
        n.inner.add(p);
      }
    }
    if (o.kind === 'fx') {
      n.helper = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), new THREE.MeshBasicMaterial({ color: o.color, wireframe: true, transparent: true, opacity: 0.9, depthTest: false }));
      n.helper.position.y = o.type === 'jet' ? 0 : 0.15;
      n.inner.add(n.helper);
    }
  }

  /** Ställer allt enligt aktuell tid. */
  apply() {
    const { doc, time: t } = this.store;
    for (const o of doc.objects) {
      const n = this.nodes.get(o.id);
      if (!n) continue;
      const x = xform(o, t);
      n.outer.position.set(...x.p);
      n.outer.rotation.set(x.r[0], x.r[1], x.r[2], 'YXZ');
      n.outer.scale.set(...(x.s.map((v) => (Math.abs(v) < 0.001 ? 0.001 : v)) as V3));
      const l = loopOffset(o.loop, t);
      n.inner.position.set(...l.p);
      n.inner.rotation.set(l.r[0], l.r[1], l.r[2], 'YXZ');
      n.inner.scale.set(...l.s);
      if (n.fx) {
        n.outer.visible = !o.hidden;
        n.fx.update(t - (o.t0 ?? 0), (o.t1 ?? 1e9) - (o.t0 ?? 0), this.pointScale());
      } else {
        const k = presence(o, t, doc.duration);
        n.outer.visible = !o.hidden && k > 0;
        if (o.enter === 'pop' && k < 1) {
          const b = 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
          n.inner.scale.multiplyScalar(Math.max(0.001, b));
        }
        if (o.enter === 'rise' && k < 1) n.inner.position.y -= (1 - k) ** 2 * 2.5;
        if (o.enter === 'fade' || n.faded) this.fade(n, o.enter === 'fade' ? k : 1);
      }
      if (n.light) n.light.intensity = 14 * (o.power ?? 1);
      if (n.rig) applyPose(n.rig, figurePose(o, t, x.pose));
    }
    this.invalidate();
  }

  private fade(n: Node, k: number) {
    n.faded = k < 1;
    n.inner.traverse((x) => {
      const m = (x as THREE.Mesh).material as THREE.Material | undefined;
      if (!m || Array.isArray(m) || m.userData.op === undefined) return;
      const op = m.userData.op * k;
      const tr = op < 1;
      if (m.transparent !== tr) {
        m.transparent = tr;
        m.needsUpdate = true;
      }
      m.opacity = op;
    });
  }

  private pointScale() {
    const h = this.renderer.getDrawingBufferSize(new THREE.Vector2()).y;
    return (h * this.camera.projectionMatrix.elements[5]) / 2;
  }

  render(force = false) {
    if (!this.dirty && !force) return;
    this.dirty = false;
    const { doc, time: t } = this.store;
    if (this.filmCam) {
      const c = cameraAt(doc.camera, t);
      if (c) {
        this.camera.position.set(...c.p);
        this.orbit.target.set(...c.q);
        this.camera.lookAt(...c.q);
      }
    }
    this.camera.updateMatrixWorld();
    this.env.update(hourAt(doc, t), t, this.camera, this.pointScale());
    this.scene.environmentIntensity = this.env.reflect;
    const show = !this.clean;
    this.helpers.visible = show;
    this.env.grid.visible = show && (doc.env.preset === 'studio' || this.tool !== 'select' || this.gizmo.dragging);
    this.gizmo.getHelper().visible = show && !!this.gizmo.object && !this.filmCam;
    for (const n of this.nodes.values()) if (n.helper) n.helper.visible = show;
    if (show) this.updateBoxes();
    if (doc.env.bloom) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  /** En bild av filmen utan hjälplinjer. */
  snapshot(): Promise<Blob | null> {
    const was = this.clean;
    this.clean = true;
    this.render(true);
    return new Promise((ok) => this.canvas.toBlob((b) => ok(b), 'image/png')).then((b) => {
      this.clean = was;
      this.invalidate();
      return b as Blob | null;
    });
  }

  private worldBox(n: Node) {
    n.outer.updateWorldMatrix(true, true);
    const b = new THREE.Box3();
    n.inner.traverse((x) => {
      if ((x as THREE.Mesh).isMesh && !x.userData.fx && x !== n.helper) b.expandByObject(x);
    });
    if (b.isEmpty()) b.setFromCenterAndSize(n.outer.getWorldPosition(new THREE.Vector3()), new THREE.Vector3(0.4, 0.4, 0.4));
    return b;
  }

  private updateBoxes() {
    const { sel } = this.store;
    for (const [id, b] of this.boxes) if (!sel.includes(id) || this.tool === 'clay') {
      b.removeFromParent();
      b.dispose();
      this.boxes.delete(id);
    }
    if (this.tool !== 'clay') for (const id of sel) {
      const n = this.nodes.get(id);
      if (!n) continue;
      let h = this.boxes.get(id);
      if (!h) {
        h = new THREE.Box3Helper(new THREE.Box3(), new THREE.Color('#1d6fd8'));
        this.boxes.set(id, h);
        this.helpers.add(h);
      }
      h.box.copy(this.worldBox(n));
      h.visible = n.outer.visible;
    }
    // Banan som det markerade objektet rör sig längs
    const o = this.store.selected;
    const n = o && this.nodes.get(o.id);
    const moving = o && n && (o.keys.length > 1 || (o.path && o.path.pts.length > 1)) && this.tool === 'select';
    this.trail.visible = this.trailDots.visible = !!moving;
    if (moving) {
      const m = n.outer.parent!.matrixWorld;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 90; i++) pts.push(new THREE.Vector3(...xform(o, (i / 90) * this.store.doc.duration).p).applyMatrix4(m).add(new THREE.Vector3(0, 0.04, 0)));
      this.trail.geometry.setFromPoints(pts);
      this.trail.computeLineDistances();
      const ks = o.keys.length ? o.keys.map((k) => xform(o, k.t).p) : [xform(o, o.path!.t0).p, xform(o, o.path!.t1).p];
      this.trailDots.geometry.setFromPoints(ks.map((p) => new THREE.Vector3(...p).applyMatrix4(m).add(new THREE.Vector3(0, 0.04, 0))));
    }
  }

  // ----- Handtagen -----

  attachGizmo() {
    const o = this.store.selected;
    const n = o && this.nodes.get(o.id);
    if (!n || this.tool !== 'select' || !n.outer.parent) {
      this.gizmo.detach();
      return;
    }
    const j = this.joint && n.rig?.joints[this.joint];
    const target = j || n.outer;
    if (this.gizmo.object !== target) this.gizmo.attach(target);
    this.gizmo.setMode(j ? 'rotate' : this.mode);
    this.gizmo.setSpace(j || this.mode === 'scale' ? 'local' : this.mode === 'rotate' ? 'local' : 'world');
    this.gizmo.setSize(j ? 0.6 : 0.85);
  }

  private last: { p: THREE.Vector3; r: V3; s: THREE.Vector3 } | null = null;
  private gizmoStart() {
    const x = this.gizmo.object;
    if (!x) return;
    this.store.mark();
    this.last = { p: x.position.clone(), r: [x.rotation.x, x.rotation.y, x.rotation.z], s: x.scale.clone() };
  }
  private gizmoMove() {
    const x = this.gizmo.object;
    const o = this.store.selected;
    if (!x || !o || !this.last) return;
    const { time: t, record } = this.store;
    const L = this.last;
    const r: V3 = [nearAngle(x.rotation.x, L.r[0]), nearAngle(x.rotation.y, L.r[1]), nearAngle(x.rotation.z, L.r[2])];
    const dr: V3 = [r[0] - L.r[0], r[1] - L.r[1], r[2] - L.r[2]];
    if (this.joint && x !== this.nodes.get(o.id)?.outer) {
      applyEdit(o, t, { dpose: { [this.joint]: dr } }, record);
    } else {
      const e: Edit = {};
      if (this.mode === 'translate') {
        const d = x.position.clone().sub(L.p);
        e.dp = [d.x, d.y, d.z];
        for (const id of this.store.sel) if (id !== o.id) {
          const q = this.store.get(id);
          if (q && q.parent === o.parent) applyEdit(q, t, { dp: e.dp }, record);
        }
      }
      if (this.mode === 'rotate') e.dr = dr;
      if (this.mode === 'scale') {
        const f = (a: number, b: number) => clamp(a / (b || 1), 0.05, 20);
        for (const a of ['x', 'y', 'z'] as const) x.scale[a] = Math.max(0.03, x.scale[a]);
        e.sf = [f(x.scale.x, L.s.x), f(x.scale.y, L.s.y), f(x.scale.z, L.s.z)];
      }
      applyEdit(o, t, e, record);
    }
    L.p.copy(x.position);
    L.r = r;
    L.s.copy(x.scale);
    this.apply();
  }

  // ----- Peka och dra -----

  private ray = new THREE.Raycaster();
  private aim(e: { clientX: number; clientY: number }) {
    const r = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
    return this.ray;
  }

  private visible(x: THREE.Object3D) {
    for (let p: THREE.Object3D | null = x; p; p = p.parent) if (!p.visible) return false;
    return true;
  }
  private idOf(x: THREE.Object3D): string | null {
    for (let p: THREE.Object3D | null = x; p; p = p.parent) if (p.userData.id) return p.userData.id;
    return null;
  }
  private hits() {
    const roots = this.store.doc.objects.filter((o) => !o.parent).map((o) => this.nodes.get(o.id)!.outer);
    return this.ray.intersectObjects(roots, true).filter((h) => !(h.object as THREE.Points).isPoints && this.visible(h.object));
  }
  /** Översta gruppen som objektet hör till (saker i handen på en figur räknas för sig). */
  topOf(id: string): string {
    let o = this.store.get(id);
    while (o?.parent) {
      const p = this.store.get(o.parent);
      if (!p || p.kind !== 'group') break;
      o = p;
    }
    return o?.id ?? id;
  }

  /** Punkt på marken (eller på en ritad yta) under pekaren. */
  groundPoint(e: { clientX: number; clientY: number }): THREE.Vector3 | null {
    this.aim(e);
    const g = this.ray.intersectObject(this.env.ground)[0];
    if (g) return g.point;
    return this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
  }
  private surfacePoint(e: PointerEvent, lift: number): THREE.Vector3 | null {
    this.aim(e);
    const h = this.hits()[0];
    if (h?.face) {
      const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
      return h.point.clone().addScaledVector(n, lift);
    }
    const g = this.ray.intersectObject(this.env.ground)[0];
    if (g && g.distance < 45) return g.point.clone().add(new THREE.Vector3(0, lift, 0));
    // I luften: rita på ett osynligt papper genom det vi tittar på.
    const nrm = this.camera.getWorldDirection(new THREE.Vector3());
    return this.ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(nrm, this.orbit.target), new THREE.Vector3());
  }

  private drag: { ids: string[]; plane: THREE.Plane; last: THREE.Vector3; inv: THREE.Matrix4; moved: boolean; x: number; y: number } | null = null;
  private stroke: V3[] | null = null;
  private pressed: { x: number; y: number; id: string | null; joint?: string } | null = null;

  private down(e: PointerEvent) {
    this.pressed = null;
    if (e.button !== 0 || this.gizmo.dragging || (this.gizmo.axis && this.gizmo.object && !this.filmCam)) return;
    if (this.tool === 'clay') {
      if (this.clayDown(e)) this.capture(e);
      return;
    }
    if (this.tool !== 'select') {
      const p = this.tool === 'pen' ? this.surfacePoint(e, 0.05) : this.groundPoint(e);
      if (!p) return;
      this.capture(e);
      this.stroke = [[p.x, p.y, p.z]];
      return;
    }
    this.aim(e);
    const h = this.hits()[0];
    const raw = h ? this.idOf(h.object) : null;
    const id = raw ? (this.store.sel.includes(raw) ? raw : this.topOf(raw)) : null;
    this.pressed = { x: e.clientX, y: e.clientY, id, joint: h?.object.userData.joint };
    if (!id || this.filmCam || e.shiftKey || this.joint) return;
    const o = this.store.get(id)!;
    const chosen = this.store.sel.includes(id);
    if (!chosen && (o.kind === 'scatter' || SURFACE.includes(o.draw?.mode ?? '') || o.bone)) return;
    const n = this.nodes.get(id)!;
    const size = this.worldBox(n).getSize(new THREE.Vector3());
    if (!chosen && Math.max(size.x, size.z) > 7) return;
    this.capture(e);
    const ids = chosen ? this.store.sel.filter((q) => this.store.get(q)?.parent === o.parent) : [id];
    this.drag = { ids, plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -h.point.y), last: h.point.clone(), inv: n.outer.parent!.matrixWorld.clone().invert(), moved: false, x: e.clientX, y: e.clientY };
  }
  private capture(e: PointerEvent) {
    this.orbit.enabled = false;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ignorera */
    }
  }

  private move(e: PointerEvent) {
    if (this.tool === 'clay') {
      this.clayMove(e);
      return;
    }
    if (this.stroke) {
      const p = this.tool === 'pen' ? this.surfacePoint(e, 0.05) : this.groundPoint(e);
      if (!p) return;
      const l = this.stroke[this.stroke.length - 1];
      const min = this.tool === 'scatter' ? 0.3 : 0.06;
      if (Math.hypot(p.x - l[0], p.y - l[1], p.z - l[2]) < min) return;
      this.stroke.push([p.x, p.y, p.z]);
      this.sketch.geometry.dispose();
      this.sketch.geometry = new THREE.BufferGeometry().setFromPoints(this.stroke.map((q) => new THREE.Vector3(q[0], q[1] + 0.05, q[2])));
      this.sketch.visible = true;
      this.invalidate();
      return;
    }
    const d = this.drag;
    if (!d) return;
    if (!d.moved) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
      d.moved = true;
      if (!d.ids.every((q) => this.store.sel.includes(q))) this.store.select(d.ids);
      this.store.mark();
    }
    this.aim(e);
    const p = this.ray.ray.intersectPlane(d.plane, new THREE.Vector3());
    if (!p || p.distanceTo(this.camera.position) > 120) return;
    const a = d.last.clone().applyMatrix4(d.inv);
    const b = p.clone().applyMatrix4(d.inv);
    d.last.copy(p);
    const dp: V3 = [b.x - a.x, b.y - a.y, b.z - a.z];
    for (const id of d.ids) applyEdit(this.store.get(id)!, this.store.time, { dp }, this.store.record);
    this.apply();
  }

  private up(e: PointerEvent) {
    this.orbit.enabled = true;
    if (this.tool === 'clay') {
      this.clayUp();
      return;
    }
    if (this.stroke) {
      const s = this.stroke;
      this.stroke = null;
      this.sketch.visible = false;
      this.invalidate();
      this.onStroke(this.tool, this.tool === 'scatter' ? s : simplify(s, this.tool === 'pen' ? 0.012 : 0.04));
      return;
    }
    const d = this.drag;
    this.drag = null;
    if (d?.moved) {
      this.store.changed();
      return;
    }
    const p = this.pressed;
    this.pressed = null;
    if (!p || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 5) return;
    const { sel } = this.store;
    if (p.id && e.shiftKey) this.store.select(sel.includes(p.id) ? sel.filter((x) => x !== p.id) : [...sel, p.id]);
    else if (p.id && this.joint && p.id === this.store.selected?.id && p.joint) this.onJoint(p.joint);
    else this.store.select(p.id ? [p.id] : []);
  }

  private dbl(e: MouseEvent) {
    if (this.tool !== 'select') return;
    this.aim(e);
    const h = this.hits()[0];
    const id = h && this.idOf(h.object);
    if (id) this.store.select([id]);
  }

  /** Ställer objektet på det som finns under det. */
  dropToGround(o: Obj) {
    const n = this.nodes.get(o.id);
    if (!n) return;
    const b = this.worldBox(n);
    const c = b.getCenter(new THREE.Vector3());
    this.ray.set(new THREE.Vector3(c.x, Math.max(b.max.y, b.min.y + 0.05) + 30, c.z), new THREE.Vector3(0, -1, 0));
    const own = this.hits().filter((h) => {
      const id = this.idOf(h.object);
      return id && !this.within(h.object, n.outer) && h.point.y <= b.max.y;
    });
    const g = this.ray.intersectObject(this.env.ground)[0];
    const y = Math.max(own[0]?.point.y ?? -Infinity, g?.point.y ?? 0);
    const s = n.outer.parent!.getWorldScale(new THREE.Vector3()).y || 1;
    this.store.edit(() => applyEdit(o, this.store.time, { dp: [0, (y - b.min.y) / s, 0] }, this.store.record));
  }

  /** Ledig plats nära det vi tittar på. */
  freeSpot(): V3 {
    const t = this.orbit.target;
    const c = new THREE.Vector3(t.x, 0, t.z);
    if (c.length() > 16) c.setLength(16);
    const taken = this.store.doc.objects.filter((o) => !o.parent).map((o) => xform(o, this.store.time).p);
    for (let i = 0; i < 60; i++) {
      const a = i * 2.4;
      const r = i === 0 ? 0 : 0.55 * Math.sqrt(i) + 0.5;
      const p: V3 = [c.x + Math.cos(a) * r, 0, c.z + Math.sin(a) * r];
      if (taken.every((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) > 1)) return p.map((v) => Math.round(v * 20) / 20) as V3;
    }
    return [c.x, 0, c.z];
  }

  focus(ids: string[]) {
    const b = new THREE.Box3();
    for (const id of ids) {
      const n = this.nodes.get(id);
      if (n) b.union(this.worldBox(n));
    }
    if (b.isEmpty()) b.set(new THREE.Vector3(-3, 0, -3), new THREE.Vector3(3, 2, 3));
    const c = b.getCenter(new THREE.Vector3());
    const r = Math.max(0.6, b.getSize(new THREE.Vector3()).length() / 2);
    const dir = this.camera.position.clone().sub(this.orbit.target).normalize();
    this.orbit.target.copy(c);
    this.camera.position.copy(c).addScaledVector(dir, r * 3);
    this.camera.position.y = Math.max(0.3, this.camera.position.y);
    this.orbit.update();
    this.invalidate();
  }

  // ----- Lera -----

  private clay: { mesh: THREE.Mesh; geo: THREE.BufferGeometry; near: Uint32Array[]; o: Obj } | null = null;
  private grab: { idx: number[]; w: number[]; start: Float32Array; from: THREE.Vector3; plane: THREE.Plane; side: number[] } | null = null;
  private working = false;

  startClay(o: Obj) {
    if (!o.clay) {
      const g = clayStart(o.type);
      o.clay = packClay(g);
      g.dispose();
      this.store.changed();
    }
    this.tool = 'clay';
    this.bindClay(o);
    this.attachGizmo();
    this.invalidate();
  }
  private bindClay(o: Obj) {
    let mesh: THREE.Mesh | null = null;
    this.nodes.get(o.id)?.inner.traverse((x) => (x as THREE.Mesh).isMesh && !mesh && (mesh = x as THREE.Mesh));
    if (!mesh) return;
    const geo = (mesh as THREE.Mesh).geometry;
    const n = geo.getAttribute('position').count;
    const sets = Array.from({ length: n }, () => new Set<number>());
    const ix = geo.index!.array;
    for (let i = 0; i < ix.length; i += 3) for (let k = 0; k < 3; k++) sets[ix[i + k]].add(ix[i + ((k + 1) % 3)]).add(ix[i + ((k + 2) % 3)]);
    this.clay = { mesh, geo, near: sets.map((s) => Uint32Array.from(s)), o };
  }
  stopClay() {
    this.clay = null;
    this.ring.visible = false;
    this.tool = 'select';
    this.attachGizmo();
    this.invalidate();
  }

  private clayHit(e: PointerEvent) {
    const o = this.store.selected;
    if (!o?.clay) return null;
    if (!this.clay || this.clay.o !== o || !this.visibleIn(this.clay.mesh)) this.bindClay(o);
    if (!this.clay) return null;
    this.aim(e);
    return this.ray.intersectObject(this.clay.mesh)[0] ?? null;
  }
  private visibleIn(x: THREE.Object3D) {
    return this.within(x, this.scene);
  }
  /** Penselns radie i formens egna mått. */
  private localRadius() {
    const s = this.clay!.mesh.getWorldScale(new THREE.Vector3());
    return this.brush.radius / Math.max(0.01, (s.x + s.y + s.z) / 3);
  }

  private clayDown(e: PointerEvent): boolean {
    const h = this.clayHit(e);
    if (!h) return false;
    this.working = true;
    const c = this.clay!;
    this.store.mark();
    if (this.brush.kind === 'grab') {
      const p = c.geo.getAttribute('position');
      const at = c.mesh.worldToLocal(h.point.clone());
      const R = this.localRadius();
      const g = { idx: [] as number[], w: [] as number[], start: Float32Array.from(p.array), from: h.point.clone(), plane: new THREE.Plane().setFromNormalAndCoplanarPoint(this.camera.getWorldDirection(new THREE.Vector3()), h.point), side: [] as number[] };
      const fall = (d: number) => (d < R ? (1 - (d / R) ** 2) ** 2 : 0);
      for (let i = 0; i < p.count; i++) {
        const dx = p.getX(i);
        const dy = p.getY(i) - at.y;
        const dz = p.getZ(i) - at.z;
        const a = fall(Math.hypot(dx - at.x, dy, dz));
        const b = this.brush.mirror ? fall(Math.hypot(dx + at.x, dy, dz)) : 0;
        if (a > 0 || b > 0) {
          g.idx.push(i);
          g.w.push(a);
          g.side.push(b);
        }
      }
      this.grab = g;
    } else this.dab(h);
    return true;
  }

  private clayMove(e: PointerEvent) {
    const h = this.working && this.brush.kind === 'grab' ? null : this.clayHit(e);
    if (h?.face) {
      this.ring.visible = true;
      this.ring.position.copy(h.point);
      this.ring.scale.setScalar(this.brush.radius);
      this.ring.lookAt(h.point.clone().add(h.face.normal.clone().transformDirection(h.object.matrixWorld)));
      (this.ring.material as THREE.MeshBasicMaterial).color.set(this.brush.kind === 'paint' ? this.brush.color : '#ff5a36');
    } else if (!this.working) this.ring.visible = false;
    this.invalidate();
    if (!this.working || !this.clay) return;
    const g = this.grab;
    if (g) {
      this.aim(e);
      const p = this.ray.ray.intersectPlane(g.plane, new THREE.Vector3());
      if (!p) return;
      const d = this.clay.mesh.worldToLocal(p).sub(this.clay.mesh.worldToLocal(g.from.clone()));
      const a = this.clay.geo.getAttribute('position') as THREE.BufferAttribute;
      g.idx.forEach((i, n) => {
        const w = g.w[n];
        const m = g.side[n];
        a.setXYZ(i, g.start[i * 3] + d.x * (w - m), g.start[i * 3 + 1] + d.y * Math.max(w, m), g.start[i * 3 + 2] + d.z * Math.max(w, m));
      });
      a.needsUpdate = true;
      this.clay.geo.computeVertexNormals();
    } else if (h) this.dab(h);
  }

  private dab(h: THREE.Intersection) {
    const c = this.clay!;
    const { kind, strength, mirror } = this.brush;
    const p = c.geo.getAttribute('position') as THREE.BufferAttribute;
    const nrm = c.geo.getAttribute('normal') as THREE.BufferAttribute;
    const at = c.mesh.worldToLocal(h.point.clone());
    const R = this.localRadius();
    let col = c.geo.getAttribute('color') as THREE.BufferAttribute | undefined;
    if (kind === 'paint' && !col) {
      const base = new THREE.Color(c.o.color);
      const a = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) a.set([base.r, base.g, base.b], i * 3);
      col = new THREE.Float32BufferAttribute(a, 3);
      c.geo.setAttribute('color', col);
      const old = c.mesh.material as THREE.Material;
      c.mesh.material = makeMat('#ffffff', c.o.mat, c.o.opacity, { vertexColors: true });
      old.dispose();
    }
    const paint = new THREE.Color(this.brush.color);
    const src = Float32Array.from(p.array);
    for (let i = 0; i < p.count; i++) {
      const y = src[i * 3 + 1] - at.y;
      const z = src[i * 3 + 2] - at.z;
      let d = Math.hypot(src[i * 3] - at.x, y, z);
      if (mirror) d = Math.min(d, Math.hypot(src[i * 3] + at.x, y, z));
      if (d >= R) continue;
      const w = (1 - (d / R) ** 2) ** 2;
      if (kind === 'paint') {
        const k = Math.min(1, w * (0.4 + strength) * 1.6);
        col!.setXYZ(i, col!.getX(i) + (paint.r - col!.getX(i)) * k, col!.getY(i) + (paint.g - col!.getY(i)) * k, col!.getZ(i) + (paint.b - col!.getZ(i)) * k);
      } else if (kind === 'smooth') {
        const near = c.near[i];
        let x = 0;
        let yy = 0;
        let zz = 0;
        for (const j of near) {
          x += src[j * 3];
          yy += src[j * 3 + 1];
          zz += src[j * 3 + 2];
        }
        const k = w * strength;
        p.setXYZ(i, src[i * 3] + (x / near.length - src[i * 3]) * k, src[i * 3 + 1] + (yy / near.length - src[i * 3 + 1]) * k, src[i * 3 + 2] + (zz / near.length - src[i * 3 + 2]) * k);
      } else {
        const k = w * strength * R * 0.14 * (kind === 'push' ? -1 : 1);
        p.setXYZ(i, src[i * 3] + nrm.getX(i) * k, src[i * 3 + 1] + nrm.getY(i) * k, src[i * 3 + 2] + nrm.getZ(i) * k);
      }
    }
    if (kind === 'paint') col!.needsUpdate = true;
    else {
      p.needsUpdate = true;
      c.geo.computeVertexNormals();
    }
    this.invalidate();
  }

  private clayUp() {
    if (!this.working) return;
    this.working = false;
    this.grab = null;
    const c = this.clay;
    if (!c) return;
    c.geo.computeBoundingSphere();
    c.geo.computeBoundingBox();
    c.o.clay = packClay(c.geo);
    // Modellen är redan uppdaterad – undvik att bygga om den.
    const n = this.nodes.get(c.o.id);
    if (n) n.sig = lookSig(c.o, this.store.doc.env.toon);
    this.store.changed();
  }
}

// ----- Små bilder till biblioteket -----

let thumb: { r: THREE.WebGLRenderer; s: THREE.Scene; c: THREE.PerspectiveCamera } | null = null;
export function thumbnail(o: Obj, size = 132): string {
  if (!thumb) {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.toneMapping = THREE.NeutralToneMapping;
    const s = new THREE.Scene();
    const d = new THREE.DirectionalLight('#fff6e8', 2.9);
    d.position.set(2, 4, 5);
    s.add(new THREE.HemisphereLight('#ffffff', '#a8b0ba', 1.7), d);
    s.environment = reflections(r);
    s.environmentIntensity = 0.22;
    thumb = { r, s, c: new THREE.PerspectiveCamera(28, 1, 0.01, 100) };
  }
  const { r, s, c } = thumb;
  r.setSize(size, size, false);
  // Eld och gnistor syns bara mot mörk botten.
  r.setClearColor('#263142', o.kind === 'fx' ? 1 : 0);
  const g = new THREE.Group();
  let b: THREE.Box3;
  let fx: Effect | null = null;
  if (o.kind === 'fx') {
    fx = new Effect(o.type, o.color, o.color2 ?? '#ffffff', o.fx!);
    g.add(fx.root);
    const boxes: Record<string, number[]> = { jet: [-0.7, -1.4, 0.7, 0], fireworks: [-3.4, 1.6, 3.4, 8.2], fountain: [-0.9, 0, 0.9, 1.5], explosion: [-2, -0.6, 2, 2.6], smoke: [-0.9, 0, 1.2, 2.6], confetti: [-1.6, 0, 1.6, 3], fireflies: [-2, 0, 2, 2.1], portal: [-1, 0, 1, 2.1] };
    const q = boxes[o.type] ?? [-0.8, 0, 0.8, 1.6];
    b = new THREE.Box3(new THREE.Vector3(q[0], q[1], -0.1), new THREE.Vector3(q[2], q[3], 0.1));
    fx.update(o.type === 'explosion' ? 0.38 : o.type === 'fireworks' ? 7.6 : 5.3, 1e9, (size * 2) / (2 * Math.tan((14 * Math.PI) / 180)) / 2);
  } else {
    const m = buildModel(o);
    if (m.rig) applyPose(m.rig, figurePose(o, 0.6, o.pose));
    g.add(m.group);
    g.updateMatrixWorld(true);
    b = new THREE.Box3().setFromObject(g);
  }
  s.add(g);
  const ce = b.getCenter(new THREE.Vector3());
  const rad = Math.max(0.05, b.getSize(new THREE.Vector3()).length() / 2);
  const flat = o.kind === 'fx';
  c.position.copy(ce).add(new THREE.Vector3(flat ? 0 : 0.5, flat ? 0 : 0.35, 1).normalize().multiplyScalar(rad * (flat ? 3.3 : 3.9)));
  c.lookAt(ce);
  r.render(s, c);
  const url = r.domElement.toDataURL('image/png');
  s.remove(g);
  fx?.dispose();
  disposeTree(g);
  return url;
}
