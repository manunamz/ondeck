// Canvas art for the deck: the circuit board floor and the glow map that runs current along its
// traces, the etched silicon of the walls, the wood panelling under it (the ops room's), the
// chairs' glyph pads and a blank screen. All procedural, nothing loaded, drawn clean: traces on a
// grid, in straight runs and 45° jogs, the way a board is routed.
import * as THREE from 'three';
import { canvasTexture, rng } from '../util';

export type Route = { pts: [number, number][]; len: number; phase: number; bright: boolean };

/** The board's routes, on a grid, the same for the floor art and the glow map. */
export function routes(seed = 11, size = 1024, cell = 32, count = 70): Route[] {
  const r = rng(seed);
  const out: Route[] = [];
  const taken = new Set<string>();
  for (let i = 0; i < count; i++) {
    let x = Math.floor(r() * (size / cell)) * cell, y = Math.floor(r() * (size / cell)) * cell;
    const pts: [number, number][] = [[x, y]];
    let dir = Math.floor(r() * 4) * (Math.PI / 2), len = 0;
    const n = 2 + Math.floor(r() * 4);
    for (let k = 0; k < n; k++) {
      // straight runs, with a 45° jog between them
      const run = cell * (2 + Math.floor(r() * 5));
      if (k) { dir += (r() < 0.5 ? 1 : -1) * Math.PI / 4; const jx = x + Math.round(Math.cos(dir)) * cell, jy = y + Math.round(Math.sin(dir)) * cell; pts.push([jx, jy]); len += Math.hypot(jx - x, jy - y); x = jx; y = jy; dir = Math.round(dir / (Math.PI / 2)) * (Math.PI / 2); }
      const nx = x + Math.round(Math.cos(dir)) * run, ny = y + Math.round(Math.sin(dir)) * run;
      if (nx < cell || ny < cell || nx > size - cell || ny > size - cell) break;
      const key = `${nx},${ny}`; if (taken.has(key)) break; taken.add(key);
      pts.push([nx, ny]); len += Math.hypot(nx - x, ny - y); x = nx; y = ny;
    }
    if (pts.length > 1) out.push({ pts, len, phase: r(), bright: r() < 0.3 });
  }
  return out;
}

/** The floor: green soldermask, copper traces and pads, a few chips, seen from a millimetre up. */
export function pcbTex(size = 1024) {
  return canvasTexture(size, size, (g, w, h) => {
    const r = rng(5);
    g.fillStyle = '#0c2e1e'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120, 220, 160, 0.07)'; g.lineWidth = 1;
    for (let i = 0; i <= 32; i++) { const p = (i / 32) * w + 0.5; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.moveTo(0, p); g.lineTo(w, p); g.stroke(); }
    // chips: flat dark packages with pins
    for (let i = 0; i < 9; i++) {
      const cw = 64 + Math.floor(r() * 3) * 32, ch = 64 + Math.floor(r() * 3) * 32, x = Math.floor(r() * (w - cw) / 32) * 32, y = Math.floor(r() * (h - ch) / 32) * 32;
      g.fillStyle = '#0a1a14'; g.fillRect(x, y, cw, ch);
      g.strokeStyle = 'rgba(150, 230, 190, 0.35)'; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, cw - 2, ch - 2);
      g.fillStyle = '#d9a26a';
      for (let p = 8; p < cw - 6; p += 12) { g.fillRect(x + p, y - 6, 5, 6); g.fillRect(x + p, y + ch, 5, 6); }
      g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.arc(x + 9, y + 9, 3, 0, Math.PI * 2); g.fill();
    }
    g.lineCap = 'butt'; g.lineJoin = 'miter';
    for (const t of routes(11, size)) {
      g.strokeStyle = t.bright ? 'rgba(222, 160, 90, 0.75)' : 'rgba(90, 170, 120, 0.55)'; g.lineWidth = t.bright ? 5 : 4;
      g.beginPath(); g.moveTo(...t.pts[0]); for (const p of t.pts.slice(1)) g.lineTo(...p); g.stroke();
      for (const p of [t.pts[0], t.pts[t.pts.length - 1]]) { g.fillStyle = t.bright ? '#e0a76a' : '#9fc9b0'; g.beginPath(); g.arc(p[0], p[1], 6, 0, Math.PI * 2); g.fill(); g.fillStyle = '#0c2e1e'; g.beginPath(); g.arc(p[0], p[1], 2.5, 0, Math.PI * 2); g.fill(); }
    }
  }, { repeat: [1, 1] });
}

/** The glow map over the floor: red = a trace, green = how far along it, blue = its phase; the
 * circuit shader runs the current along from that (world/deck/circuit.ts). */
