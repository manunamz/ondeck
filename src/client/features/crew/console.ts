// The consoles the crew work at: one in front of each chair. Built like a GPU board: a curved desk
// that is a small PCB (green soldermask, traces, silkscreen labels, SMD parts around the screen), on
// a heat-sink pedestal of stacked fins, with a ribbon cable running from under the desk to the lane
// in the floor. The Starfleet half is the screen: a tilted panel laid out LCARS-style with the
// agent's name, status, tool and progress, an LCARS strip along the desk's front edge, and a lamp
// in the status color. The screen's bezel is a chip package, dark with copper pins along its foot.
import * as THREE from 'three';
import { rbox } from '../../world/util';
import type { AgentState } from '../../../shared/orch';
import { STATUS_WORD } from '../../../shared/orch';
import { deskTex, ribbonTex, screenCanvas } from '../../world/deck/textures';
import { noOutline, toToon } from '../../world/toon';

export interface Console {
  group: THREE.Group; canvas: HTMLCanvasElement; texture: THREE.CanvasTexture; lamp: THREE.MeshStandardMaterial;
  /** A bank's fan over this place: its lit ring (the agent's status colour) and the rotor to spin. */
  ring?: THREE.MeshStandardMaterial; rotor?: THREE.Group;
  /** A bank's pane: the meshes that are this place's, to mark with its seat for clicks. */
  marks?: THREE.Object3D[];
}

/** Where the console stands, in front of its chair (chair space, the chair faces -z). */
import { CONSOLE_Z } from '../../world/deck/room';
export { CONSOLE_Z };

const LCARS = { orange: '#d9a521', peach: '#e8c35a', lilac: '#3ec9b0', blue: '#4f7dff', bg: '#05090c', green: '#5cff8a', dim: '#1f7a45', red: '#ff4f4f', amber: '#ffb347', sky: '#4fc3ff', ink: '#dff5ea' };
const STATUS_COLOR: Record<string, string> = { idle: LCARS.sky, thinking: LCARS.amber, working: LCARS.green, speaking: LCARS.green, asking: LCARS.red, paused: '#8d99a6', done: LCARS.sky, error: LCARS.red };
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';

let mats: Record<'desk' | 'rim' | 'pin' | 'dark' | 'fin' | 'orange' | 'smd' | 'ribbon' | 'can', THREE.MeshStandardMaterial> | null = null;

