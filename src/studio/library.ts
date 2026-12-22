/** Vänsterpanelen: former, ritverktyg, figurer, miljö och effekter. */
import { h, $ } from './dom';
import { newObj, type Store } from './store';
import { thumbnail, type View, type Tool } from './view';
import { FIGURES } from './figure';
import { FX } from './fx';
import { PROPS, type PropDef } from './props';
import { PRESETS } from './environ';
import type { Obj } from './types';

export const SHAPES: [string, string, string][] = [
  ['box', 'Låda', '#5b8def'], ['round', 'Rundad låda', '#f28b50'], ['sphere', 'Klot', '#e8557a'], ['cylinder', 'Cylinder', '#4fb286'], ['cone', 'Kon', '#f2b632'], ['pyramid', 'Pyramid', '#c98f4e'],
  ['capsule', 'Kapsel', '#8f6fd6'], ['torus', 'Ring', '#38a9c9'], ['tube', 'Rör', '#7d8a99'], ['half', 'Halvklot', '#d9573f'], ['wedge', 'Kil', '#6aa84f'], ['plate', 'Platta', '#a9b4c0'],
  ['star', 'Stjärna', '#f4c430'], ['heart', 'Hjärta', '#e0405e'], ['gem', 'Ädelsten', '#5cc8e0'], ['text', 'Text', '#ffffff'],
];

const TABS = [['former', 'Former'], ['rita', 'Rita'], ['figurer', 'Figurer'], ['saker', 'Saker'], ['miljo', 'Miljö'], ['effekter', 'Effekter']] as const;

export const TOOL_HELP: Partial<Record<Tool, string>> = {
  pen: 'Dra i 3D-vyn för att rita ett streck. Det fäster på det du ritar på.',
  road: 'Dra på marken för att rita en väg.',
  lake: 'Dra runt på marken för att rita kanten på en sjö.',
  hill: 'Dra runt på marken för att rita foten på en kulle.',
  wall: 'Dra på marken för att rita en mur.',
  scatter: 'Dra på marken för att strö ut.',
  path: 'Dra på marken: rita vägen som objektet ska röra sig.',
  clay: 'Dra på formen för att forma den. Dra utanför för att vrida vyn.',
};

export const drawSettings = { color: '#e8557a', thick: 0.05, width: 1.4, height: 1.5, scatter: 'tree' };

