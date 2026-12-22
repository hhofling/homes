/** Ritrutan: rita en kontur och få en 3D-form. */
import { h, $ } from './dom';
import { simplify, soften } from './shapes';
import { newObj } from './store';
import { thumbnail } from './view';
import type { DrawMode, Obj } from './types';

const W = 480;
const H = 440;
const SCALE = 200; // bildpunkter per meter
const BASE = H - 40;

const MODES: [DrawMode, string, string][] = [
  ['puff', 'Puffig', 'Rita konturen av något – ett djur, ett moln, en fisk. Den blåses upp till en mjuk form.'],
  ['cut', 'Utskuren', 'Rita en kontur som skärs ut som ur en tjock skiva. Bra för stjärnor, skyltar och husfasader.'],
  ['lathe', 'Svarvad', 'Rita höger halva av till exempel en vas, ett torn eller ett glas. Den snurras runt till en rund form.'],
];

export function openDrawpad(done: (o: Obj) => void) {
  const dlg = $<HTMLDialogElement>('#draw-dialog');
  let mode: DrawMode = 'puff';
  let mirror = false;
  let raw: number[][] = [];
  let closed = false;
  let freehand = false;
  let color = '#5b8def';
  let depth = 0.8;
  let down: { x: number; y: number; n: number } | null = null;

  const canvas = h('canvas', { width: W, height: H, class: 'pad' });
  const img = h('img', { alt: 'Förhandsvisning', class: 'pad-preview' });
  const info = h('p', { class: 'muted small' });
  const add = h('button', { class: 'primary', type: 'button', disabled: true, onclick: () => finish() }, 'Lägg in i scenen');
  const depthIn = h('input', { type: 'range', min: '0.1', max: '2', step: '0.05', value: '0.8', oninput: () => ((depth = +depthIn.value), preview()) });
  const depthRow = h('label', { class: 'field' }, h('span', {}, 'Tjocklek'), depthIn);
  const mirrorIn = h('input', { type: 'checkbox', onchange: () => ((mirror = mirrorIn.checked), draw(), preview()) });
  const mirrorRow = h('label', { class: 'row' }, mirrorIn, ' Spegla – rita bara höger halva');
  const colorIn = h('input', { type: 'color', value: color, oninput: () => ((color = colorIn.value), draw(), preview()) });
  const tabs = MODES.map(([m, name]) => h('button', { type: 'button', onclick: () => ((mode = m), reset()) }, name));

  const half = () => mode === 'lathe' || mirror;
  const toM = (p: number[]) => [(p[0] - W / 2) / SCALE, (BASE - p[1]) / SCALE];

  /** Punkterna i meter, klara att bygga av. */
  const shape = (): number[][] | null => {
    if (raw.length < 3 && !(mode === 'lathe' && raw.length > 1)) return null;
    let p = raw.map(toM);
    if (freehand) p = simplify(p, 0.008);
    if (half()) p = p.map(([x, y]) => [Math.max(0, x), y]);
    if (mode === 'lathe') {
      if (freehand) p = soften(p, false, 2);
      if (p[0][1] > p[p.length - 1][1]) p.reverse();
      const min = Math.min(...p.map((q) => q[1]));
      p = p.map(([x, y]) => [x, y - min]);
      if (p[0][0] > 0.02) p.unshift([0, p[0][1]]);
      if (p[p.length - 1][0] < 0.07) p[p.length - 1][0] = 0;
      return p.slice(0, 220);
    }
    if (mirror) p = [...p, ...[...p].reverse().map(([x, y]) => [-x, y])];
    if (freehand) p = soften(p, true, 1);
    // Ta bort dubbletter, de stör ytan.
    p = p.filter((q, i) => Math.hypot(q[0] - p[(i + p.length - 1) % p.length][0], q[1] - p[(i + p.length - 1) % p.length][1]) > 0.002);
    if (p.length < 3) return null;
    let area = 0;
    p.forEach((q, i) => {
      const n = p[(i + 1) % p.length];
      area += q[0] * n[1] - n[0] * q[1];
    });
    if (Math.abs(area) < 0.004) return null;
    if (area < 0) p.reverse();
    const xs = p.map((q) => q[0]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const y0 = Math.min(...p.map((q) => q[1]));
    return p.map(([x, y]) => [+(x - cx).toFixed(4), +(y - y0).toFixed(4)]);
  };
  const make = (): Obj | null => {
    const pts = shape();
    if (!pts) return null;
    return newObj('drawn', mode, mode === 'puff' ? 'Puffig form' : mode === 'cut' ? 'Utskuren form' : 'Svarvad form', { color, draw: { mode, pts, d: mode === 'cut' ? depth * 0.4 : depth } });
  };
  const preview = () => {
    const o = make();
    add.disabled = !o;
    img.style.visibility = o ? 'visible' : 'hidden';
    if (o) img.src = thumbnail(o, 260);
  };
  const reset = () => {
    raw = [];
    closed = false;
    freehand = false;
    tabs.forEach((t, i) => t.classList.toggle('on', MODES[i][0] === mode));
    info.textContent = MODES.find((m) => m[0] === mode)![2] + ' Dra för att rita fritt, eller klicka ut hörn för raka linjer.';
    depthRow.hidden = mode === 'lathe';
    mirrorRow.hidden = mode === 'lathe';
    draw();
    preview();
  };
  const draw = () => {
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, W, H);
    g.lineWidth = 1;
    for (let i = -6; i <= 6; i++) {
      g.strokeStyle = i % 2 ? '#eef1f5' : '#dde3ea';
      g.beginPath();
      g.moveTo(W / 2 + i * 50, 0);
      g.lineTo(W / 2 + i * 50, H);
      g.moveTo(0, BASE - (i + 4) * 50);
      g.lineTo(W, BASE - (i + 4) * 50);
      g.stroke();
    }
    g.strokeStyle = '#8b97a4';
    g.beginPath();
    g.moveTo(0, BASE);
    g.lineTo(W, BASE);
    g.stroke();
    g.fillStyle = '#66727f';
    g.font = '13px system-ui';
    g.fillText('Marken · en stor ruta är en halv meter', 10, BASE + 20);
    if (half()) {
      g.fillStyle = 'rgba(100,115,130,.09)';
      g.fillRect(0, 0, W / 2, H);
      g.setLineDash([6, 5]);
      g.strokeStyle = '#1d6fd8';
      g.beginPath();
      g.moveTo(W / 2, 0);
      g.lineTo(W / 2, H);
      g.stroke();
      g.setLineDash([]);
    }
    if (!raw.length) return;
    g.lineJoin = 'round';
    for (const s of half() ? [1, -1] : [1]) {
      g.beginPath();
      raw.forEach(([x, y], i) => {
        const X = s === 1 ? x : W - x;
        if (i) g.lineTo(X, y);
        else g.moveTo(X, y);
      });
      if (half()) g.lineTo(W / 2, raw[raw.length - 1][1]), g.lineTo(W / 2, raw[0][1]);
      if (closed || !freehand || half()) {
        g.globalAlpha = s === 1 ? 0.35 : 0.18;
        g.fillStyle = color;
        g.fill();
        g.globalAlpha = 1;
      }
      if (closed && !half()) g.closePath();
      g.strokeStyle = s === 1 ? '#1f2933' : '#a9b4c0';
      g.lineWidth = 3;
      g.stroke();
    }
    if (!freehand) for (const [x, y] of raw) {
      g.fillStyle = '#1d6fd8';
      g.beginPath();
      g.arc(x, y, 4.5, 0, 7);
      g.fill();
    }
  };
  const pos = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const y = Math.min(BASE, ((e.clientY - r.top) / r.height) * H);
    return [half() ? Math.max(W / 2, x) : x, y];
  };
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    if (freehand) {
      raw = [];
      freehand = false;
      closed = false;
    }
    const [x, y] = pos(e);
    down = { x, y, n: raw.length };
    raw.push([x, y]);
    draw();
  };
  canvas.onpointermove = (e) => {
    if (!down) return;
    const [x, y] = pos(e);
    if (!freehand && Math.hypot(x - down.x, y - down.y) > 8) {
      freehand = true;
      raw = [[down.x, down.y]];
    }
    if (!freehand) return;
    const l = raw[raw.length - 1];
    if (Math.hypot(x - l[0], y - l[1]) > 2.5) raw.push([x, y]);
    draw();
  };
  canvas.onpointerup = canvas.onpointercancel = () => {
    if (!down) return;
    down = null;
    closed = true;
    draw();
    preview();
  };
  const finish = () => {
    const o = make();
    if (!o) return;
    dlg.close();
    done(o);
  };
  dlg.replaceChildren(
    h('h2', { class: 'dlg-title' }, 'Rita en form'),
    h('div', { class: 'seg' }, ...tabs),
    info,
    h('div', { class: 'pad-wrap' }, canvas, h('div', { class: 'pad-side' }, h('div', { class: 'pad-box' }, img), h('label', { class: 'field' }, h('span', {}, 'Färg'), colorIn), depthRow, mirrorRow)),
    h('div', { class: 'btn-row end' }, h('button', { type: 'button', onclick: reset }, 'Börja om'), h('button', { type: 'button', onclick: () => dlg.close() }, 'Avbryt'), add),
  );
  reset();
  dlg.showModal();
}
