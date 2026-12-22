/** Tidslinjen: spela upp, dra i tiden, flytta nyckelbilder, rörelser och effekter. */
import { h, $, sv } from './dom';
import type { Store } from './store';
import type { View } from './view';
import type { Obj } from './types';
import { motionName } from './figure';

export interface Player {
  playing: boolean;
  loop: boolean;
  toggle(): void;
  seek(t: number): void;
}

export function setupTimeline(store: Store, view: View, player: Player, api: { addCam: () => void; cinema: () => void }) {
  const root = $('#timeline');
  const playB = h('button', { class: 'play', onclick: () => player.toggle() });
  const timeOut = h('span', { class: 'time' });
  const rec = h('button', { class: 'rec', title: 'När den är på sparas allt du flyttar, vrider och ändrar storlek på vid den tid som visas', onclick: () => { store.record = !store.record; store.select(store.sel); } }, h('i', {}), 'Spela in');
  const film = h('button', { title: 'Se scenen genom filmkameran', onclick: () => { view.filmCam = !view.filmCam; view.invalidate(); update(); } }, 'Filmkamera');
  const loopB = h('button', { title: 'Börja om när filmen är slut', onclick: () => { player.loop = !player.loop; update(); } }, 'Repris');
  const delKey = h('button', { class: 'danger', onclick: () => removeKey() }, 'Ta bort punkten');
  const hint = h('span', { class: 'muted small tl-hint' });
  const ruler = h('div', { class: 'ruler' });
  const rows = h('div', { class: 'rows' });
  const head = h('div', { class: 'playhead' });
  const area = h('div', { class: 'tl-area' }, h('div', { class: 'tl-row tl-top' }, h('span', { class: 'tl-name' }), ruler), rows, head);
  root.replaceChildren(
    h('div', { class: 'tl-bar' }, h('button', { title: 'Till början', onclick: () => player.seek(0) }, '⏮'), playB, timeOut, rec, delKey, h('span', { class: 'sep' }), h('button', { onclick: () => api.addCam(), title: 'Kameran står så här vid den tid som visas' }, 'Spara kameravy'), film, loopB, h('button', { onclick: () => api.cinema(), title: 'Visa filmen utan paneler' }, 'Visa stort'), hint),
    area,
  );

  const LABEL = 132;
  const D = () => store.doc.duration;
  const pct = (t: number) => `${(Math.min(t, D()) / D()) * 100}%`;
  const timeAt = (x: number) => {
    const r = ruler.getBoundingClientRect();
    return Math.min(D(), Math.max(0, ((x - r.left) / r.width) * D()));
  };
  const snap = (t: number) => Math.round(t * 10) / 10;

  let picked: { id: string; i: number } | null = null;
  /** Drar något på tidslinjen. on får tiden under pekaren. */
  const dragger = (e: PointerEvent, on: (t: number, first: boolean) => void, done?: (moved: boolean) => void) => {
    e.preventDefault();
    e.stopPropagation();
    const x0 = e.clientX;
    let moved = false;
    const mv = (ev: PointerEvent) => {
      if (!moved && Math.abs(ev.clientX - x0) < 3) return;
      on(timeAt(ev.clientX), !moved);
      moved = true;
    };
    const up = () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      done?.(moved);
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  const scrub = (e: PointerEvent) => {
    player.seek(timeAt(e.clientX));
    dragger(e, (t) => player.seek(t));
  };
  ruler.addEventListener('pointerdown', scrub);
  head.addEventListener('pointerdown', scrub);

  const keyDot = (t: number, title: string, cls: string, on: () => void, set: (t: number) => void, sort: () => void, active: boolean) =>
    h('button', {
      class: `key ${cls}${active ? ' on' : ''}`, style: `left:${pct(t)}`, title: `${title} vid ${sv(t)} s – dra för att flytta`, 'aria-label': `${title} vid ${sv(t)} sekunder`,
      onpointerdown: (e: PointerEvent) => {
        const el = e.currentTarget as HTMLElement;
        on();
        dragger(e, (nt, first) => {
          if (first) store.mark();
          const v = snap(nt);
          set(v);
          el.style.left = pct(v);
          player.seek(v);
          view.apply();
        }, (moved) => {
          if (moved) {
            sort();
            store.changed();
          }
        });
      },
    });

  const lane = (o: Obj) => {
    const L = h('div', { class: 'lane', onpointerdown: (e: PointerEvent) => { if (e.target === L) { if (!store.sel.includes(o.id)) store.select([o.id]); scrub(e); } } });
    const grab = (e: PointerEvent, fn: (t: number, d: number) => void) => {
      const t0 = timeAt(e.clientX);
      dragger(e, (t, first) => {
        if (first) store.mark();
        fn(snap(t), t - t0);
        store.changed();
      });
    };
    if (o.kind === 'fx' || o.t0 || o.t1 !== undefined) {
      const a = o.t0 ?? 0;
      const b = Math.min(D(), o.t1 ?? D());
      const cur = () => store.get(o.id)!;
      const bar = h('div', { class: `bar ${o.kind === 'fx' ? 'fx' : 'show'}`, style: `left:${pct(a)};width:calc(${pct(b)} - ${pct(a)})`, title: 'Syns under den här tiden – dra i kanterna', onpointerdown: (e: PointerEvent) => {
        store.select([o.id]);
        grab(e, (_, d) => {
          const len = b - a;
          const s = snap(Math.max(0, Math.min(D() - 0.2, a + d)));
          cur().t0 = s;
          if (o.t1 !== undefined || s + len < D()) cur().t1 = s + len;
        });
      } }, h('i', { class: 'edge l', onpointerdown: (e: PointerEvent) => grab(e, (t) => (cur().t0 = Math.min(t, (cur().t1 ?? D()) - 0.1))) }), h('span', {}, o.kind === 'fx' ? o.name : 'syns'), h('i', { class: 'edge r', onpointerdown: (e: PointerEvent) => grab(e, (t) => { if (t >= D() - 0.05) delete cur().t1; else cur().t1 = Math.max(t, (cur().t0 ?? 0) + 0.1); }) }));
      L.append(bar);
    }
    if (o.acts && (o.acts.length > 1 || o.acts[0]?.m !== 'auto')) o.acts.forEach((a, i) => {
      if (a.t >= D()) return;
      const end = Math.min(D(), o.acts![i + 1]?.t ?? D());
      L.append(h('div', { class: 'bar act-bar', style: `left:${pct(a.t)};width:calc(${pct(end)} - ${pct(a.t)})`, title: `${motionName(o.type, a.m)} – dra för att flytta starten`, onpointerdown: (e: PointerEvent) => {
        if (!store.sel.includes(o.id)) store.select([o.id]);
        if (i === 0) {
          scrub(e);
          return;
        }
        grab(e, (_, d) => {
          const acts = store.get(o.id)!.acts!;
          acts[i].t = snap(Math.min((acts[i + 1]?.t ?? D()) - 0.1, Math.max(acts[i - 1].t + 0.1, a.t + d)));
        });
      } }, h('span', {}, motionName(o.type, a.m))));
    });
    if (o.path) L.append(h('div', { class: 'bar path-bar', style: `left:${pct(o.path.t0)};width:calc(${pct(o.path.t1)} - ${pct(o.path.t0)})`, title: 'Följer den ritade vägen – dra för att flytta', onpointerdown: (e: PointerEvent) => {
      store.select([o.id]);
      const { t0, t1 } = o.path!;
      grab(e, (_, d) => {
        const p = store.get(o.id)!.path!;
        const s = snap(Math.max(0, Math.min(D() - (t1 - t0), t0 + d)));
        p.t0 = s;
        p.t1 = s + (t1 - t0);
      });
    } }));
    o.keys.forEach((k, i) => k.t <= D() && L.append(keyDot(k.t, 'Sparat läge', '', () => { picked = { id: o.id, i }; if (!store.sel.includes(o.id)) store.select([o.id]); player.seek(k.t); }, (t) => (k.t = t), () => o.keys.sort((a, b) => a.t - b.t), !!picked && picked.id === o.id && Math.abs(o.keys[picked.i]?.t - k.t) < 1e-6)));
    return L;
  };

  const keyAtTime = (): (() => void) | null => {
    const t = store.time;
    const o = store.selected;
    if (o) {
      const i = o.keys.findIndex((k) => Math.abs(k.t - t) < 0.06);
      if (i >= 0) return () => { if (o.keys.length === 1) Object.assign(o, { p: o.keys[0].p, r: o.keys[0].r, s: o.keys[0].s }); o.keys.splice(i, 1); };
      return null;
    }
    const c = store.doc.camera.findIndex((k) => Math.abs(k.t - t) < 0.06);
    return c >= 0 ? () => store.doc.camera.splice(c, 1) : null;
  };
  function removeKey(): boolean {
    const f = keyAtTime();
    if (!f) return false;
    picked = null;
    store.edit(f);
    return true;
  }

  let sig = '';
  const render = () => {
    const d = store.doc;
    const s = JSON.stringify([d.duration, d.camera.map((c) => [c.t, c.cut]), store.sel, picked, d.objects.map((o) => [o.id, o.name, o.kind, o.t0, o.t1, o.acts, o.path && [o.path.t0, o.path.t1], o.keys.map((k) => k.t), o.parent])]);
    if (s !== sig) {
      sig = s;
      const step = d.duration > 40 ? 5 : d.duration > 20 ? 2 : 1;
      ruler.replaceChildren();
      for (let t = 0; t <= d.duration; t += step) ruler.append(h('span', { style: `left:${pct(t)}` }, String(t)));
      const cam = h('div', { class: 'lane', onpointerdown: (e: PointerEvent) => { if (e.target === cam) { store.select([]); scrub(e); } } });
      d.camera.forEach((c) => c.t <= d.duration && cam.append(keyDot(c.t, 'Kameravy', c.cut ? 'cam cut' : 'cam', () => { store.select([]); view.filmCam = true; player.seek(c.t); }, (t) => (c.t = t), () => d.camera.sort((a, b) => a.t - b.t), false)));
      const inGroup = (o: Obj) => o.parent && store.get(o.parent)?.kind === 'group';
      const animated = (o: Obj) => o.keys.length || o.path || o.t0 || o.t1 !== undefined || o.kind === 'fx';
      const list = d.objects.filter((o) => !inGroup(o) || animated(o) || store.sel.includes(o.id));
      const keep = rows.scrollTop;
      rows.replaceChildren(h('div', { class: 'tl-row' }, h('button', { class: 'tl-name', onclick: () => store.select([]) }, 'Kamera'), cam),
        ...list.map((o) => h('div', { class: `tl-row${store.sel.includes(o.id) ? ' sel' : ''}` }, h('button', { class: 'tl-name', title: o.name, onclick: () => store.select([o.id]) }, o.name), lane(o))));
      rows.scrollTop = keep;
      if (store.sel.length) rows.querySelector('.tl-row.sel')?.scrollIntoView({ block: 'nearest' });
    }
    update();
  };
  const update = () => {
    const w = ruler.clientWidth;
    head.style.transform = `translateX(${LABEL + (store.time / D()) * w}px)`;
    timeOut.textContent = `${sv(store.time)} / ${sv(D(), 0)} s`;
    playB.textContent = player.playing ? '❚❚ Pausa' : '▶ Spela';
    rec.classList.toggle('on', store.record);
    document.body.classList.toggle('recording', store.record);
    film.classList.toggle('on', view.filmCam);
    film.hidden = !store.doc.camera.length;
    loopB.classList.toggle('on', player.loop);
    delKey.hidden = player.playing || !keyAtTime();
    hint.textContent = store.record ? 'Inspelning på: flytta tidslinjen och sedan objektet.' : '';
  };
  new ResizeObserver(update).observe(ruler);
  return { render, update, removeKey };
}
