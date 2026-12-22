import '../style.css';
import './style.css';
import * as THREE from 'three';
import { uid } from '../geometry';
import { download, linkTool, safeFilename, takeParam } from '../common';
import { h, $, sv, toast } from './dom';
import { Store, emptyDoc, newObj, normalizeDoc } from './store';
import { View, type Tool } from './view';
import { setupLibrary, drawSettings, TOOL_HELP } from './library';
import { setupPanel } from './panel';
import { setupTimeline, type Player } from './timeline';
import { openDrawpad } from './drawpad';
import { openExport } from './export';
import { EXAMPLES } from './examples';
import { pathLength, xform } from './anim';
import { FIGURES } from './figure';
import { PROPS } from './props';
import { soften } from './shapes';
import { rnd } from './fx';
import type { Key, Obj, V3 } from './types';

const store = new Store();
store.load(EXAMPLES[0][2]);
let view: View;
try {
  view = new View($<HTMLCanvasElement>('#canvas'), store);
} catch (e) {
  $('#view').replaceChildren(h('p', { class: 'nogl' }, 'Det gick inte att starta 3D i den här webbläsaren. Prova Chrome, Edge, Firefox eller Safari, och kontrollera att grafikacceleration är påslagen.'));
  throw e;
}

// ----- Uppspelning -----

const player: Player = {
  playing: false,
  loop: true,
  toggle() {
    this.playing = !this.playing;
    if (this.playing) {
      if (store.time >= store.doc.duration - 0.02) store.time = 0;
      if (store.doc.camera.length) view.filmCam = true;
      last = performance.now();
    }
    timeline.update();
    view.invalidate();
  },
  seek(t) {
    store.time = t;
    view.apply();
    timeline.update();
    if (!this.playing) panel.render();
  },
};
let last = 0;
function frame(now: number) {
  if (player.playing && !view.fixedSize) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    let t = store.time + dt;
    if (t >= store.doc.duration) {
      if (player.loop) t %= store.doc.duration;
      else {
        t = store.doc.duration;
        player.playing = false;
      }
    }
    store.time = t;
    view.apply();
    timeline.update();
    if (!player.playing) panel.render();
  }
  if (!view.fixedSize) view.render();
  requestAnimationFrame(frame);
}

// ----- Verktyg -----

function setTool(t: Tool) {
  if (view.tool === 'clay' && t !== 'clay') view.stopClay();
  view.tool = t;
  if (t !== 'select') view.joint = null;
  if (t !== 'select' && view.filmCam) view.filmCam = false;
  const note = $('#tool-note');
  note.hidden = t === 'select';
  note.replaceChildren(TOOL_HELP[t] ?? '', h('button', { onclick: () => setTool('select') }, 'Klar'));
  $('#canvas').dataset.tool = t === 'select' ? '' : 'draw';
  $('#modes').hidden = t !== 'select';
  view.attachGizmo();
  view.invalidate();
  library.render();
  panel.render(true);
  timeline.update();
}

function place(o: Obj, at?: { clientX: number; clientY: number }) {
  const spot = view.freeSpot();
  const g = at && view.groundPoint(at);
  const y = o.p[1];
  o.p = g ? [g.x, g.y + y, g.z] : [spot[0], spot[1] + y, spot[2]];
  if (o.kind === 'fx' && store.time > 0.05) o.t0 = Math.round(store.time * 10) / 10;
  if (view.tool !== 'select') setTool('select');
  view.joint = null;
  store.add(o);
}