export function setupLibrary(store: Store, view: View, api: { setTool: (t: Tool) => void; drawpad: () => void; place: (o: Obj, at?: { clientX: number; clientY: number }) => void }) {
  let tab: string = 'former';
  const lib = $('#library');
  const thumbs = new Map<string, string>();
  let queue: (() => void)[] = [];
  let running = false;
  const pump = () => {
    const t0 = performance.now();
    while (queue.length && performance.now() - t0 < 12) queue.shift()!();
    if (queue.length) requestAnimationFrame(pump);
    else running = false;
  };
  const later = (fn: () => void) => {
    queue.push(fn);
    if (!running) {
      running = true;
      requestAnimationFrame(pump);
    }
  };

  const item = (key: string, name: string, make: () => Obj) => {
    const img = h('img', { alt: '', draggable: false });
    if (thumbs.has(key)) img.src = thumbs.get(key)!;
    else later(() => {
      try {
        const o = make();
        if (o.type === 'text') Object.assign(o, { text: 'Abc', color: '#e8557a' });
        thumbs.set(key, thumbnail(o));
        img.src = thumbs.get(key)!;
      } catch {
        /* utan bild */
      }
    });
    return h('button', {
      class: 'lib-item thumb', title: `${name} – klicka för att lägga in, eller dra ut i scenen`, draggable: true,
      onclick: () => api.place(make()),
      ondragstart: (e: DragEvent) => {
        dragged = make;
        e.dataTransfer!.effectAllowed = 'copy';
        e.dataTransfer!.setData('text/plain', name);
      },
      ondragend: () => (dragged = null),
    }, img, h('span', {}, name));
  };
  let dragged: (() => Obj) | null = null;
  const wrap = $('#view');
  wrap.addEventListener('dragover', (e) => {
    if (dragged) e.preventDefault();
  });
  wrap.addEventListener('drop', (e) => {
    if (!dragged) return;
    e.preventDefault();
    api.place(dragged(), e);
    dragged = null;
  });

  const grid = (...k: HTMLElement[]) => h('div', { class: 'lib-grid' }, ...k);
  const slider = (label: string, min: number, max: number, step: number, val: number, on: (v: number) => void) => {
    const i = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(val), 'aria-label': label, oninput: () => on(+i.value) });
    return h('label', { class: 'field' }, h('span', {}, label), i);
  };

  const render = () => {
    queue = [];
    $('#tabs').replaceChildren(...TABS.map(([k, n]) => h('button', { class: k === tab ? 'on' : '', 'aria-pressed': String(k === tab), onclick: () => ((tab = k), render()) }, n)));
    const out: HTMLElement[] = [];
    if (tab === 'former') {
      out.push(h('p', { class: 'muted small' }, 'Klicka för att lägga in. Sätt ihop flera former och gruppera dem till ett eget objekt. Klot, lådor och cylindrar går också att forma som lera.'));
      out.push(grid(...SHAPES.map(([t, n, c]) => item(`shape:${t}`, n, () => newObj('shape', t, n, { color: c, ...(t === 'text' ? { text: 'Hej!', color2: '#22303c' } : {}) })))));
    }
    if (tab === 'rita') {
      const tool = (t: Tool, name: string, sub: string) => h('button', { class: `big${view.tool === t ? ' active' : ''}`, onclick: () => api.setTool(view.tool === t ? 'select' : t) }, h('b', {}, name), h('span', {}, sub));
      out.push(h('h3', {}, 'Rita ett objekt'), h('button', { class: 'big primary-soft', onclick: () => api.drawpad() }, h('b', {}, 'Rita en form…'), h('span', {}, 'Rita en kontur – den blir en puffig, utskuren eller svarvad 3D-form')));
      out.push(tool('pen', '3D-penna', 'Rita streck direkt i scenen, på marken eller på föremål'));
      out.push(h('h3', {}, 'Rita landskap'), tool('hill', 'Kulle', 'Rita runt – marken höjs'), tool('lake', 'Sjö', 'Rita runt – blir vatten'), tool('road', 'Väg', 'Rita där vägen ska gå'), tool('wall', 'Mur', 'Rita en mur eller ett plank'));
      const sel = h('select', { 'aria-label': 'Vad som ska strös ut', onchange: () => (drawSettings.scatter = sel.value) }, ...Object.entries(PROPS).filter(([, p]) => p.group !== 'fordon').map(([k, p]) => h('option', { value: k, selected: k === drawSettings.scatter }, p.name)));
      out.push(tool('scatter', 'Strö ut', 'Måla ut många träd, blommor, stenar …'), h('label', { class: 'field' }, h('span', {}, 'Strö ut'), sel));
      const c = h('input', { type: 'color', value: drawSettings.color, oninput: () => (drawSettings.color = c.value) });
      out.push(h('h3', {}, 'Inställningar'), h('label', { class: 'field' }, h('span', {}, 'Pennans färg'), c),
        slider('Pennans tjocklek', 0.015, 0.25, 0.005, drawSettings.thick, (v) => (drawSettings.thick = v)),
        slider('Vägens bredd', 0.4, 5, 0.1, drawSettings.width, (v) => (drawSettings.width = v)),
        slider('Höjd på kulle och mur', 0.3, 6, 0.1, drawSettings.height, (v) => (drawSettings.height = v)));
    }
    if (tab === 'figurer') {
      out.push(h('p', { class: 'muted small' }, 'Lägg in en figur och ändra kläder, hår, hatt och rörelser i panelen till höger.'));
      out.push(grid(...Object.entries(FIGURES).map(([t, f]) => item(`figure:${t}`, f.name, () => newObj('figure', t, f.name)))));
    }
    if (tab === 'saker') {
      const groups: [PropDef['group'], string][] = [['natur', 'Natur'], ['bygg', 'Byggnader'], ['saker', 'Saker'], ['fordon', 'Fordon']];
      for (const [g, n] of groups) out.push(h('h3', {}, n), grid(...Object.entries(PROPS).filter(([, p]) => p.group === g).map(([t, p]) => item(`prop:${t}`, p.name, () => newObj('prop', t, p.name, t === 'cloud' ? { p: [0, 4, 0] } : {})))));
    }
    if (tab === 'miljo') {
      out.push(h('p', { class: 'muted small' }, 'Välj plats. Tid på dygnet, väder och dimma ställer du in till höger när inget är markerat.'));
      out.push(grid(...Object.entries(PRESETS).map(([k, p]) => {
        const b = item(`env:${k}`, p.name, () => (PROPS[p.icon] ? newObj('prop', p.icon, p.name) : newObj('shape', p.icon, p.name, { color: '#ffffff' })));
        const n = b.cloneNode(false) as HTMLButtonElement;
        n.append(...b.childNodes);
        n.draggable = false;
        n.title = p.name;
        n.classList.toggle('active', store.doc.env.preset === k);
        (n.firstElementChild as HTMLElement).style.background = `linear-gradient(${p.sky?.[0] ?? '#8cc3ee'} 0 62%, ${p.water ?? p.ground} 62% 100%)`;
        n.onclick = () => {
          store.edit(() => {
            const e = store.doc.env;
            Object.assign(e, { preset: k, hour: p.hour, hour2: null, fog: p.fog, weather: p.weather ?? 'none', ground: null });
            store.sel = [];
          });
          render();
        };
        return n;
      })));
    }
    if (tab === 'effekter') {
      out.push(h('p', { class: 'muted small' }, 'Effekten börjar där tidslinjen står. Dra i den färgade stapeln på tidslinjen för att ändra när den syns.'));
      out.push(grid(...Object.entries(FX).map(([t, f]) => item(`fx:${t}`, f.name, () => newObj('fx', t, f.name, t === 'explosion' ? { p: [0, 0, 0] } : {})))));
      out.push(h('h3', {}, 'Ljus'), grid(...([['Varmt ljus', '#ffcf8a'], ['Rött ljus', '#ff4a4a'], ['Blått ljus', '#4aa3ff'], ['Grönt ljus', '#59e08a'], ['Rosa ljus', '#ff62c0'], ['Vitt ljus', '#ffffff']] as const).map(([n, c]) =>
        h('button', { class: 'lib-item thumb', onclick: () => api.place(newObj('light', 'point', n, { color: c })) }, h('i', { class: 'glow', style: `--c:${c}` }), h('span', {}, n)))));
    }
    lib.replaceChildren(...out);
  };
  render();
  return { render, show: (t: string) => ((tab = t), render()), get tab() { return tab; } };
}
