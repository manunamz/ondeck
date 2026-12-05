// The deck's dressing for a wisp: a Starfleet tunic around the lower half of the body, in the division's color,
// with a black collar and a badge. It's ours (MIT), and fits whichever body is on deck through the body interface.
import * as THREE from 'three';
import type { Body } from './body';
import type { Division } from '../../../../shared/orch';
import type { Era } from '../../../../shared/types';

/** The uniform colors by division, for each era. */
export const UNIFORM: Record<Era, Record<Division, string>> = {
  tng: { command: '#b4252f', ops: '#d9a21b', science: '#2d6fb8' },
  tos: { command: '#d9b84a', ops: '#b22a2a', science: '#3b8fc2' },
};

const RAMP = (() => {
  const t = new THREE.DataTexture(new Uint8Array([100, 100, 100, 255, 190, 190, 190, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
})();
// The wisp's fire is a volume ray-marched on a box round the body, whose faces are nearer the camera than
// the cloth, and three.js draws every opaque mesh before any transparent one: an opaque tunic always
// ends up under the fire. So the cloth goes in the transparent pass, after the fire (which is drawn at
// render order 4 and writes no depth), solid, writing its depth: it covers the fire where it is, and the
// fire still shows above it.
const CLOTH_ORDER = 5;
const mat = (color: string, o: THREE.MeshToonMaterialParameters = {}) => new THREE.MeshToonMaterial({ color, gradientMap: RAMP, transparent: true, opacity: 1, depthWrite: true, ...o });
const lathe = (pts: [number, number][], seg = 48) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(Math.max(0, x), y)), seg);

/**
 * Puts the tunic on. It follows the body it's on (the real shape, from the wisp's surfaceZ) a hair outside the
 * glass, and stops a little under the mouth, so neither a narrow body nor a head tilted down to the console puts
 * the collar over the face.
 */
/** What buildUniform hands back: the tunic, and where the collar runs (to pin rank on). */
export interface Uniform { tunic: THREE.Mesh; collar: { y: number; r: number } }

/** A role's pips, inboard to out: gold dots on the right collar. One for a worker, two for a manager, three for an orchestrator. */
export type Pip = 'gold' | 'black';
export const RANKS: Record<'orchestrator' | 'manager' | 'worker', Pip[]> = { orchestrator: ['gold', 'gold', 'gold'], manager: ['gold', 'gold'], worker: ['gold'] };

export function buildUniform(wisp: Body, color: string, era: Era = 'tng'): Uniform {
  const up = wisp.upper, hy = wisp.anchors.hy, mouth = hy + wisp.anchors.face.my;
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, y = 0) => { const o = new THREE.Mesh(geo, m); o.position.y = y; o.castShadow = true; o.renderOrder = CLOTH_ORDER; up.add(o); return o; };
  const top = wisp.anchors.chin !== undefined ? hy + wisp.anchors.chin - 0.012 : mouth - 0.025;   // under the chin where the body says where that is; else a little under the mouth
  // the body's radius at a height is its depth down the middle (the cross-section is round); the
  // tunic starts where the body has some girth, so it never trails below it
  const depth = (y: number) => Math.max(0, wisp.surfaceZ(0, y - hy));
  // from the waist, on a body with a hem of its own (the ghost: the jacket ends where the skirt begins), else from where the body has girth
  let y0 = wisp.anchors.waist ?? 0.1;
  if (wisp.anchors.waist === undefined) while (y0 < top - 0.05 && depth(y0) < 0.07) y0 += 0.006;
  const prof: [number, number][] = [];
  for (let y = y0; y <= top + 1e-6; y += 0.012) prof.push([depth(y) + 0.012, y]);
  if (wisp.anchors.waist !== undefined) { prof[0][0] += 0.008; prof.splice(1, 0, [prof[0][0], y0 + 0.004]); }   // a hem that stands a little proud of the skirt
  const tunic = add(lathe(prof), mat(color));
  tunic.scale.z = 0.98;
  const last = prof[prof.length - 1];
  const collar = add(new THREE.TorusGeometry(last[0] - 0.004, 0.016, 8, 48), mat('#1a1a1f'), last[1]);
  collar.rotation.x = Math.PI / 2; collar.scale.z = 0.98;
  if (era === 'tng') {
    // TNG: the color sits on the shoulders and the body is black
    const split = y0 + (top - y0) * 0.4;
    const lower = prof.filter(([, y]) => y <= split);
    if (lower.length > 1) add(lathe(lower), mat('#23232a')).scale.z = 0.985;
  }
  // the badge, on the left chest: the deck's own mark, as on its icon. A small dark chip with a silver rim
  // and copper pins, a green ring on it, and the wisp's drop inside, flat to the body
  const by = last[1] - 0.035, z = wisp.surfaceZ(-0.1, by - hy) + 0.022;   // proud of the cloth, which is 0.012 out
  const badge = new THREE.Group(); badge.position.set(-0.1, by, z); up.add(badge);
  badge.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-0.1, -0.1, 0.35).normalize());
  badge.scale.setScalar(1.25);   // readable from your chair
  const order = (o: THREE.Object3D, n: number) => { o.renderOrder = CLOTH_ORDER + n; return o; };
  const rrect = (w: number, h: number, r: number) => { const sh = new THREE.Shape(); sh.moveTo(-w / 2 + r, -h / 2); sh.lineTo(w / 2 - r, -h / 2); sh.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r); sh.lineTo(w / 2, h / 2 - r); sh.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2); sh.lineTo(-w / 2 + r, h / 2); sh.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); sh.lineTo(-w / 2, -h / 2 + r); sh.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2); return sh; };
  badge.add(order(new THREE.Mesh(new THREE.ShapeGeometry(rrect(0.05, 0.05, 0.011), 6), mat('#c9ccd3', { emissive: '#6f7680', emissiveIntensity: 0.25 })), 1));
  const chip = order(new THREE.Mesh(new THREE.ShapeGeometry(rrect(0.044, 0.044, 0.009), 6), mat('#0b1a22')), 2); chip.position.z = 0.001; badge.add(chip);
  const pin = mat('#e0a366', { emissive: '#8a5a2a', emissiveIntensity: 0.3 });
  for (const sx of [-1, 1]) for (const py of [-0.011, 0.011]) { const q = order(new THREE.Mesh(new THREE.ShapeGeometry(rrect(0.009, 0.005, 0.001), 2), pin), 2); q.position.set(sx * 0.0255, py, 0.0012); badge.add(q); }
  const ring = order(new THREE.Mesh(new THREE.RingGeometry(0.0135, 0.016, 28), mat('#5cff8a', { emissive: '#5cff8a', emissiveIntensity: 0.9 })), 3); ring.position.z = 0.002; badge.add(ring);
  const drop = new THREE.Shape();   // the wisp on the icon: a drop that comes to a point
  drop.moveTo(0, 0.0105); drop.bezierCurveTo(-0.003, 0.0045, -0.0075, 0.0025, -0.0075, -0.002); drop.absarc(0, -0.002, 0.0075, Math.PI, Math.PI * 2, false); drop.bezierCurveTo(0.0075, 0.0025, 0.003, 0.0045, 0, 0.0105);
  const wispMark = order(new THREE.Mesh(new THREE.ShapeGeometry(drop, 10), mat('#9fd2ff', { emissive: '#4f9ad0', emissiveIntensity: 0.5 })), 3); wispMark.position.set(0, 0.0005, 0.002); badge.add(wispMark);
  const eye = mat('#10203a');
  for (const ex of [-0.0028, 0.0028]) { const e = order(new THREE.Mesh(new THREE.CircleGeometry(0.0012, 10), eye), 4); e.position.set(ex, -0.001, 0.0025); badge.add(e); }
  return { tunic, collar: { y: last[1], r: last[0] - 0.004 } };
}

