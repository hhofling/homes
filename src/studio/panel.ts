/** Högerpanelen: egenskaper för det markerade, eller för hela scenen när inget är markerat. */
import * as THREE from 'three';
import { h, $, sv, toast } from './dom';
import type { Store } from './store';
import { newObj } from './store';
import type { View, Brush, Tool } from './view';
import type { Obj, V3 } from './types';
import { applyEdit, cameraAt, ensureKey, xform } from './anim';
import { FIGURES, HAIR, HATS, JOINTS, MOODS, MOTIONS, OUTFITS, SPOTS } from './figure';
import { PRESETS, WEATHERS } from './environ';
import { MATS } from './mats';
import { CLAY_TYPES } from './shapes';

export const LOOPS: [string, string][] = [['', 'Ingen'], ['spin', 'Snurra'], ['roll', 'Rulla'], ['bounce', 'Studsa'], ['float', 'Sväva'], ['swing', 'Gunga'], ['pulse', 'Pulsera'], ['shake', 'Skaka'], ['orbit', 'Cirkla runt'], ['fly', 'Flyga omkring']];
const EASES: [string, string][] = [['smooth', 'Mjukt'], ['linear', 'Jämnt'], ['bounce', 'Studsande']];
const ENTER: [string, string][] = [['direct', 'Direkt'], ['pop', 'Poppa upp'], ['fade', 'Tona in'], ['rise', 'Stiga upp ur marken']];
const DEG = 180 / Math.PI;

export interface PanelApi {
  setTool: (t: Tool) => void;
  group: () => void;
  ungroup: () => void;
  play: () => void;
}

export function attach(store: Store, view: View, o: Obj, figId: string, spot: string) {
  store.edit(() => {
    if (!figId) {
      const n = view.nodes.get(o.id);
      const p = n?.outer.getWorldPosition(new THREE.Vector3()) ?? new THREE.Vector3();
      const s = n?.outer.getWorldScale(new THREE.Vector3()) ?? new THREE.Vector3(1, 1, 1);
      Object.assign(o, { p: [p.x, Math.max(0, p.y), p.z], r: [0, 0, 0], s: [s.x, s.y, s.z] });
      delete o.parent;
      delete o.bone;
      return;
    }
    const f = store.get(figId)!;
    const size = FIGURES[f.type].scale ?? 1;
    if (o.parent !== figId) {
      const k = (o.kind === 'prop' && ['sword', 'wand', 'guitar', 'balloon', 'flower', 'football'].includes(o.type) ? 1 : 0.4) / size;
      o.s = o.parent ? o.s : [o.s[0] * k, o.s[1] * k, o.s[2] * k];
    }
    o.p = [0, 0, 0];
    o.r = [0, 0, 0];
    o.keys = [];
    delete o.path;
    o.parent = figId;
    o.bone = spot;
  });
}