const round = (v: number) => Math.round(v * 1000) / 1000;
view.onStroke = (tool, pts) => {
  if (tool === 'scatter') {
    const type = drawSettings.scatter;
    const base = store.doc.objects.length * 57;
    const c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, 0, a[2] + p[2] / pts.length] as V3, [0, 0, 0] as V3);
    const small = ['flower', 'grass', 'mushroom'].includes(type);
    const items: NonNullable<Obj['scatter']> = [];
    let at: V3 | null = null;
    const gap = small ? 0.3 : 1.15;
    pts.forEach((p, i) => {
      if (at && Math.hypot(p[0] - at[0], p[2] - at[2]) < gap) return;
      at = p;
      for (let k = 0; k < (small ? 3 : 1); k++) {
        const n = base + i * 3 + k;
        items.push({ x: round(p[0] - c[0] + (rnd(n, 1) - 0.5) * (small ? 1 : 1.2)), y: round(p[1]), z: round(p[2] - c[2] + (rnd(n, 2) - 0.5) * (small ? 1 : 1.2)), r: round(rnd(n, 3) * 6.28), s: round(0.7 + rnd(n, 4) * 0.7) });
      }
    });
    store.add(newObj('scatter', type, `Utströdda: ${PROPS[type].name.toLowerCase()}`, { p: c, scatter: items.slice(0, 400) }));
    store.select([]);
    return;
  }
  const flat = pts.map((p): [number, number] => [p[0], p[2]]);
  if (tool === 'path') {
    const o = store.selected;
    if (!o || flat.length < 2) return;
    const parent = view.nodes.get(o.id)?.outer.parent;
    const local = pts.map((p) => {
      const v = new THREE.Vector3(...p);
      parent?.worldToLocal(v);
      return [round(v.x), round(v.z)] as [number, number];
    });
    const now = xform(o, store.time).p;
    if (Math.hypot(now[0] - local[0][0], now[2] - local[0][1]) > 0.25) local.unshift([now[0], now[2]]);
    const p = soften(local, false, 2).map(([x, z]) => [round(x), round(z)] as [number, number]);
    const size = o.kind === 'figure' ? (FIGURES[o.type].scale ?? 1) * o.s[1] : 1;
    const speed = o.kind === 'figure' ? 1.35 * Math.sqrt(size) : 2;
    const t0 = store.time > store.doc.duration - 1 ? 0 : Math.round(store.time * 10) / 10;
    store.edit(() => (o.path = { pts: p, t0, t1: Math.min(store.doc.duration, Math.max(t0 + 0.5, t0 + pathLength(p) / speed)), face: true }));
    setTool('select');
    if (!player.playing) player.toggle();
    toast('Klart! Dra i den gröna stapeln på tidslinjen, eller ändra tiderna till höger, för att ändra farten.');
    return;
  }
  const min = tool === 'lake' || tool === 'hill' ? 4 : 2;
  if (pts.length < min) {
    toast('Dra lite längre, så blir det en form.');
    return;
  }
  const c: V3 = [0, 0, 0];
  for (const p of pts) for (let i = 0; i < 3; i++) c[i] += p[i] / pts.length;
  c[1] = tool === 'pen' ? Math.min(...pts.map((p) => p[1])) : 0;
  if (tool === 'pen') {
    store.add(newObj('drawn', 'pen', 'Streck', { p: c, color: drawSettings.color, draw: { mode: 'pen', pts: pts.map((p) => p.map((v, i) => round(v - c[i]))), d: drawSettings.thick } }));
    // Markera inte, så att man kan fortsätta rita.
    store.select([]);
    return;
  }
  const closed = tool === 'lake' || tool === 'hill';
  let p2 = soften(flat.map(([x, z]) => [x - c[0], z - c[2]]), closed, 2).map((q) => q.map(round));
  if (closed) {
    let a = 0;
    p2.forEach((q, i) => (a += q[0] * p2[(i + 1) % p2.length][1] - p2[(i + 1) % p2.length][0] * q[1]));
    if (Math.abs(a) < 0.3) {
      toast('Rita runt ett område, så blir det en form.');
      return;
    }
    if (a > 0) p2 = p2.reverse();
  }
  const def = { lake: ['Sjö', '#3a93c4'], hill: ['Kulle', store.doc.env.ground ?? ''], road: ['Väg', '#8d7b62'], wall: ['Mur', '#a9a49a'] }[tool as 'lake'];
  const ground = view.env.ground.geometry.getAttribute('color');
  const color = tool === 'hill' && ground ? `#${new THREE.Color(ground.getX(0), ground.getY(0), ground.getZ(0)).getHexString()}` : def[1] || '#7fae5a';
  store.add(newObj('drawn', tool, def[0], { p: c, color, draw: { mode: tool as 'lake', pts: p2, d: drawSettings.height, w: tool === 'wall' ? 0.25 : drawSettings.width } }));
  store.select([]);
};
view.onJoint = (j) => {
  view.joint = j;
  store.select(store.sel);
};
view.onFree = () => timeline.update();