/** Rank on the right collar: a row of pips, inboard to out, each a little gold or black disc with a gold rim. Returns the group, to take off again. */
export function buildPips(wisp: Body, collar: { y: number; r: number }, pips: Pip[]) {
  const g = new THREE.Group(); g.name = 'pips'; wisp.upper.add(g);
  const gold = mat('#e8c75a', { emissive: '#a07a1c', emissiveIntensity: 0.5 }), black = mat('#1a1a1f', { emissive: '#000000' });
  pips.forEach((kind, i) => {
    const th = 0.42 + i * 0.13;   // round the collar from the front, on the wearer's right
    const r = collar.r + 0.03;    // proud of the collar's tube (0.016 thick), so they show
    const x = Math.sin(th) * r, zc = Math.cos(th) * r * 0.98;
    const pip = new THREE.Group(); pip.position.set(x, collar.y + 0.006, zc); g.add(pip);
    pip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(x, 0.2, zc).normalize());
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.012, 16), kind === 'gold' ? gold : black); disc.renderOrder = CLOTH_ORDER + 2; pip.add(disc);
    const rim = new THREE.Mesh(new THREE.RingGeometry(0.0095, 0.012, 16), kind === 'gold' ? mat('#8a6a12') : gold); rim.position.z = 0.0005; rim.renderOrder = CLOTH_ORDER + 3; pip.add(rim);
  });
  return g;
}
