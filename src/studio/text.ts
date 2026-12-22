/** Text i 3D-scenen: skrivs på en genomskinlig yta som syns från båda håll. */
import * as THREE from 'three';
import type { Obj } from './types';

export function textMesh(o: Obj): THREE.Mesh {
  const lines = (o.text?.trim() || 'Text').split('\n').slice(0, 6);
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  const font = '800 120px system-ui, "Segoe UI", Roboto, sans-serif';
  g.font = font;
  const w = Math.min(4000, Math.ceil(Math.max(...lines.map((l) => g.measureText(l).width))) + 50);
  c.width = Math.max(60, w);
  c.height = lines.length * 140 + 40;
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  lines.forEach((l, i) => {
    const y = 90 + i * 140;
    if (o.color2) {
      g.strokeStyle = o.color2;
      g.lineWidth = 18;
      g.strokeText(l, c.width / 2, y);
    }
    g.fillStyle = o.color;
    g.fillText(l, c.width / 2, y);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, opacity: o.opacity, alphaTest: 0.02 });
  if (o.mat === 'lyser') m.color.setScalar(1.6);
  m.userData.op = o.opacity;
  const h = c.height / 280;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry((c.width / c.height) * h, h).translate(0, h / 2, 0), m);
  mesh.renderOrder = 4;
  return mesh;
}