export function buildConsole(): Console {
  if (!mats) {
    const desk = new THREE.MeshStandardMaterial({ map: deskTex(), roughness: 0.5, metalness: 0.1 });
    const ribbon = new THREE.MeshStandardMaterial({ map: ribbonTex(), roughness: 0.6, metalness: 0.3 });
    ribbon.map!.wrapS = ribbon.map!.wrapT = THREE.RepeatWrapping; ribbon.map!.repeat.set(1, 6);
    mats = {
      desk,
      rim: new THREE.MeshStandardMaterial({ color: '#3f9460', roughness: 0.4, metalness: 0.2 }),
      pin: new THREE.MeshStandardMaterial({ color: '#e0a366', roughness: 0.3, metalness: 0.85 }),
      dark: new THREE.MeshStandardMaterial({ color: '#102018', roughness: 0.6, metalness: 0.3 }),
      fin: new THREE.MeshStandardMaterial({ color: '#c9d0d6', roughness: 0.35, metalness: 0.8 }),
      orange: new THREE.MeshStandardMaterial({ color: '#c99a1e', roughness: 0.8 }),   // the lip: the strip's dark yellow
      smd: new THREE.MeshStandardMaterial({ color: '#1a1f22', roughness: 0.6, metalness: 0.3 }),
      ribbon,
      can: new THREE.MeshStandardMaterial({ color: '#10243a', roughness: 0.45, metalness: 0.3 }),
    };
  }
  const group = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = group) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
  const Z = CONSOLE_Z;

  // the pedestal: a heat sink, a stack of fins on a dark base, a copper post up the middle
  add(new THREE.CylinderGeometry(0.22, 0.26, 0.04, 24), mats.dark, 0, 0.02, Z);
  for (let i = 0; i < 9; i++) add(rbox(0.34, 0.02, 0.34, 0.008), mats.fin, 0, 0.08 + i * 0.07, Z).rotation.y = Math.PI / 4;
  add(new THREE.CylinderGeometry(0.05, 0.05, 0.78, 12), mats.pin, 0, 0.39, Z);   // up into the desk
  // the desk: an arc of board, the LCARS strip along its front edge in the texture, a lit rim, an orange lip
  const desk = add(new THREE.CylinderGeometry(0.64, 0.6, 0.06, 36, 1, false, Math.PI * 0.68, Math.PI * 0.64), mats.desk, 0, 0.76, Z + 0.42);
  desk.scale.z = 0.7;
  const rim = add(new THREE.CylinderGeometry(0.645, 0.645, 0.008, 36, 1, false, Math.PI * 0.68, Math.PI * 0.64), mats.rim, 0, 0.79, Z + 0.42);
  rim.scale.z = 0.7;
  const bar = add(new THREE.TorusGeometry(0.64, 0.018, 8, 36, Math.PI * 0.64), mats.orange, 0, 0.775, Z + 0.42);
  bar.rotation.x = Math.PI / 2; bar.rotation.z = Math.PI * 0.68 + Math.PI; bar.scale.set(1, 0.7, 1);
  // parts on the board: SMD packages and two small capacitors, either side of the screen
  for (const [x, z, w] of [[-0.42, 0.2, 0.08], [-0.36, 0.32, 0.06], [0.44, 0.22, 0.08], [0.38, 0.34, 0.06], [-0.26, 0.42, 0.05], [0.28, 0.44, 0.05]] as const) {
    add(rbox(w, 0.02, 0.04, 0.005), mats.smd, x, 0.8, Z + z);
    for (const s of [-1, 1]) add(rbox(0.012, 0.018, 0.04, 0.003), mats.fin, x + s * (w / 2 + 0.004), 0.8, Z + z);
  }
  for (const x of [-0.46, 0.47]) { add(new THREE.CylinderGeometry(0.025, 0.025, 0.06, 12), mats.can, x, 0.82, Z + 0.3); add(new THREE.CylinderGeometry(0.022, 0.022, 0.004, 12), mats.fin, x, 0.852, Z + 0.3); }
  // the screen: a chip package, tilted to the chair, copper pins along its foot, the canvas on its face
  const { canvas, texture } = screenCanvas(320, 140);
  const tilt = new THREE.Group(); tilt.position.set(0, 0.88, Z - 0.08); tilt.rotation.x = -0.75; group.add(tilt);
  const bezel = new THREE.Mesh(rbox(0.8, 0.38, 0.05, 0.016), mats.dark); bezel.castShadow = true; tilt.add(bezel);
  const edge = new THREE.Mesh(rbox(0.82, 0.4, 0.012, 0.005), mats.rim); edge.position.z = -0.02; tilt.add(edge);
  for (let i = -7; i <= 7; i++) { const p = new THREE.Mesh(rbox(0.02, 0.06, 0.02, 0.005), mats.pin); p.position.set(i * 0.05, -0.2, 0); tilt.add(p); }
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.31), new THREE.MeshBasicMaterial({ map: texture }));
  face.position.z = 0.026; noOutline(face); tilt.add(face);
  // the ribbon cable: from under the desk, behind the pedestal, down to the floor
  const cable = add(rbox(0.14, 0.01, 0.9, 0.004), mats.ribbon, 0, 0.36, Z - 0.3);
  cable.rotation.x = -1.0;   // top end at the connector, bottom end at the floor
  add(rbox(0.16, 0.04, 0.1, 0.008), mats.dark, 0, 0.74, Z - 0.05);
  // the lamp, at the right corner of the desk
  const lamp = new THREE.MeshStandardMaterial({ color: '#113322', emissive: LCARS.sky, emissiveIntensity: 0.8, roughness: 0.5 });
  noOutline(add(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 12), lamp, 0.44, 0.81, Z + 0.14));   // on the board, by its edge
  return { group, canvas, texture, lamp };
}