export function setupPanel(store: Store, view: View, api: PanelApi) {
  const root = $('#props');
  let refreshers: (() => void)[] = [];
  let sig = '';
  const open = new Set(['Utseende', 'Rörelse', 'Kropp', 'Plats och storlek', 'Miljö', 'Film', 'Effekt']);

  const live = (el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, get: () => string) => {
    el.value = get();
    refreshers.push(() => {
      if (document.activeElement !== el || (el as HTMLInputElement).type === 'range') {
        const v = get();
        if (el.value !== v) el.value = v;
      }
    });
    return el;
  };
  const row = (label: string, el: HTMLElement, extra?: HTMLElement) => h('label', { class: 'field' }, h('span', {}, label), extra ? h('span', { class: 'with-val' }, el, extra) : el);
  const range = (label: string, min: number, max: number, step: number, get: () => number, set: (v: number) => void, fmt: (v: number) => string = (v) => sv(v, step < 0.1 ? 2 : 1)) => {
    const out = h('output', {});
    const i = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), oninput: () => { store.edit(() => set(+i.value), `r:${label}`); out.textContent = fmt(+i.value); } });
    live(i, () => String(get()));
    const show = () => (out.textContent = fmt(get()));
    show();
    refreshers.push(show);
    return row(label, i, out);
  };
  const color = (label: string, get: () => string, set: (v: string) => void) => {
    const i = h('input', { type: 'color', oninput: () => store.edit(() => set(i.value), `c:${label}`) });
    live(i, get);
    return row(label, i);
  };
  const select = (label: string, opts: [string, string][], get: () => string, set: (v: string) => void, plain = false) => {
    const s = h('select', { onchange: () => (plain ? set(s.value) : store.edit(() => set(s.value))) }, ...opts.map(([v, n]) => h('option', { value: v }, n)));
    live(s, get);
    return row(label, s);
  };
  const check = (label: string, get: () => boolean, set: (v: boolean) => void) => {
    const i = h('input', { type: 'checkbox', onchange: () => store.edit(() => set(i.checked)) });
    const f = () => (i.checked = get());
    f();
    refreshers.push(f);
    return h('label', { class: 'row' }, i, ` ${label}`);
  };
  const btn = (name: string, on: () => void, cls = '', title = '') => h('button', { type: 'button', class: cls, title, onclick: on }, name);
  const btns = (...b: (HTMLElement | false | undefined)[]) => h('div', { class: 'btn-row' }, ...b);
  const section = (name: string, ...kids: (HTMLElement | false | null | undefined)[]) => {
    const d = h('details', { class: 'sec', open: open.has(name), ontoggle: () => (d.open ? open.add(name) : open.delete(name)) }, h('summary', {}, name), ...kids);
    return d;
  };
  const note = (s: string) => h('p', { class: 'muted small' }, s);

  const vec = (label: string, get: () => V3, set: (i: number, v: number) => void, unit: string, d = 2) => {
    const inputs = [0, 1, 2].map((i) => {
      const e = h('input', { type: 'number', step: d === 0 ? '5' : '0.1', 'aria-label': `${label} ${'XYZ'[i]}`, onchange: () => { const v = parseFloat(e.value.replace(',', '.')); if (Number.isFinite(v)) store.edit(() => set(i, v)); } });
      live(e, () => String(+get()[i].toFixed(d)));
      return e;
    });
    return h('div', { class: 'field vec' }, h('span', {}, `${label} (${unit})`), h('span', { class: 'three' }, ...inputs));
  };

  // ----- Scenen -----
  const scene = () => {
    const e = () => store.doc.env;
    const camBtns = btns(
      btn('Spara kameravy här', () => addCam(), 'primary', 'Kameran står så här vid den tid som tidslinjen visar'),
      btn('Åk runt', () => camMove('orbit')), btn('Åk närmare', () => camMove('in')), btn('Svep förbi', () => camMove('pan')),
      store.doc.camera.length > 0 && btn('Ta bort kamerarörelser', () => store.edit(() => (store.doc.camera = [])), 'danger'));
    return [
      section('Film', range('Längd', 2, 60, 1, () => store.doc.duration, (v) => (store.doc.duration = v), (v) => `${v} s`), note('Klicka på något i scenen för att ändra det. Dra i tomma ytor för att titta runt, scrolla för att zooma och håll in höger musknapp för att flytta vyn.')),
      section('Kamera', note('Ställ in vyn som du vill ha den, flytta tidslinjen och spara. Kameran åker mjukt mellan vyerna.'), camBtns),
      section('Miljö',
        range('Klockan', 0, 24, 0.25, () => e().hour, (v) => (e().hour = v), clock),
        check('Låt tiden gå under filmen', () => e().hour2 !== null, (v) => (e().hour2 = v ? Math.min(24, e().hour + 4) : null)),
        e().hour2 !== null && range('Till klockan', 0, 30, 0.25, () => e().hour2 ?? 0, (v) => (e().hour2 = v), clock),
        select('Väder', WEATHERS, () => e().weather, (v) => (e().weather = v)),
        range('Dimma', 0, 1, 0.05, () => e().fog, (v) => (e().fog = v), (v) => `${Math.round(v * 100)} %`),
        range('Växtlighet', 0, 2, 0.1, () => e().density, (v) => (e().density = v), (v) => `${Math.round(v * 100)} %`),
        color('Markens färg', () => e().ground ?? PRESETS[e().preset].ground, (v) => (e().ground = v)),
        check('Glöd runt starka ljus', () => e().bloom, (v) => (e().bloom = v)),
        check('Tecknad stil', () => e().toon, (v) => (e().toon = v))),
      section('Allt i scenen', objectList()),
    ];
  };
  const clock = (v: number) => `${String(Math.floor(v % 24)).padStart(2, '0')}.${String(Math.round((v % 1) * 60)).padStart(2, '0')}`;

  const objectList = () => h('div', { class: 'olist' }, ...(store.doc.objects.length ? store.doc.objects.filter((o) => !o.parent || store.get(o.parent)?.kind !== 'group').map((o) => h('button', { class: `oitem${o.hidden ? ' off' : ''}`, onclick: () => store.select([o.id]) }, o.name)) : [note('Tomt än så länge. Lägg in något från panelen till vänster.')]));

  function addCam() {
    const t = Math.round(store.time * 100) / 100;
    const c = view.camera.position;
    const q = view.orbit.target;
    store.edit(() => {
      const cam = store.doc.camera.filter((k) => Math.abs(k.t - t) > 0.05);
      cam.push({ t, p: [c.x, c.y, c.z], q: [q.x, q.y, q.z] });
      store.doc.camera = cam.sort((a, b) => a.t - b.t);
    });
    toast(`Kameravyn sparades vid ${sv(t)} s.`);
  }
  function camMove(kind: 'orbit' | 'in' | 'pan') {
    const now = view.filmCam ? cameraAt(store.doc.camera, store.time) : null;
    const p = new THREE.Vector3(...(now?.p ?? view.camera.position.toArray()));
    const q = new THREE.Vector3(...(now?.q ?? view.orbit.target.toArray()));
    const d = p.clone().sub(q);
    const T = store.doc.duration;
    const at = (t: number, v: THREE.Vector3, w = q) => ({ t, p: v.toArray() as V3, q: w.toArray() as V3 });
    store.edit(() => {
      if (kind === 'orbit') store.doc.camera = [0, 1, 2, 3, 4].map((i) => at((i / 4) * T, q.clone().add(d.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), (i / 4) * Math.PI * 2 - (i === 4 ? 0.001 : 0)))));
      if (kind === 'in') store.doc.camera = [at(0, q.clone().addScaledVector(d, 1.5)), at(T, q.clone().addScaledVector(d, 0.6))];
      if (kind === 'pan') {
        const side = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), d).normalize().multiplyScalar(d.length() * 0.45);
        store.doc.camera = [at(0, p.clone().sub(side), q.clone().sub(side)), at(T, p.clone().add(side), q.clone().add(side))];
      }
    });
    view.filmCam = true;
    store.time = 0;
    api.play();
  }

  // ----- Ett objekt -----
  const object = (o: Obj) => {
    const cur = () => store.get(o.id) ?? o;
    const fig = o.kind === 'figure' ? FIGURES[o.type] : null;
    const name = h('input', { type: 'text', class: 'oname', 'aria-label': 'Namn', onchange: () => store.edit(() => (cur().name = name.value.trim() || cur().name)) });
    live(name, () => cur().name);
    const many = store.sel.length > 1;
    const canClay = o.kind === 'shape' && CLAY_TYPES.includes(o.type);
    const out: HTMLElement[] = [
      h('div', { class: 'ohead' }, name,
        btns(
          btn('Kopiera', () => store.duplicate(), '', 'Gör en kopia (Ctrl+D)'),
          !o.bone && btn('Ställ på marken', () => view.dropToGround(cur())),
          many && btn('Gruppera', api.group, 'primary', 'Sätt ihop till ett objekt (Ctrl+G)'),
          o.kind === 'group' && btn('Dela upp grupp', api.ungroup),
          btn(cur().hidden ? 'Visa' : 'Göm', () => store.edit(() => (cur().hidden = !cur().hidden))),
          btn('Ta bort', () => store.remove(), 'danger', 'Delete')),
        !many && o.kind !== 'group' && o.kind !== 'figure' && note('Håll ned Skift och klicka på flera saker för att gruppera dem.')),
    ];
    if (canClay && view.tool !== 'clay') out.push(h('button', { class: 'big primary-soft', onclick: () => { store.mark(); view.startClay(cur()); api.setTool('clay'); } }, h('b', {}, 'Forma som lera'), h('span', {}, 'Dra ut, tryck in, släta till och måla på formen')));

    if (fig) out.push(section('Kropp', ...body(cur, fig)));
    if (o.kind === 'fx') {
      const f = () => cur().fx!;
      out.push(section('Effekt', color('Färg', () => cur().color, (v) => (cur().color = v)), color('Färg 2', () => cur().color2 ?? '#ffffff', (v) => (cur().color2 = v)),
        range('Storlek', 0.2, 6, 0.1, () => f().size, (v) => (f().size = v)), range('Mängd', 0.1, 3, 0.1, () => f().amount, (v) => (f().amount = v)), range('Fart', 0.2, 3, 0.1, () => f().speed, (v) => (f().speed = v)),
        o.type === 'explosion' && range('Upprepa', 0, 8, 0.5, () => f().repeat, (v) => (f().repeat = v), (v) => (v ? `var ${sv(v)} s` : 'nej'))));
    } else if (o.kind === 'light') out.push(section('Utseende', color('Färg', () => cur().color, (v) => (cur().color = v)), range('Styrka', 0, 5, 0.1, () => cur().power ?? 1, (v) => (cur().power = v))));
    else if (!fig && o.kind !== 'group') {
      let text: HTMLElement | false = false;
      if (o.type === 'text') {
        const ta = h('textarea', { rows: 2, oninput: () => store.edit(() => (cur().text = ta.value), 'text') });
        live(ta, () => cur().text ?? '');
        text = row('Text', ta);
      }
      const d = o.draw;
      out.push(section('Utseende', text,
        color('Färg', () => cur().color, (v) => { cur().color = v; if (cur().clay) delete cur().clay!.col; }),
        o.color2 !== undefined && color(o.type === 'text' ? 'Kant' : 'Färg 2', () => cur().color2!, (v) => (cur().color2 = v)),
        o.kind !== 'scatter' && select('Material', Object.entries(MATS), () => cur().mat, (v) => (cur().mat = v)),
        o.kind !== 'scatter' && range('Genomskinlig', 0, 0.95, 0.05, () => 1 - cur().opacity, (v) => (cur().opacity = 1 - v), (v) => `${Math.round(v * 100)} %`),
        d && d.mode !== 'lathe' && d.mode !== 'lake' && d.mode !== 'road' && range(d.mode === 'hill' || d.mode === 'wall' ? 'Höjd' : 'Tjocklek', d.mode === 'pen' ? 0.01 : 0.05, d.mode === 'hill' || d.mode === 'wall' ? 8 : d.mode === 'pen' ? 0.4 : 2, 0.01, () => cur().draw!.d, (v) => (cur().draw!.d = v)),
        d && (d.mode === 'road' || d.mode === 'wall') && range('Bredd', 0.1, 6, 0.1, () => cur().draw!.w ?? 1, (v) => (cur().draw!.w = v))));
    }
    out.push(section('Rörelse', ...motion(cur, fig?.body)));
    out.push(section('Syns i filmen', ...shown(cur)));
    out.push(section('Plats och storlek',
      vec('Plats', () => xform(cur(), store.time).p, (i, v) => { const d: V3 = [0, 0, 0]; d[i] = v - xform(cur(), store.time).p[i]; applyEdit(cur(), store.time, { dp: d }, store.record); }, 'm'),
      vec('Vridning', () => xform(cur(), store.time).r.map((a) => a * DEG) as V3, (i, v) => { const d: V3 = [0, 0, 0]; d[i] = v / DEG - xform(cur(), store.time).r[i]; applyEdit(cur(), store.time, { dr: d }, store.record); }, 'grader', 0),
      vec('Storlek', () => xform(cur(), store.time).s, (i, v) => { const s: V3 = [1, 1, 1]; s[i] = Math.max(0.02, v) / (xform(cur(), store.time).s[i] || 1); applyEdit(cur(), store.time, { sf: s }, store.record); }, '×'),
      btns(btn('Större', () => scaleBy(cur(), 1.15)), btn('Mindre', () => scaleBy(cur(), 1 / 1.15)), btn('Vrid ett kvarts varv', () => store.edit(() => applyEdit(cur(), store.time, { dr: [0, Math.PI / 2, 0] }, store.record)))),
      !fig && attachRow(cur)));
    return out;
  };
  const scaleBy = (o: Obj, k: number) => store.edit(() => applyEdit(o, store.time, { sf: [k, k, k] }, store.record), 'scale');

  const attachRow = (cur: () => Obj) => {
    const figs = store.doc.objects.filter((o) => o.kind === 'figure');
    if (!figs.length) return null;
    const opts: [string, string][] = [['', 'Ingenting'], ...figs.flatMap((f) => SPOTS[FIGURES[f.type].body].map(([s, n]): [string, string] => [`${f.id}|${s}`, `${f.name}: ${n.toLowerCase()}`]))];
    return select('Sitter fast i', opts, () => (cur().bone ? `${cur().parent}|${cur().bone}` : ''), (v) => {
      const [id, spot] = v.split('|');
      attach(store, view, cur(), id, spot);
      if (id) toast('Nu följer den med figuren. Dra i pilarna för att finjustera.');
    }, true);
  };

  const body = (cur: () => Obj, fig: (typeof FIGURES)[string]) => {
    const L = () => cur().look!;
    const opt = (a: string[]) => a.map((x): [string, string] => [x, x[0].toUpperCase() + x.slice(1)]);
    if (fig.body !== 'biped') return [color('Färg', () => cur().color, (v) => (cur().color = v)), color('Färg 2', () => cur().color2!, (v) => (cur().color2 = v)), select('Material', Object.entries(MATS), () => cur().mat, (v) => (cur().mat = v))];
    const t = cur().type;
    const human = ['man', 'woman', 'child', 'wizard'].includes(t);
    return [
      t !== 'alien' && t !== 'robot' && select('Humör', opt(MOODS), () => L().mood, (v) => (L().mood = v)),
      color(human ? 'Hud' : 'Huvud', () => L().skin, (v) => (L().skin = v)),
      human && select('Frisyr', opt(HAIR), () => L().hairStyle, (v) => (L().hairStyle = v)),
      human && color('Hår', () => L().hair, (v) => (L().hair = v)),
      select('Hatt', opt(HATS), () => L().hat, (v) => (L().hat = v)),
      L().hat !== 'ingen' && L().hat !== 'krona' && color('Hattens färg', () => L().hatColor, (v) => (L().hatColor = v)),
      color(human ? 'Tröja' : 'Kropp', () => cur().color, (v) => (cur().color = v)),
      color('Detaljer', () => cur().color2!, (v) => (cur().color2 = v)),
      human && select('Nederdel', opt(OUTFITS), () => L().outfit, (v) => (L().outfit = v)),
      color(human ? 'Byxor/kjol' : 'Ben', () => L().bottom, (v) => (L().bottom = v)),
      color('Skor', () => L().shoes, (v) => (L().shoes = v)),
      range('Kroppsbredd', 0.6, 1.8, 0.05, () => L().build, (v) => (L().build = v)),
      range('Huvudets storlek', 0.6, 2, 0.05, () => L().head, (v) => (L().head = v)),
      select('Material', Object.entries(MATS), () => cur().mat, (v) => (cur().mat = v)),
    ];
  };

  const motion = (cur: () => Obj, bodyKind?: 'biped' | 'quad' | 'bird') => {
    const o = cur();
    const out: (HTMLElement | false)[] = [];
    if (bodyKind) {
      const acts = o.acts ?? [];
      const last = acts[acts.length - 1];
      const at = [...acts].reverse().find((a) => a.t <= store.time + 0.01) ?? last;
      const actRow = (i: number) => {
        const s = h('select', { 'aria-label': 'Rörelse', onchange: () => store.edit(() => (cur().acts![i].m = s.value)) }, ...MOTIONS[bodyKind].map(([v, n]) => h('option', { value: v }, n)));
        live(s, () => cur().acts?.[i]?.m ?? 'auto');
        const t = h('input', { type: 'number', min: '0', step: '0.1', 'aria-label': 'Starttid i sekunder', disabled: i === 0, onchange: () => store.edit(() => { cur().acts![i].t = Math.max(0.1, +t.value || 0); cur().acts!.sort((a, b) => a.t - b.t); }) });
        live(t, () => String(+(cur().acts?.[i]?.t ?? 0).toFixed(1)));
        return h('div', { class: `act${acts[i] === at ? ' now' : ''}` }, h('span', { class: 'unit-input' }, t, ' s'), s, i > 0 ? btn('×', () => store.edit(() => cur().acts!.splice(i, 1)), 'icon', 'Ta bort rörelsen') : h('span', {}));
      };
      out.push(h('div', { class: 'acts' }, ...acts.map((_, i) => actRow(i))));
      const nt = h('select', { 'aria-label': 'Ny rörelse', onchange: () => {
        const v = nt.value;
        nt.value = '';
        const t = Math.round(store.time * 10) / 10;
        store.edit(() => {
          const a = (cur().acts ??= [{ t: 0, m: 'auto' }]);
          const same = a.find((x) => Math.abs(x.t - t) < 0.15);
          if (same) same.m = v;
          else a.push({ t, m: v });
          a.sort((x, y) => x.t - y.t);
        });
      } }, h('option', { value: '' }, 'Välj rörelse…'), ...MOTIONS[bodyKind].map(([v, n]) => h('option', { value: v }, n)));
      const lbl = h('span', {});
      const f = () => (lbl.textContent = `Vid ${sv(store.time)} s`);
      f();
      refreshers.push(f);
      out.push(h('label', { class: 'field strong' }, lbl, nt));
    }
    if (!o.bone) {
      const f = o.path ? [
        range('Start', 0, store.doc.duration, 0.1, () => cur().path?.t0 ?? 0, (v) => { const p = cur().path!; p.t0 = v; p.t1 = Math.max(p.t1, v + 0.2); }, (v) => `${sv(v)} s`),
        range('Framme', 0.2, store.doc.duration, 0.1, () => cur().path?.t1 ?? 1, (v) => { const p = cur().path!; p.t1 = v; p.t0 = Math.min(p.t0, v - 0.2); }, (v) => `${sv(v)} s`),
        check('Vänd dig dit du rör dig', () => !!cur().path?.face, (v) => (cur().path!.face = v)),
      ] : [];
      out.push(btns(btn(o.path ? 'Rita om vägen' : bodyKind ? 'Rita vägen den ska gå' : 'Rita vägen den ska röra sig', () => api.setTool('path'), 'primary'), o.path && btn('Ta bort vägen', () => store.edit(() => { const x = xform(cur(), 0); if (!cur().keys.length) cur().p = [x.p[0], cur().p[1], x.p[2]]; delete cur().path; }))), ...f);
    }
    out.push(select('Färdig rörelse', LOOPS, () => cur().loop?.type ?? '', (v) => (v ? (cur().loop = { speed: 1, amount: 1, ...cur().loop, type: v }) : delete cur().loop)));
    if (o.loop) out.push(range('Fart', -3, 3, 0.1, () => cur().loop?.speed ?? 1, (v) => (cur().loop!.speed = v)), !['spin', 'roll'].includes(o.loop.type) && range('Hur mycket', 0.1, 4, 0.1, () => cur().loop?.amount ?? 1, (v) => (cur().loop!.amount = v)));
    out.push(h('div', { class: 'keybox' }, note('Egen rörelse: slå på "Spela in" vid tidslinjen, flytta tiden och flytta, vrid eller ändra storlek på objektet.'),
      btns(btn('Spara läget här', () => { store.edit(() => ensureKey(cur(), store.time)); toast(`Läget sparades vid ${sv(store.time)} s.`); }), o.keys.length > 0 && btn('Rensa rörelsen', () => store.edit(() => { const x = xform(cur(), store.time); Object.assign(cur(), { p: x.p, r: x.r, s: x.s, pose: x.pose, keys: [] }); }), 'danger')),
      (o.keys.length > 1 || !!o.path) && select('Rör sig', EASES, () => cur().ease, (v) => (cur().ease = v as Obj['ease'])),
      o.keys.length > 1 && check('Vänd dig dit du rör dig', () => !!cur().autoFace, (v) => (cur().autoFace = v))));
    if (bodyKind) {
      if (view.joint) {
        const js = JOINTS[bodyKind];
        const j = view.joint;
        const get = (i: number) => (xform(cur(), store.time).pose?.[j]?.[i] ?? 0) * DEG;
        const set = (i: number, v: number) => { const d: V3 = [0, 0, 0]; d[i] = (v - get(i)) / DEG; applyEdit(cur(), store.time, { dpose: { [j]: d } }, store.record); };
        out.push(h('div', { class: 'posebox' }, note('Klicka på en kroppsdel, eller välj här. Dra sedan i ringarna.'),
          select('Kroppsdel', js, () => view.joint ?? '', (v) => { view.joint = v; view.attachGizmo(); view.invalidate(); store.changed(); }, true),
          range('Fram/bak', -170, 170, 1, () => get(0), (v) => set(0, v), (v) => `${Math.round(v)}°`), range('Vrid', -170, 170, 1, () => get(1), (v) => set(1, v), (v) => `${Math.round(v)}°`), range('Åt sidan', -170, 170, 1, () => get(2), (v) => set(2, v), (v) => `${Math.round(v)}°`),
          btns(btn('Klar', () => { view.joint = null; store.select(store.sel); }, 'primary'), btn('Nollställ hela kroppen', () => store.edit(() => { delete cur().pose; for (const k of cur().keys) delete k.pose; })))));
      } else out.push(btns(btn('Ställ in kroppen för hand', () => { view.joint = JOINTS[bodyKind][0][0]; store.select([o.id]); }, '', 'Vrid armar, ben och huvud själv')));
    }
    return out;
  };

  const shown = (cur: () => Obj) => {
    const D = store.doc.duration;
    const fx = cur().kind === 'fx';
    return [
      range('Från', 0, D, 0.1, () => cur().t0 ?? 0, (v) => { cur().t0 = v; if (cur().t1 !== undefined) cur().t1 = Math.max(cur().t1!, v + 0.1); }, (v) => (v ? `${sv(v)} s` : 'början')),
      range('Till', 0.1, D, 0.1, () => Math.min(D, cur().t1 ?? D), (v) => { if (v >= D - 0.05) delete cur().t1; else cur().t1 = Math.max(v, (cur().t0 ?? 0) + 0.1); }, (v) => (v >= D - 0.05 ? 'slutet' : `${sv(v)} s`)),
      !fx && select('Dyker upp', ENTER, () => cur().enter ?? 'direct', (v) => (cur().enter = v as Obj['enter'])),
    ];
  };

  // ----- Lera -----
  const clay = (o: Obj) => {
    const B = view.brush;
    const kinds: [Brush, string][] = [['grab', 'Dra ut'], ['inflate', 'Blås upp'], ['push', 'Tryck in'], ['smooth', 'Släta till'], ['paint', 'Måla']];
    const local = (label: string, min: number, max: number, step: number, val: number, on: (v: number) => void) => {
      const i = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(val), oninput: () => on(+i.value) });
      return row(label, i);
    };
    const c = h('input', { type: 'color', value: B.color, oninput: () => (B.color = c.value) });
    const m = h('input', { type: 'checkbox', checked: B.mirror, onchange: () => (B.mirror = m.checked) });
    return [
      h('div', { class: 'ohead' }, h('b', {}, `Formar: ${o.name}`), note('Dra på formen. Dra utanför den för att vrida vyn.')),
      h('div', { class: 'seg wrap' }, ...kinds.map(([k, n]) => btn(n, () => { B.kind = k; render(true); }, B.kind === k ? 'on' : ''))),
      local('Penselns storlek', 0.04, 1.2, 0.01, B.radius, (v) => (B.radius = v)),
      B.kind !== 'grab' && local('Styrka', 0.05, 1, 0.05, B.strength, (v) => (B.strength = v)),
      B.kind === 'paint' && row('Färg', c),
      h('label', { class: 'row' }, m, ' Gör lika på båda sidor'),
      btns(btn('Klar', () => api.setTool('select'), 'primary'), btn('Ångra', () => store.undo()), btn('Börja om med formen', () => { store.edit(() => delete store.get(o.id)!.clay); view.startClay(store.get(o.id)!); }, 'danger')),
    ].filter(Boolean) as HTMLElement[];
  };

  const structure = () => {
    const o = store.selected;
    const e = store.doc.env;
    if (!o) return JSON.stringify(['scene', store.doc.id, e.preset, e.hour2 !== null, store.doc.camera.length > 0, store.doc.duration, store.doc.objects.map((x) => [x.id, x.name, x.hidden])]);
    return JSON.stringify([store.sel, o.keys.length, o.acts, o.acts?.filter((a) => a.t <= store.time + 0.01).length, !!o.path, o.loop?.type, o.look?.hat, o.hidden, o.bone, o.parent, view.tool, view.joint, store.doc.duration, store.doc.objects.filter((x) => x.kind === 'figure').map((x) => [x.id, x.name])]);
  };
  const render = (force = false) => {
    const s = structure();
    if (!force && s === sig) {
      refreshers.forEach((f) => f());
      return;
    }
    const keep = root.parentElement!.scrollTop;
    const same = sig.slice(0, 24) === s.slice(0, 24);
    sig = s;
    refreshers = [];
    const o = store.selected;
    const kids = !o ? scene() : view.tool === 'clay' ? clay(o) : object(o);
    root.replaceChildren(...kids);
    root.parentElement!.scrollTop = same ? keep : 0;
  };
  return { render, addCam, newObj };
}