export function circuitTex(size = 1024, seed = 11, count = 70) {
  const t = canvasTexture(size, size, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.lineCap = 'butt'; g.lineJoin = 'miter';
    for (const t of routes(seed, size, 32, count)) {
      const b = Math.round(t.phase * 255);
      let at = 0;
      for (let i = 1; i < t.pts.length; i++) {
        const [x0, y0] = t.pts[i - 1], [x1, y1] = t.pts[i], seg = Math.hypot(x1 - x0, y1 - y0);
        const grad = g.createLinearGradient(x0, y0, x1, y1);
        grad.addColorStop(0, `rgb(255, ${Math.round((at / t.len) * 255)}, ${b})`); grad.addColorStop(1, `rgb(255, ${Math.round(((at + seg) / t.len) * 255)}, ${b})`);
        g.strokeStyle = grad; g.lineWidth = t.bright ? 5 : 4;
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
        at += seg;
      }
      for (const [k, p] of [t.pts[0], t.pts[t.pts.length - 1]].entries()) { g.fillStyle = `rgb(255, ${k ? 255 : 0}, ${b})`; g.beginPath(); g.arc(p[0], p[1], 6, 0, Math.PI * 2); g.fill(); }
    }
  }, { repeat: [1, 1], srgb: false, mipmaps: false });
  t.minFilter = t.magFilter = THREE.LinearFilter;
  return t;
}

/** A lane's glow map: one straight trace along x, for the strips that run from the core to the chairs. */
export function laneTex() {
  const t = canvasTexture(256, 8, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, 0); grad.addColorStop(0, 'rgb(255,0,128)'); grad.addColorStop(1, 'rgb(255,255,128)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  }, { repeat: [1, 1], srgb: false, mipmaps: false });
  t.minFilter = t.magFilter = THREE.LinearFilter;
  return t;
}

/** A wall slab: a silicon die's surface, etched in large clean blocks and buses, green under glass. */
export function dieTex(seed = 3, size = 512) {
  return canvasTexture(size, size, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#0e1d19'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      const bw = 32 + Math.floor(r() * 5) * 32, bh = 32 + Math.floor(r() * 5) * 32, x = Math.floor(r() * (w - bw) / 16) * 16, y = Math.floor(r() * (h - bh) / 16) * 16;
      g.fillStyle = `rgba(${30 + r() * 30}, ${90 + r() * 60}, ${70 + r() * 40}, ${0.14 + r() * 0.18})`;
      g.fillRect(x, y, bw, bh);
      g.strokeStyle = 'rgba(120, 220, 170, 0.22)'; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, bw - 1, bh - 1);
      if (r() < 0.5) { g.strokeStyle = 'rgba(120, 220, 170, 0.09)'; for (let k = 6; k < bh; k += 6) { g.beginPath(); g.moveTo(x + 4, y + k); g.lineTo(x + bw - 4, y + k); g.stroke(); } }
    }
    for (let i = 0; i < 10; i++) {
      const vertical = r() < 0.5, p = Math.floor(r() * w / 16) * 16, n = 2 + Math.floor(r() * 4), from = Math.floor(r() * w * 0.5 / 16) * 16, len = w * (0.3 + r() * 0.6);
      g.strokeStyle = 'rgba(150, 240, 190, 0.26)'; g.lineWidth = 1.5;
      for (let k = 0; k < n; k++) { g.beginPath(); if (vertical) { g.moveTo(p + k * 5, from); g.lineTo(p + k * 5, from + len); } else { g.moveTo(from, p + k * 5); g.lineTo(from + len, p + k * 5); } g.stroke(); }
    }
    const sh = g.createLinearGradient(0, 0, w, h); sh.addColorStop(0, 'rgba(255,255,255,0.07)'); sh.addColorStop(0.5, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.22)');
    g.fillStyle = sh; g.fillRect(0, 0, w, h);
  }, { repeat: [1, 1] });
}