/**
 * A bank of terminals on the wall, for the crew past the helm: one long graphics card standing on
 * its edge, screen side out, with places for `n` crew a `pitch` apart. One long rectangle: the dark
 * backplate with the green board showing at its edges, copper fingers along the whole foot, a
 * cooler shroud along the top with a fan per place, one screen band in one chip package with a
 * pane per place, and one keyboard shelf under it. Faces -z like the chair console; the crew float
 * in front, one to a pane.
 */
/** A fan blade for the banks' coolers: swept, pitched a little, lying in the fan's plane (x out from the hub, the fan facing +z). */
let bladeGeo: THREE.BufferGeometry | null = null;
function fanBlade() {
  if (bladeGeo) return bladeGeo;
  const sh = new THREE.Shape();
  sh.moveTo(0.04, -0.008); sh.quadraticCurveTo(0.09, -0.045, 0.135, -0.03); sh.quadraticCurveTo(0.14, -0.005, 0.12, 0.016); sh.quadraticCurveTo(0.085, 0.01, 0.04, 0.009); sh.closePath();   // narrow enough that the gaps between blades show
  bladeGeo = new THREE.ExtrudeGeometry(sh, { depth: 0.006, bevelEnabled: false });
  bladeGeo.rotateX(0.35);   // pitched about its root, so the blades overlap like a fan's
  return bladeGeo;
}