// ----- Grupper -----

function group() {
  const list = store.sel.map((id) => store.get(id)!).filter((o) => o && !o.parent);
  if (list.length < 2) {
    toast('Håll ned Skift och klicka på minst två saker som inte sitter fast i något.');
    return;
  }
  const c: V3 = [0, 0, 0];
  const at = list.map((o) => xform(o, store.time).p);
  for (const p of at) for (let i = 0; i < 3; i++) c[i] += p[i] / at.length;
  c[1] = Math.max(0, Math.min(...at.map((p) => p[1])));
  store.edit(() => {
    const g = newObj('group', 'group', 'Grupp', { p: c.map(round) as V3 });
    for (const o of list) {
      const mv = (p: V3): V3 => [p[0] - g.p[0], p[1] - g.p[1], p[2] - g.p[2]];
      o.p = mv(o.p);
      for (const k of o.keys) k.p = mv(k.p);
      if (o.path) o.path.pts = o.path.pts.map(([x, z]) => [x - g.p[0], z - g.p[2]]);
      o.parent = g.id;
    }
    store.doc.objects.push(g);
    store.sel = [g.id];
  });
}
function ungroup() {
  const g = store.selected;
  if (g?.kind !== 'group') return;
  const x = xform(g, store.time);
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...x.p), new THREE.Quaternion().setFromEuler(new THREE.Euler(x.r[0], x.r[1], x.r[2], 'YXZ')), new THREE.Vector3(...x.s));
  store.edit(() => {
    const kids = store.children(g.id);
    for (const o of kids) {
      const conv = (k: { p: V3; r: V3; s: V3 }) => {
        const w = m.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(...k.p), new THREE.Quaternion().setFromEuler(new THREE.Euler(k.r[0], k.r[1], k.r[2], 'YXZ')), new THREE.Vector3(...k.s)));
        const p = new THREE.Vector3();
        const q = new THREE.Quaternion();
        const s = new THREE.Vector3();
        w.decompose(p, q, s);
        const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
        Object.assign(k, { p: p.toArray(), r: [e.x, e.y, e.z], s: s.toArray() });
      };
      conv(o);
      o.keys.forEach((k: Key) => conv(k));
      if (o.path) o.path.pts = o.path.pts.map(([a, b]) => { const v = new THREE.Vector3(a, 0, b).applyMatrix4(m); return [v.x, v.z]; });
      if (g.parent) o.parent = g.parent;
      else delete o.parent;
    }
    store.doc.objects = store.doc.objects.filter((o) => o !== g);
    store.sel = kids.map((o) => o.id);
  });
}

// ----- Paneler -----

const library = setupLibrary(store, view, { setTool, place, drawpad: () => openDrawpad((o) => place(o)) });
const panel = setupPanel(store, view, { setTool, group, ungroup, play: () => { if (!player.playing) player.toggle(); } });
const timeline = setupTimeline(store, view, player, { addCam: () => panel.addCam(), cinema: () => cinema(true) });

