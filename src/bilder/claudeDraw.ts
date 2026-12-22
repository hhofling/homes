/**
 * Claude ritar förslaget. Claude kan inte måla om ett foto, men kan rita en teckning (SVG)
 * ovanpå bilden eller rita om hela bilden som en enkel modell/skiss. Används där Claude
 * finns (Claude-versionen av Bildbiblioteket) – ingen extra nyckel behövs.
 */

export type DrawMode = 'overlay' | 'model';

export function buildDrawPrompt(o: { wish: string; width: number; height: number; mode: DrawMode; hasSketch: boolean; refCount: number; fromScratch?: boolean }): string {
  const { width: W, height: H } = o;
  const lines: string[] = [];
  let n = 1;
  lines.push(
    o.fromScratch
      ? `You are helping a homeowner visualise a home or garden idea. Image ${n} (${W}×${H} px) is a rough sketch or collage they made.`
      : `You are helping a homeowner who is planning changes to their house, rooms or garden. Image ${n} (${W}×${H} px) is a picture of the place as it is today.`,
  );
  if (o.hasSketch) {
    n++;
    lines.push(
      `Image ${n} is the same picture with the homeowner's own rough sketch, arrows and notes on top, showing what they want and where. A semi-transparent pink/magenta painted area (if any) marks where the change should be. Use it as a guide for placement, size and shape.`,
    );
  }
  if (o.refCount > 0) lines.push(`The last ${o.refCount === 1 ? 'image is a reference picture' : `${o.refCount} images are reference pictures`} showing the style, materials or things the homeowner wants.`);
  lines.push(`The homeowner's request (in Swedish): """${o.wish.trim()}"""`);
  if (o.mode === 'overlay') {
    lines.push(
      `Draw the proposed change as an SVG drawing that will be laid exactly on top of image 1. Use viewBox="0 0 ${W} ${H}" so your coordinates are the pixels of image 1.`,
      'Draw it like a skilled architect\'s coloured perspective sketch: follow the perspective, vanishing lines and scale of the photo, put it exactly where it belongs (where the homeowner sketched or marked), use realistic colours for the materials (wood, glass, roof sheet, plaster, plants…), mostly opaque fills (fill-opacity 0.85–1) so it covers what it replaces, clear dark outlines (stroke-width 2–4), simple shading on the sides away from the light, and details such as window frames, glazing bars, railings, boards or roof edges. Glass can be light blue-grey with fill-opacity 0.5.',
      'Leave everything else transparent – do not draw a background, do not copy the existing photo, and do not draw the homeowner\'s sketch lines, arrows, pink marks or notes.',
    );
  } else {
    lines.push(
      `Redraw the whole scene WITH the requested change as an SVG illustration, like a clean architectural model or illustrated sketch, with viewBox="0 0 ${W} ${H}" and the same viewpoint, framing and layout as image 1.`,
      'Start with a full background (sky, ground, walls or floor as in the picture), then draw the existing buildings, rooms, objects and plants in simplified form with realistic flat colours and soft shading, and the requested change clearly and in detail. Keep proportions and placement faithful to the photo so the homeowner recognises their own place.',
    );
  }
  lines.push(
    'Technical rules: return ONE complete <svg xmlns="http://www.w3.org/2000/svg" ...> element using only shapes (path, polygon, polyline, rect, circle, ellipse, line, g, linearGradient, text). No <image>, no scripts, no external links, no CSS @import. Keep it under about 300 elements and round coordinates to whole pixels.',
    'After the closing </svg>, write one short line in Swedish starting with "Beskrivning:" that says what you drew (materials, colours, size).',
  );
  return lines.join('\n\n');
}

/** Plockar ut SVG-teckningen och beskrivningen ur Claudes svar och gör den säker att rita. */
export function extractSvg(text: string, width: number, height: number): { svg: string; description: string } {
  const start = text.search(/<svg[\s>]/i);
  const end = text.toLowerCase().lastIndexOf('</svg>');
  if (start < 0 || end < start) throw new Error('Claude svarade utan någon teckning. Försök igen, gärna med en tydligare beskrivning.');
  let svg = text.slice(start, end + 6);
  const after = text.slice(end + 6);
  const description = (after.match(/Beskrivning:\s*([^\n]+)/i)?.[1] ?? '').trim();
  // Ta bort sådant som inte behövs i en teckning (bilden ritas ändå som en fristående bild utan skript)
  svg = svg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<image\b[^>]*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*')/gi, '')
    .replace(/@import[^;]*;/gi, '');
  // Rätt storlek och namnrymd
  svg = svg.replace(/<svg\b([^>]*)>/i, (_m, attrs: string) => {
    let a = attrs.replace(/\s(width|height)\s*=\s*("[^"]*"|'[^']*')/gi, '');
    if (!/xmlns\s*=/.test(a)) a = ` xmlns="http://www.w3.org/2000/svg"${a}`;
    if (!/viewBox\s*=/i.test(a)) a += ` viewBox="0 0 ${width} ${height}"`;
    if (!/preserveAspectRatio/i.test(a)) a += ' preserveAspectRatio="none"';
    return `<svg${a} width="${width}" height="${height}">`;
  });
  return { svg, description };
}

/** Ritar teckningen ovanpå bilden (eller på vitt) i full storlek. */
export async function composeSuggestion(base: HTMLCanvasElement, svg: string, mode: DrawMode): Promise<HTMLCanvasElement> {
  const c = document.createElement('canvas');
  c.width = base.width;
  c.height = base.height;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  if (mode === 'overlay') ctx.drawImage(base, 0, 0);
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error('Claudes teckning gick inte att rita. Försök igen.'));
      img.src = url;
    });
    ctx.drawImage(img, 0, 0, c.width, c.height);
  } finally {
    URL.revokeObjectURL(url);
  }
  return c;
}