export function buildWallBank(n: number, pitch: number): Console[] {
  buildConsole();   // the materials
  const m = mats!;
  const group = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = group) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
  const W = n * pitch + 0.1, SW = n * pitch - 0.1;   // the card, and the screen band along it
  // the card: one long board, one long backplate over it
  add(rbox(W, 1.16, 0.04, 0.01), m.desk, 0, 1.47, -0.02);
  add(rbox(W - 0.06, 1.1, 0.05, 0.02), m.dark, 0, 1.47, 0.02);
  // copper fingers along the whole foot, the card's edge connector, on a lit rail
  for (let x = -W / 2 + 0.14; x <= W / 2 - 0.14; x += 0.05) add(rbox(0.024, 0.07, 0.02, 0.004), m.pin, x, 0.9, 0.0);
  add(rbox(W - 0.12, 0.03, 0.06, 0.008), m.rim, 0, 0.885, 0.0);
  // the cooler along the top: one shroud, and in it a fan for every place, the kind on a graphics
  // card: a dark well, nine swept blades overlapping round a hub, a ring round the opening
  add(rbox(W - 0.16, 0.36, 0.08, 0.02), m.smd, 0, 1.86, 0.05);
  const bladeGeo = fanBlade();
  const rings: { ring: THREE.MeshStandardMaterial; rotor: THREE.Group }[] = [];
  for (let k = 0; k < n; k++) {
    const x = (k - (n - 1) / 2) * pitch;
    const well = add(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 32), m.dark, x, 1.86, 0.085); well.rotation.x = Math.PI / 2; well.castShadow = false;
    const rotor = new THREE.Group(); rotor.position.set(x, 1.86, 0.1); rotor.rotation.z = k * 0.4; group.add(rotor);
    for (let b = 0; b < 7; b++) { const blade = new THREE.Mesh(bladeGeo, m.fin); blade.rotation.z = (b / 7) * Math.PI * 2; blade.castShadow = false; rotor.add(blade); }   // light blades in a dark well, so the fan reads
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.035, 20), m.dark); hub.rotation.x = Math.PI / 2; rotor.add(hub);
    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.004, 16), m.pin); badge.rotation.x = Math.PI / 2; badge.position.z = 0.019; rotor.add(badge);
    // the LED ring round the opening, lit the colour of whoever's at this place, like the rig fan overhead
    const ringMat = new THREE.MeshStandardMaterial({ color: '#163a2a', emissive: LCARS.sky, emissiveIntensity: 1.2, roughness: 0.5 });
    const ring = add(new THREE.TorusGeometry(0.15, 0.016, 8, 40), ringMat, x, 1.86, 0.105); ring.castShadow = false; noOutline(ring);
    rings.push({ ring: ringMat, rotor });
  }
  // one screen band the length of the card, in one chip package: a pane per place, flush, thin dividers between
  const band = new THREE.Group(); band.position.set(0, 1.44, 0.08); band.rotation.x = 0.1; group.add(band);
  const bezel = new THREE.Mesh(rbox(SW + 0.1, 0.42, 0.05, 0.016), m.dark); bezel.castShadow = true; band.add(bezel);
  const edge = new THREE.Mesh(rbox(SW + 0.12, 0.44, 0.012, 0.005), m.rim); edge.position.z = -0.02; band.add(edge);
  for (let x = -SW / 2 + 0.05; x <= SW / 2; x += 0.05) { const p = new THREE.Mesh(rbox(0.02, 0.06, 0.02, 0.005), m.pin); p.position.set(x, -0.22, 0); band.add(p); }
  for (let k = 1; k < n; k++) { const d = new THREE.Mesh(rbox(0.02, 0.34, 0.03, 0.004), m.rim); d.position.set((k - n / 2) * pitch, 0, 0.02); band.add(d); }
  // one keyboard shelf the length of the band, keys for every place; the lamps in a row along its lip
  add(rbox(SW + 0.1, 0.03, 0.24, 0.008), m.dark, 0, 1.12, 0.14);
  const out: Console[] = [];
  for (let k = 0; k < n; k++) {
    const x = (k - (n - 1) / 2) * pitch;
    const { canvas, texture } = screenCanvas(320, 140);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(pitch - 0.1, 0.33), new THREE.MeshBasicMaterial({ map: texture }));
    face.position.set(x, 0, 0.026); noOutline(face); band.add(face);
    const keys = add(rbox(pitch - 0.3, 0.012, 0.14, 0.004), m.smd, x, 1.14, 0.15);
    const lamp = new THREE.MeshStandardMaterial({ color: '#113322', emissive: LCARS.sky, emissiveIntensity: 0.8, roughness: 0.5 });
    noOutline(add(new THREE.CylinderGeometry(0.022, 0.022, 0.035, 12), lamp, x + pitch / 2 - 0.12, 1.15, 0.22));
    out.push({ group, canvas, texture, lamp, ...rings[k], marks: [face, keys] });
  }
  return out;
}

const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const pill = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill(); };