const docSelect = $<HTMLSelectElement>('#doc-select');
const docName = $<HTMLInputElement>('#doc-name');
let warned = false;
let shownDoc = '';
store.on(() => {
  store.time = Math.min(store.time, store.doc.duration);
  if (view.joint && store.selected?.kind !== 'figure') view.joint = null;
  if (view.tool === 'path' && !store.selected) setTool('select');
  if (view.tool === 'clay' && !store.selected?.clay) setTool('select');
  view.sync();
  if (shownDoc !== `${store.doc.id}|${store.doc.env.preset}`) {
    shownDoc = `${store.doc.id}|${store.doc.env.preset}`;
    library.render();
  }
  panel.render();
  timeline.render();
  docSelect.replaceChildren(...store.docs.map((d) => h('option', { value: d.id, selected: d === store.doc }, d.name)));
  if (document.activeElement !== docName) docName.value = store.doc.name;
  $<HTMLButtonElement>('#btn-undo').disabled = !store.canUndo;
  $<HTMLButtonElement>('#btn-redo').disabled = !store.canRedo;
  document.querySelectorAll<HTMLElement>('#modes button').forEach((b) => b.classList.toggle('on', b.dataset.mode === view.mode));
  if (!store.storageOk && !warned) {
    warned = true;
    toast('Filmen kan inte sparas automatiskt i den här webbläsaren. Använd "Spara fil" för att inte tappa den.', 9000);
  }
});

function openDoc(make: () => ReturnType<typeof emptyDoc>) {
  if (view.tool !== 'select') setTool('select');
  view.joint = null;
  player.playing = false;
  const d = make();
  store.open(d);
  view.filmCam = !!d.camera.length;
  if (!view.filmCam) {
    view.camera.position.set(4.5, 3.4, 8.5);
    view.orbit.target.set(0, 0.9, 0);
    view.orbit.update();
  }
  view.apply();
  timeline.update();
}

function confirmBox(title: string, text: string, yes: string, fn: () => void) {
  const d = $<HTMLDialogElement>('#confirm-dialog');
  d.replaceChildren(h('h2', { class: 'dlg-title' }, title), h('p', {}, text), h('div', { class: 'btn-row end' }, h('button', { onclick: () => d.close() }, 'Avbryt'), h('button', { class: 'danger', onclick: () => { d.close(); fn(); } }, yes)));
  d.showModal();
}

docSelect.onchange = () => {
  const d = store.docs.find((x) => x.id === docSelect.value);
  if (d) openDoc(() => d);
};
docName.onchange = () => store.edit(() => (store.doc.name = docName.value.trim() || 'Min film'));
$('#btn-undo').onclick = () => store.undo();
$('#btn-redo').onclick = () => store.redo();
$('#btn-new').onclick = () => {
  openDoc(() => emptyDoc(`Min film ${store.docs.length + 1}`));
  toast('Ny film. Börja med att lägga in något från panelen till vänster.');
};
$('#btn-delete').onclick = () => confirmBox('Ta bort filmen?', `"${store.doc.name}" tas bort från den här webbläsaren. Det går inte att ångra.`, 'Ta bort', () => {
  const rest = store.docs.filter((d) => d !== store.doc);
  store.removeDoc();
  if (rest.length) openDoc(() => store.doc);
});
const ex = $<HTMLSelectElement>('#example-select');
ex.append(...EXAMPLES.map(([v, n]) => h('option', { value: v }, n)));
ex.onchange = () => {
  const e = EXAMPLES.find((x) => x[0] === ex.value);
  ex.value = '';
  if (!e) return;
  openDoc(e[2]);
  player.toggle();
};
const file = $<HTMLInputElement>('#file-input');
$('#btn-open').onclick = () => file.click();
file.onchange = async () => {
  const f = file.files?.[0];
  file.value = '';
  if (!f) return;
  try {
    const d = normalizeDoc(JSON.parse(await f.text()));
    openDoc(() => ({ ...d, id: uid('film') }));
  } catch (e: any) {
    toast(e instanceof SyntaxError ? 'Filen gick inte att läsa.' : e.message);
  }
};
const fail = (e: any) => toast(e?.message ?? 'Det gick inte att spara.');
$('#btn-save').onclick = () => download(new Blob([JSON.stringify(store.doc)], { type: 'application/json' }), `${safeFilename(store.doc.name, 'film')}.3d.json`).catch(fail);
$('#btn-image').onclick = async () => {
  const b = await view.snapshot();
  if (b) download(b, `${safeFilename(store.doc.name, 'film')}-${sv(store.time)}s.png`).catch(fail);
};
$('#btn-export').onclick = () => openExport(store, view, () => (player.playing = false));
$('#zoom-fit').onclick = () => {
  view.filmCam = false;
  view.focus(store.sel.length ? store.sel : store.doc.objects.filter((o) => !['fx', 'light', 'scatter'].includes(o.kind)).map((o) => o.id));
  timeline.update();
};
document.querySelectorAll<HTMLElement>('#modes button').forEach((b) => (b.onclick = () => setMode(b.dataset.mode as View['mode'])));
function setMode(m: View['mode']) {
  view.mode = m;
  view.joint = null;
  store.select(store.sel);
}

