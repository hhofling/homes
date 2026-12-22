/** Spara som film (WebM/MP4) eller 3D-modell (GLB). */
import * as THREE from 'three';
import { h, $, toast, sv } from './dom';
import { download, safeFilename } from '../common';
import type { Store } from './store';
import type { View } from './view';

const SIZES: [string, string, number, number][] = [
  ['hd', 'Liggande, 1280 × 720', 1280, 720],
  ['fhd', 'Liggande, 1920 × 1080 (kräver snabbare dator)', 1920, 1080],
  ['tall', 'Stående för mobilen, 720 × 1280', 720, 1280],
  ['sq', 'Fyrkantig, 1080 × 1080', 1080, 1080],
];

function videoType(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  return ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
}

/** Spelar upp filmen en gång och spelar in bilden. */
export async function recordFilm(store: Store, view: View, size: [number, number], onProgress: (k: number) => boolean): Promise<Blob | null> {
  const type = videoType();
  if (!type) throw new Error('Din webbläsare kan inte spara film. Prova Chrome eller Edge.');
  const before = { time: store.time, clean: view.clean, film: view.filmCam, cam: view.camera.position.clone(), target: view.orbit.target.clone() };
  view.fixedSize = size;
  view.clean = true;
  if (store.doc.camera.length) view.filmCam = true;
  view.orbit.enabled = false;
  view.resize();
  store.time = 0;
  view.apply();
  view.render(true);
  const stream = view.canvas.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: size[0] * size[1] > 1e6 ? 16e6 : 9e6 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise<void>((ok, no) => {
    rec.onstop = () => ok();
    rec.onerror = () => no(new Error('Inspelningen avbröts av webbläsaren.'));
  });
  let cancelled = false;
  try {
    rec.start(500);
    const t0 = performance.now();
    await new Promise<void>((ok) => {
      const step = () => {
        const t = (performance.now() - t0) / 1000;
        if (!onProgress(Math.min(1, t / store.doc.duration))) {
          cancelled = true;
          ok();
          return;
        }
        store.time = Math.min(store.doc.duration, t);
        view.apply();
        view.render(true);
        if (t >= store.doc.duration + 0.15) ok();
        else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    if (rec.state !== 'inactive') rec.stop();
    await stopped;
  } finally {
    stream.getTracks().forEach((t) => t.stop());
    view.fixedSize = null;
    view.clean = before.clean;
    view.filmCam = before.film;
    view.orbit.enabled = true;
    store.time = before.time;
    view.camera.position.copy(before.cam);
    view.orbit.target.copy(before.target);
    view.camera.lookAt(before.target);
    view.resize();
    view.apply();
  }
  return cancelled ? null : new Blob(chunks, { type: type.split(';')[0] });
}

async function exportModel(store: Store, view: View) {
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  const root = new THREE.Scene();
  const ids = store.sel.length ? store.sel : store.doc.objects.filter((o) => !o.parent).map((o) => o.id);
  const moved: [THREE.Object3D, THREE.Object3D][] = [];
  const off: [THREE.Object3D, boolean][] = [];
  for (const id of ids) {
    const n = view.nodes.get(id);
    if (!n || !n.outer.parent) continue;
    n.outer.traverse((x) => {
      if ((x as THREE.Points).isPoints || (x as THREE.Light).isLight || x === n.helper) {
        off.push([x, x.visible]);
        x.visible = false;
      }
    });
    moved.push([n.outer, n.outer.parent]);
    root.add(n.outer);
  }
  try {
    const buf = (await new GLTFExporter().parseAsync(root, { binary: true, onlyVisible: true })) as ArrayBuffer;
    return new Blob([buf], { type: 'model/gltf-binary' });
  } finally {
    for (const [x, p] of moved) p.add(x);
    for (const [x, v] of off) x.visible = v;
    view.invalidate();
  }
}

export function openExport(store: Store, view: View, pause: () => void) {
  const dlg = $<HTMLDialogElement>('#export-dialog');
  const sel = h('select', { 'aria-label': 'Format' }, ...SIZES.map(([v, n]) => h('option', { value: v }, n)));
  const name = safeFilename(store.doc.name, 'film');
  const go = async () => {
    dlg.close();
    pause();
    const s = SIZES.find((x) => x[0] === sel.value)!;
    const busy = $('#busy');
    let cancel = false;
    const bar = h('i', {});
    const txt = h('b', {}, 'Spelar in filmen …');
    busy.replaceChildren(txt, h('span', { class: 'prog' }, bar), h('span', { class: 'small' }, 'Låt fliken vara framme tills det är klart.'), h('button', { onclick: () => (cancel = true) }, 'Avbryt'));
    busy.hidden = false;
    try {
      const blob = await recordFilm(store, view, [s[2], s[3]], (k) => {
        bar.style.width = `${k * 100}%`;
        txt.textContent = `Spelar in filmen … ${sv(k * store.doc.duration, 0)} av ${store.doc.duration} s`;
        return !cancel;
      });
      if (!blob) return;
      const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
      // En ny knapptryckning behövs för att webbläsaren säkert ska släppa igenom nedladdningen.
      const url = URL.createObjectURL(blob);
      dlg.replaceChildren(h('h2', { class: 'dlg-title' }, 'Filmen är klar'), h('video', { src: url, controls: true, loop: true, autoplay: true, muted: true, class: 'result' }),
        h('div', { class: 'btn-row end' }, h('button', { onclick: () => dlg.close() }, 'Stäng'), h('button', { class: 'primary', onclick: () => download(blob, `${name}.${ext}`).catch((e) => toast(e.message)) }, `Ladda ner (${sv(blob.size / 1e6)} MB)`)));
      dlg.addEventListener('close', () => URL.revokeObjectURL(url), { once: true });
      dlg.showModal();
    } catch (e: any) {
      toast(e?.message ?? 'Det gick inte att spara filmen.');
    } finally {
      busy.hidden = true;
    }
  };
  dlg.replaceChildren(
    h('h2', { class: 'dlg-title' }, 'Spara som film'),
    h('p', { class: 'muted small' }, `Filmen spelas upp en gång medan den sparas, så det tar ${store.doc.duration} sekunder.${store.doc.camera.length ? '' : ' Du har inga sparade kameravyer, så filmen får samma vy som du ser nu.'}`),
    h('label', { class: 'field' }, h('span', {}, 'Format'), sel),
    h('div', { class: 'btn-row end' }, h('button', { onclick: () => dlg.close() }, 'Avbryt'), h('button', { class: 'primary', onclick: go }, 'Spela in')),
    h('hr', {}),
    h('h3', {}, '3D-modell'),
    h('p', { class: 'muted small' }, store.sel.length ? 'Sparar det markerade som en 3D-fil (.glb) som går att öppna i andra program, till exempel Blender.' : 'Sparar alla objekt som en 3D-fil (.glb) som går att öppna i andra program, till exempel Blender. Markera något först om du bara vill spara det.'),
    h('div', { class: 'btn-row end' }, h('button', { onclick: async () => {
      try {
        await download(await exportModel(store, view), `${name}.glb`);
        dlg.close();
      } catch (e: any) {
        toast(e?.message ?? 'Det gick inte att spara modellen.');
      }
    } }, 'Spara 3D-modell')),
  );
  dlg.showModal();
}