/** What the console shows: the agent's panel, or standby for an empty chair. */
export function drawConsole(c: Console, a: AgentState | null, t: number) {
  const g = c.canvas.getContext('2d')!, w = c.canvas.width, h = c.canvas.height;
  g.fillStyle = LCARS.bg; g.fillRect(0, 0, w, h);
  // the LCARS frame: an elbow top-left, a column of blocks down the left, a header bar across
  const col = 46;
  g.fillStyle = LCARS.orange; g.beginPath(); g.roundRect(0, 0, 120, 18, [9, 0, 0, 0]); g.fill(); g.fillRect(0, 10, col, 30);
  pill(g, 0, 44, col, 22, LCARS.lilac); pill(g, 0, 70, col, 34, LCARS.blue); pill(g, 0, 108, col, 32, LCARS.peach);
  g.fillStyle = LCARS.orange; g.fillRect(128, 0, 110, 18); g.fillStyle = LCARS.lilac; g.fillRect(244, 0, w - 244, 18);
  g.font = `700 11px ${MONO}`; g.fillStyle = LCARS.bg; g.textBaseline = 'middle'; g.textAlign = 'right';
  g.fillText(a ? `${a.division}`.toUpperCase() : 'STANDBY', 234, 9); g.fillText(a ? String(a.turns || 0).padStart(3, '0') : '000', w - 6, 9); g.textAlign = 'left';
  const color = a ? STATUS_COLOR[a.status] || LCARS.green : LCARS.dim;
  // the console is toonified once built, which swaps its materials for copies: tint the copies that render
  const lamp = toToon(c.lamp) as THREE.MeshStandardMaterial | THREE.MeshToonMaterial, ring = c.ring && (toToon(c.ring) as THREE.MeshStandardMaterial | THREE.MeshToonMaterial);
  lamp.emissive.set(color); lamp.emissiveIntensity = a && (a.status === 'asking' || a.status === 'error') ? (Math.sin(t * 5) > 0 ? 1.4 : 0.3) : 0.8;
  if (ring) { ring.emissive.set(color); ring.color.copy(ring.emissive).multiplyScalar(0.25); ring.emissiveIntensity = !a ? 0.35 : a.status === 'asking' || a.status === 'error' ? (Math.sin(t * 5) > 0 ? 1.6 : 0.4) : a.status === 'working' || a.status === 'thinking' ? 1.1 + Math.sin(t * 3) * 0.3 : 0.9; }
  if (!a) {
    g.fillStyle = LCARS.dim; g.font = `600 14px ${MONO}`; g.fillText('NO ONE AT THIS STATION', col + 12, 48);
    g.fillStyle = LCARS.green; g.font = `500 12px ${MONO}`; g.fillText('take the chair to engage', col + 12, 68);
    g.strokeStyle = 'rgba(92,255,138,0.18)'; g.lineWidth = 1;
    for (let i = 0; i < 6; i++) { const y = 90 + i * 8; g.beginPath(); g.moveTo(col + 12, y); g.lineTo(col + 60 + ((i * 37) % 120), y); g.lineTo(col + 70 + ((i * 37) % 120), y + 6); g.stroke(); }
    c.texture.needsUpdate = true;
    return;
  }
  // the panel: name, status, what they're on, a progress bar, the token count
  const x = col + 12;
  g.fillStyle = LCARS.ink; g.font = `700 17px ${MONO}`; g.fillText(short(a.name, 16), x, 34);
  g.fillStyle = color; g.font = `700 12px ${MONO}`; g.fillText((STATUS_WORD[a.status] || a.status).toUpperCase(), x, 54);
  g.fillStyle = LCARS.green; g.font = `500 12px ${MONO}`;
  const doing = a.ask ? `? ${a.ask.text}` : a.status === 'working' && a.tool ? `⚙ ${a.tool}` : a.status === 'speaking' || a.status === 'done' ? a.lastSaid || a.outcome || a.task : a.task;
  g.fillText(short(doing, 30), x, 72);
  const live = a.status !== 'done' && a.status !== 'error' && a.status !== 'paused';
  const n = 10, filled = a.status === 'done' ? n : Math.min(n - 1, a.turns || 0), bw = (w - x - 12) / n;
  for (let i = 0; i < n; i++) { g.fillStyle = i < filled ? color : i === filled && live ? (Math.sin(t * 4) > 0 ? color : '#12261a') : '#12261a'; g.fillRect(x + i * bw, 88, bw - 3, 12); }
  g.fillStyle = LCARS.dim; g.font = `600 11px ${MONO}`;
  const tk = a.usage.input + a.usage.output;
  g.fillText(`${tk > 999 ? `${(tk / 1e3).toFixed(1)}k` : tk} tok${a.usage.cost ? ` · $${a.usage.cost.toFixed(2)}` : ''}${a.children.length ? ` · ${a.children.length} sub` : ''}`, x, 118);
  g.fillStyle = color; g.fillRect(x, 128, 60 + Math.sin(t * 2) * 20, 3);
  c.texture.needsUpdate = true;
}