// ----- Visa stort -----

function cinema(on: boolean) {
  document.body.classList.toggle('cinema', on);
  view.clean = on;
  if (on) {
    document.documentElement.requestFullscreen?.().catch(() => {});
    store.time = 0;
    if (!player.playing) player.toggle();
  } else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  view.resize();
}
$('#cinema-close').onclick = () => cinema(false);
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && document.body.classList.contains('cinema')) cinema(false);
});

// ----- Tangenter -----

window.addEventListener('keydown', (e) => {
  const el = e.target as HTMLElement;
  if (document.querySelector('dialog[open]')) return;
  if (e.key === 'Escape') {
    if (document.body.classList.contains('cinema')) cinema(false);
    else if (view.tool !== 'select') setTool('select');
    else if (view.joint) {
      view.joint = null;
      store.select(store.sel);
    } else store.select([]);
    return;
  }
  const typing = el.matches('textarea, select, input:not([type=range]):not([type=checkbox]):not([type=color])');
  if (typing || view.fixedSize) return;
  const k = e.key.toLowerCase();
  const cmd = e.ctrlKey || e.metaKey;
  const act = (f: () => void) => {
    e.preventDefault();
    f();
  };
  if (cmd && k === 'z') act(() => (e.shiftKey ? store.redo() : store.undo()));
  else if (cmd && k === 'y') act(() => store.redo());
  else if (cmd && k === 'd') act(() => store.duplicate());
  else if (cmd && k === 'g') act(() => (e.shiftKey ? ungroup() : group()));
  else if (cmd) return;
  else if (e.key === ' ') act(() => { (document.activeElement as HTMLElement)?.blur?.(); player.toggle(); });
  else if (k === 'delete' || k === 'backspace') act(() => store.remove());
  else if (k === '1') setMode('translate');
  else if (k === '2') setMode('rotate');
  else if (k === '3') setMode('scale');
  else if (k === 'f') $('#zoom-fit').click();
  else if (k === 'arrowleft' && !el.matches('input')) act(() => player.seek(Math.max(0, Math.round((store.time - 0.1) * 10) / 10)));
  else if (k === 'arrowright' && !el.matches('input')) act(() => player.seek(Math.min(store.doc.duration, Math.round((store.time + 0.1) * 10) / 10)));
});
window.addEventListener('beforeunload', () => store.save());

linkTool($<HTMLAnchorElement>('#link-hem'), 'hemprojekt');
linkTool($<HTMLAnchorElement>('#link-planritaren'), 'planritaren');
linkTool($<HTMLAnchorElement>('#link-tomt'), 'tomtplaneraren');

const want = EXAMPLES.find((x) => x[0] === takeParam('exempel'));
if (want) store.open(want[2]());
view.filmCam = !!store.doc.camera.length;
store.changed();
requestAnimationFrame(frame);
if (import.meta.env.DEV || location.hash === '#test') Object.assign(window, { studio: { store, view, player, setTool, openDoc, EXAMPLES } });