/** The wainscot: the ops room's wood panelling, warm and plain, a seam every panel. */
export function woodTex(size = 512) {
  return canvasTexture(size, size / 2, (g, w, h) => {
    const r = rng(23);
    g.fillStyle = '#6a4428'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '40, 24, 12' : '150, 100, 60'}, ${0.08 + r() * 0.1})`; const x = r() * w; g.fillRect(x, 0, 1 + r() * 3, h); }
    g.fillStyle = 'rgba(0,0,0,0.35)'; for (let x = 0; x < w; x += w / 4) g.fillRect(x, 0, 3, h);
    g.fillStyle = 'rgba(255,220,180,0.12)'; for (let x = 3; x < w; x += w / 4) g.fillRect(x, 0, 1, h);
  }, { repeat: [1, 1] });
}

/** A console's desk top: a small board, green soldermask with a few traces, pads and silkscreen labels. */
export function deskTex() {
  return canvasTexture(512, 256, (g, w, h) => {
    const r = rng(41);
    g.fillStyle = '#1b5a38'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120, 220, 160, 0.08)'; g.lineWidth = 1;
    for (let i = 0; i <= 16; i++) { const p = (i / 16) * w + 0.5; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.stroke(); if (i <= 8) { const q = (i / 8) * h + 0.5; g.beginPath(); g.moveTo(0, q); g.lineTo(w, q); g.stroke(); } }
    g.lineCap = 'butt'; g.lineJoin = 'miter';
    for (const t of routes(41, 512, 32, 18)) {
      if (t.pts.some((p) => p[1] > h - 16)) continue;
      g.strokeStyle = t.bright ? 'rgba(222, 160, 90, 0.8)' : 'rgba(140, 200, 160, 0.5)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(...t.pts[0]); for (const p of t.pts.slice(1)) g.lineTo(...p); g.stroke();
      for (const p of [t.pts[0], t.pts[t.pts.length - 1]]) { g.fillStyle = '#e0a76a'; g.beginPath(); g.arc(p[0], p[1], 4, 0, Math.PI * 2); g.fill(); g.fillStyle = '#1b5a38'; g.beginPath(); g.arc(p[0], p[1], 1.5, 0, Math.PI * 2); g.fill(); }
    }
    // silkscreen: reference designators and an outline or two
    g.fillStyle = 'rgba(240, 245, 240, 0.8)'; g.font = '700 11px ui-monospace, Menlo, monospace';
    for (const [x, y, t] of [[20, 24, 'U1'], [430, 30, 'J3'], [60, 220, 'C12'], [300, 200, 'R7'], [380, 120, 'Q2']] as const) g.fillText(t, x, y);
    g.strokeStyle = 'rgba(240, 245, 240, 0.5)'; g.lineWidth = 1.5; g.strokeRect(40, 40, 70, 46); g.strokeRect(300, 150, 40, 24);
    // the LCARS strip along the front edge (the top of the texture is the desk's far edge)
    const blocks: [number, string][] = [[70, '#d9a521'], [40, '#3ec9b0'], [120, '#4f7dff'], [50, '#e8c35a'], [90, '#d9a521'], [60, '#3ec9b0'], [82, '#4f7dff']];
    let x = 0; for (const [bw, c] of blocks) { g.fillStyle = c; g.beginPath(); g.roundRect(x + 2, h - 14, bw - 4, 12, 6); g.fill(); x += bw; }
    g.fillStyle = '#05090c'; g.font = '700 9px ui-monospace, Menlo, monospace'; g.fillText('47-2919', 8, h - 5); g.fillText('OPS', 226, h - 5);
  }, { repeat: [1, 1] });
}

/** A ribbon cable: copper conductors side by side in a translucent jacket. */
export function ribbonTex() {
  return canvasTexture(64, 16, (g, w, h) => {
    g.fillStyle = '#2b3a33'; g.fillRect(0, 0, w, h);
    for (let x = 2; x < w; x += 8) { g.fillStyle = '#d9a26a'; g.fillRect(x, 0, 4, h); }
  }, { repeat: [1, 1] });
}

/** The pad on a chair's arm: the Cybersyn glyph buttons, in orange on white. */
export function padTex() {
  return canvasTexture(256, 128, (g, w, h) => {
    g.fillStyle = '#f4efe6'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e8d9c4'; g.fillRect(0, 0, w, 6);
    const o = '#ff5a1f';
    const at = (i: number, j: number) => [26 + i * 44, 34 + j * 44] as const;
    const glyphs: ((x: number, y: number) => void)[] = [
      (x, y) => { g.beginPath(); g.arc(x, y, 12, 0, Math.PI * 2); g.fill(); },
      (x, y) => g.fillRect(x - 11, y - 11, 22, 22),
      (x, y) => { g.beginPath(); g.moveTo(x, y - 13); g.lineTo(x + 13, y + 10); g.lineTo(x - 13, y + 10); g.closePath(); g.fill(); },
      (x, y) => { g.beginPath(); g.moveTo(x - 13, y - 10); g.lineTo(x + 13, y - 10); g.lineTo(x, y + 13); g.closePath(); g.fill(); },
      (x, y) => { g.beginPath(); g.moveTo(x, y - 13); g.lineTo(x + 13, y); g.lineTo(x, y + 13); g.lineTo(x - 13, y); g.closePath(); g.fill(); },
      (x, y) => { g.beginPath(); g.arc(x, y, 12, Math.PI, 0); g.closePath(); g.fill(); },
      (x, y) => g.fillRect(x - 13, y - 5, 26, 10),
      (x, y) => { g.beginPath(); g.moveTo(x - 12, y + 10); g.lineTo(x + 12, y + 10); g.lineTo(x + 4, y - 12); g.lineTo(x - 4, y - 12); g.closePath(); g.fill(); },
      (x, y) => { g.beginPath(); g.arc(x, y, 12, 0, Math.PI * 2); g.fill(); g.fillStyle = '#f4efe6'; g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); g.fillStyle = o; },
      (x, y) => { g.beginPath(); g.arc(x - 6, y, 7, 0, Math.PI * 2); g.arc(x + 6, y, 7, 0, Math.PI * 2); g.fill(); },
    ];
    g.fillStyle = o;
    glyphs.forEach((d, k) => { const [x, y] = at(k % 5, Math.floor(k / 5)); d(x, y); });
  });
}

/** A screen's canvas, ready to draw on, and its texture. */
export function screenCanvas(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#05090c'; g.fillRect(0, 0, w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  return { canvas, texture };
}

/** A soft round glow for sprites. */
export function glowTex() {
  return canvasTexture(128, 128, (g, w) => {
    const grad = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    grad.addColorStop(0, 'rgba(255,255,255,0.9)'); grad.addColorStop(0.4, 'rgba(255,255,255,0.3)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, w);
  }, { mipmaps: false });
}
