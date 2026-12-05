/**
 * The ghost: the deck's own crew body, for anyone without the wisps (which are the author's, and
 * not in the repo). A bean of a body in the style of Watercooler's coworkers (MIT, ours): a
 * ghost in their colour, a dome over a hem that waves, an opaque core under a see-through shell, big cartoon eyes with lids and
 * brows, a mouth that bends with feeling and moves as they talk, rosy cheeks, stubby arms, and
 * a status light on an antenna. Faces +z. The same face as the wisp wrapper expects, so the
 * crew, the uniform and the holo don't know the difference.
 */
import * as THREE from 'three';
import type { WispLook } from '../../../../shared/types';
import { INK, toon } from '../../../world/toon';
import { clamp, damp } from '../../../world/util';
import type { Body, BodyAnchors, BodyOptions, Mood, WispStatus } from '../wisp/body';

const R = 0.2, HALF = 0.1, MID = 0.33;   // the capsule: radius, half its straight part, its centre's height
const EYE_Y = 0.41, MOUTH_Y = 0.32;   // the face sits high enough that the collar clears an open mouth
export const BEAN_SHAPES: Record<string, { name: string }> = { bean: { name: 'Bean' }, tall: { name: 'Tall' }, round: { name: 'Round' } };
export const BEAN_STATUS: Record<WispStatus, string> = { idle: '#8ecae6', thinking: '#ffd166', working: '#5cff8a', speaking: '#06d6a0', asking: '#ef476f', paused: '#8d99a6', done: '#5cff8a', error: '#ef476f' };
type FaceKey = 'browIn' | 'browOut' | 'browAsym' | 'lidUp' | 'lidLow' | 'smile' | 'open' | 'tilt';
const MOODS: Record<Mood, Partial<Record<FaceKey, number>>> = {
  neutral: {}, happy: { smile: 0.8, lidLow: 0.35, browOut: 0.15 }, curious: { browIn: 0.35, browAsym: 0.5, tilt: 0.2, smile: 0.1 },
  surprised: { browIn: 0.8, browOut: 0.8, lidUp: -0.45, open: 0.55 }, sleepy: { lidUp: 0.75, browOut: -0.25, tilt: 0.3 }, worried: { browIn: 0.95, browOut: -0.4, smile: -0.4, open: 0.08 },
};
const SEG = 14;

/** The ghost's shape: a dome over straight sides, flaring to a hem whose edge waves round in six scallops. */
function ghostShape(r: number, half: number) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI / 2; pts.push(new THREE.Vector2(Math.sin(a) * r, MID + half + Math.cos(a) * r)); }
  pts.push(new THREE.Vector2(r, MID - half), new THREE.Vector2(r * 1.06, MID - half - r * 0.5), new THREE.Vector2(r * 1.02, MID - half - r * 0.72), new THREE.Vector2(r * 0.6, MID - half - r * 0.66), new THREE.Vector2(0, MID - half - r * 0.6));
  pts.reverse();   // bottom to top, so the lathe's faces wind outward and take the light
  const geo = new THREE.LatheGeometry(pts, 36);
  const p = geo.attributes.position as THREE.BufferAttribute, hem = MID - half - r * 0.72, reach = r * 0.55;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), rr = Math.hypot(x, z);
    if (y > hem + reach || rr < r * 0.3) continue;
    const k = 1 - (y - hem) / reach;   // 1 at the edge, 0 where the hem starts
    p.setY(i, y + k * k * 0.045 * (0.5 + 0.5 * Math.sin(6 * Math.atan2(x, z))));
  }
  p.needsUpdate = true; geo.computeVertexNormals();
  return geo;
}
const mouthFor = (ch: string) => (!ch || /\s/.test(ch) ? 0.05 : /[.,!?;:—–-]/.test(ch) ? 0 : 'aá'.includes(ch.toLowerCase()) ? 0.95 : 'oóuú'.includes(ch.toLowerCase()) ? 0.7 : 'eéií'.includes(ch.toLowerCase()) ? 0.6 : 'mbp'.includes(ch.toLowerCase()) ? 0.02 : 0.35);

interface Eye { s: number; socket: THREE.Group; pupil: THREE.Mesh; upper: THREE.Mesh; lowerPivot: THREE.Group; brow: THREE.Group; r: number }

export class Bean implements Body {
  name: string; look: WispLook; status: WispStatus; mood: Mood; ask = ''; typeRate = 18; shown = '';
  readonly root = new THREE.Group();
  upper!: THREE.Group; head!: THREE.Group;
  readonly anchors: BodyAnchors = { hy: EYE_Y, top: MID + HALF + R, face: { ex: 0.075, ey: 0, my: MOUTH_Y - EYE_Y }, hand: [0.27, 0.3], neck: [0.25, 0.25], waist: MID - HALF - 0.04, chin: MOUTH_Y - 0.058 - EYE_Y };   // a 6 cm jacket under the chin, as Data wore it
  private readonly onBuild?: (b: Body) => void;
  private t = Math.random() * 100;
  private face: Record<FaceKey, number> = { browIn: 0, browOut: 0, browAsym: 0, lidUp: 0, lidLow: 0, smile: 0.05, open: 0, tilt: 0 };
  private tmp: Mood | null = null; private tmpUntil = 0;
  private lines: string[] = []; private lineI = 0; private charT = 0; private talk = 0; private talkTarget = 0;
  private saccade = new THREE.Vector2(); private nextSaccade = 0; private blinkT = 0; private nextBlink = 2; private hopT = -1; private waveT = -1;
  private body!: THREE.Group; private eyes: Eye[] = []; private mouth!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private blush: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>[] = [];
  private bulb!: THREE.MeshToonMaterial; private bulbMesh!: THREE.Mesh; private arms: Record<number, THREE.Group> = {}; private hem: THREE.Mesh[] = [];
  private readonly invQ = new THREE.Quaternion();

  constructor({ name = 'Ghost', look = {}, status = 'idle', mood = 'neutral', onBuild }: BodyOptions = {}) {
    this.name = name; this.look = look as WispLook; this.status = status; this.mood = mood; this.onBuild = onBuild;
    this.build();
  }

  build() {
    for (const c of [...this.root.children]) this.root.remove(c);
    const L = this.look;
    // a ghost: the body is see-through, with a little light of its own; the lids and arms stay solid so the face reads
    const colour = new THREE.Color(L.body || '#9fd2ff');
    const skin = toon(colour, { transparent: true, opacity: 0.5, depthWrite: false, emissive: colour.clone().multiplyScalar(0.25) });
    const solid = toon(colour), ink = toon(INK), white = toon('#ffffff');
    // one body for every shape: tall and round are a stretch of it, so the uniform fits all three the same
    const tall = L.shape === 'tall' ? 1.15 : 1, round = L.shape === 'round' ? 1.12 : 1;
    const sc = new THREE.Group(); sc.scale.set((L.build || 1) * round, (L.height || 1) * tall, (L.build || 1) * round); this.root.add(sc);
    const body = (this.body = new THREE.Group()); sc.add(body);
    const upper = (this.upper = new THREE.Group()); body.add(upper);
    const head = (this.head = new THREE.Group()); head.position.y = EYE_Y; upper.add(head);
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, parent: THREE.Object3D = upper) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
    // the body: a dome, straight sides, and a hem that waves, cut into the shape itself. An opaque core
    // carries the colour and keeps the face from showing through from behind; a see-through shell a
    // hair outside it gives the ghost its glow and its edge
    const shape = ghostShape(R, HALF);
    const core = add(shape, solid, 0, MID * 0.07, 0); core.scale.setScalar(0.93); core.userData.wispBody = true;   // scaled about the body's middle
    const shell = add(shape, skin, 0, 0, 0); shell.renderOrder = 2; shell.userData.wispBody = true;
    this.hem = [shell];
    // eyes: whites set into the bean, pupils that look about, lids and brows
    this.eyes = [];
    const er = 0.055 * ({ round: 1, big: 1.18, small: 0.84, sleepy: 1 } as Record<string, number>)[L.eyes || 'round'];
    for (const s of [-1, 1]) {
      const socket = new THREE.Group(); socket.position.set(s * 0.075, 0, R - 0.012); head.add(socket);   // on the surface
      const flat = new THREE.Group(); flat.scale.z = 0.6; socket.add(flat);
      add(new THREE.SphereGeometry(er, 18, 14), white, 0, 0, 0, flat);
      const lidUpper = add(new THREE.SphereGeometry(er * 1.12, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), solid, 0, 0, 0, flat);
      const lowerPivot = new THREE.Group(); flat.add(lowerPivot);
      const lidLower = add(new THREE.SphereGeometry(er * 1.1, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), solid, 0, 0, 0, lowerPivot); lidLower.rotation.x = Math.PI;
      const pupil = add(new THREE.SphereGeometry(er * 0.5, 12, 10), ink, 0, 0, er * 0.5, socket); pupil.scale.z = 0.3;
      const glint = add(new THREE.SphereGeometry(er * 0.14, 8, 6), white, er * 0.18, er * 0.2, er * 0.45, pupil); glint.userData.noOutline = true;
      const brow = new THREE.Group(); brow.position.set(s * 0.078, 0.085, R - 0.01); brow.rotation.x = -0.45; head.add(brow);
      add(new THREE.CapsuleGeometry(0.011, 0.045, 4, 8), ink, 0, 0, 0, brow).rotation.z = Math.PI / 2;
      this.eyes.push({ s, socket, pupil, upper: lidUpper, lowerPivot, brow, r: er });
    }
    if (L.glasses) for (const s of [-1, 1]) { const rim = add(new THREE.TorusGeometry(er * 1.25, 0.006, 6, 20), ink, s * 0.075, 0, R + 0.01, head); rim.userData.noOutline = true; }
    // the mouth: a strip whose edges bend with smile and open
    const mg = new THREE.Group(); mg.position.set(0, MOUTH_Y - EYE_Y, R + 0.006); mg.scale.setScalar(1.6); head.add(mg);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEG + 1) * 2 * 3), 3));
    const idx: number[] = []; for (let i = 0; i < SEG; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } geo.setIndex(idx);
    this.mouth = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x3a1a24, side: THREE.DoubleSide })); this.mouth.frustumCulled = false; mg.add(this.mouth);
    this.blush = [-1, 1].map((s) => { const c = new THREE.Mesh(new THREE.CircleGeometry(0.03, 20), new THREE.MeshBasicMaterial({ color: 0xff9f9f, transparent: true, opacity: 0.35, depthWrite: false })); c.position.set(s * 0.125, -0.06, R - 0.02); c.rotation.y = s * 0.72; head.add(c); return c; });
    // the antenna and its light
    add(new THREE.CylinderGeometry(0.01, 0.01, 0.14, 6), ink, 0, MID + HALF + R + 0.02, 0);
    this.bulb = toon(BEAN_STATUS.idle, { emissive: new THREE.Color(BEAN_STATUS.idle).multiplyScalar(0.6) });
    this.bulbMesh = add(new THREE.SphereGeometry(0.04, 12, 10), this.bulb, 0, MID + HALF + R + 0.1, 0); this.bulbMesh.userData.noOutline = true;
    // arms, stubby, at the shoulders
    this.arms = {};
    for (const s of [-1, 1]) { const sh = new THREE.Group(); sh.position.set(s * (R + 0.01), MID + 0.04, 0.02); upper.add(sh); add(new THREE.CapsuleGeometry(0.035, 0.1, 4, 8), solid, 0, -0.08, 0, sh); sh.rotation.set(-0.3, 0, s * 0.35); this.arms[s] = sh; }
    this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.receiveShadow = false; });
    this.onBuild?.(this);
    this.setStatus(this.status, true);
  }

  setLook(look: Partial<WispLook>) { Object.assign(this.look, look); this.build(); }
  setStatus(s: WispStatus, force = false) {
    if (s === this.status && !force) return;
    this.status = s;
    const c = new THREE.Color(BEAN_STATUS[s] || BEAN_STATUS.idle);
    this.bulb.color.copy(c); this.bulb.emissive.copy(c).multiplyScalar(0.6);
    if (s === 'done') this.react('happy', 4); else if (s === 'error') this.react('worried', 6); else if (s === 'asking') this.react('curious', 3);
  }
  setMood(m: Mood) { this.mood = m; }
  react(mood: Mood, secs = 3) { this.tmp = mood; this.tmpUntil = this.t + secs; if (mood === 'surprised' || mood === 'happy') this.hopT = 0; }
  say(lines: string | string[]) { this.lines = Array.isArray(lines) ? lines : [lines]; this.lineI = 0; this.charT = 0; this.shown = ''; }
  hop() { this.hopT = 0; }
  wave() { this.waveT = 0; }
  /** The ghost's front surface at (x, y), y from the eyes: the dome, the straight sides, the flare of the skirt. For the uniform. */
  surfaceZ(x: number, y: number) {
    const r = R, half = HALF, yy = y + EYE_Y - MID;
    let radius: number;
    if (yy > half) { const d = yy - half; radius = d < r ? Math.sqrt(r * r - d * d) : 0; }
    else if (yy >= -half) radius = r;
    else { const d = -half - yy; radius = d < r * 0.5 ? r * (1 + 0.06 * d / (r * 0.5)) : d < r * 0.72 ? r * 1.06 - (d - r * 0.5) * 0.18 : 0; }
    const rr = radius * radius - x * x;
    return rr > 0 ? Math.sqrt(rr) : 0;
  }
  headWorld(v = new THREE.Vector3()) { return this.head.localToWorld(v.set(0, 0, R)); }
  topWorld(v = new THREE.Vector3()) { return this.bulbMesh.getWorldPosition(v).add(new THREE.Vector3(0, 0.1, 0)); }
  dispose() { this.root.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : []; for (const x of mats) x.dispose(); }); }

  update(dt: number, lookAt: THREE.Vector3 | null, _camera: THREE.Camera) {
    this.t += dt; const t = this.t, f = this.face;
    // the line typing out, the mouth with it
    if (this.status === 'speaking' && this.lines.length) {
      const line = this.lines[this.lineI % this.lines.length];
      if (this.charT < line.length) { this.charT += dt * this.typeRate; const i = Math.min(line.length - 1, Math.floor(this.charT)); this.shown = line.slice(0, i + 1); this.talkTarget = mouthFor(line[i]); } else { this.shown = line; this.talkTarget = 0; }
    } else this.talkTarget = 0;
    // the face: mood, a passing reaction, and what the status adds
    const key = this.tmpUntil > t ? this.tmp! : this.mood;
    const tg: Partial<Record<FaceKey, number>> = { ...MOODS[key] };
    if (this.status === 'thinking' || this.status === 'working') { tg.browAsym = (tg.browAsym || 0) + 0.5; tg.smile = (tg.smile || 0) - 0.1; }
    if (this.status === 'asking') { tg.tilt = (tg.tilt || 0) + 0.4; tg.browIn = (tg.browIn || 0) + 0.3; }
    if (key === 'sleepy') tg.open = Math.pow(Math.max(0, Math.sin(t * 0.45)), 12) * 0.6;
    const sleepyEyes = this.look.eyes === 'sleepy' ? 0.36 : 0;
    for (const k of Object.keys(f) as FaceKey[]) f[k] = damp(f[k], (tg[k] || 0) + (k === 'lidUp' ? sleepyEyes : 0) + (k === 'smile' ? 0.05 : 0), 7, dt);
    const pulse = this.status === 'thinking' || this.status === 'working' ? 0.5 + Math.sin(t * 6) * 0.35 : this.status === 'speaking' ? 0.6 + this.talk * 0.4 : this.status === 'asking' || this.status === 'error' ? (Math.sin(t * 4) > 0 ? 1 : 0.3) : 0.6;
    this.bulb.emissive.copy(this.bulb.color).multiplyScalar(pulse);
    // the body: a float, a breath, a hop with news, a wave of the arm
    let hop = 0;
    if (this.hopT >= 0) { this.hopT += dt; const k = this.hopT / 0.42; hop = k < 1 ? Math.sin(k * Math.PI) * 0.09 : 0; if (this.hopT > 0.9) this.hopT = -1; }
    const breathe = 1 + (Math.sin(t * 1.6) * 0.5 + 0.5) * 0.015 + (f.open > 0.4 ? 0.03 : 0) + hop * 0.4;
    this.upper.scale.set(1 / Math.sqrt(breathe), breathe, 1 / Math.sqrt(breathe));
    this.body.position.y = hop + Math.sin(t * 1.7) * 0.02 + (this.status === 'speaking' ? Math.abs(Math.sin(t * 7.5)) * 0.01 * (0.4 + this.talk) : 0);
    this.body.rotation.z = damp(this.body.rotation.z, -f.tilt * 0.2 + Math.sin(t * 0.37) * 0.02, 5, dt);
    for (const h of this.hem) h.scale.y = 1 + Math.sin(t * 2.2) * 0.012;   // the hem's sway
    if (this.waveT >= 0) { this.waveT += dt; if (this.waveT > 1.6) this.waveT = -1; }
    const wave = this.waveT >= 0 ? Math.sin(this.waveT * Math.PI * 4) * 0.4 : 0;
    const talking = this.status === 'speaking' ? Math.sin(t * 2.6) * 0.25 : 0;
    this.arms[1].rotation.set(damp(this.arms[1].rotation.x, this.waveT >= 0 ? -2.6 : -0.3 + talking, 8, dt), 0, 0.35 + wave);
    this.arms[-1].rotation.set(damp(this.arms[-1].rotation.x, -0.3 - talking * 0.5, 8, dt), 0, -0.35);
    // the gaze: the body turns part way, the pupils do the rest
    this.nextSaccade -= dt;
    if (this.nextSaccade <= 0) { this.saccade.set((Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.05); this.nextSaccade = 0.4 + Math.random() * 1.8; }
    this.root.getWorldQuaternion(this.invQ).invert();
    const d = (lookAt ? lookAt.clone() : this.headWorld().add(new THREE.Vector3(0, 0, 2))).sub(this.headWorld()).applyQuaternion(this.invQ);
    let yaw = Math.atan2(d.x, d.z), pitch = -Math.atan2(d.y, Math.hypot(d.x, d.z));
    if (this.status === 'thinking') { pitch -= 0.35; yaw += 0.3; }
    yaw = clamp(yaw, -1.2, 1.2); pitch = clamp(pitch, -0.6, 0.6);
    this.body.rotation.y = damp(this.body.rotation.y, yaw * 0.55 + Math.sin(t * 0.5) * 0.03, 5, dt);
    this.body.rotation.x = damp(this.body.rotation.x, pitch * 0.15, 5, dt);
    const eyeYaw = clamp(yaw - this.body.rotation.y, -0.6, 0.6) + this.saccade.x, eyePitch = clamp(pitch - this.body.rotation.x, -0.5, 0.5) + this.saccade.y;
    this.nextBlink -= dt;
    if (this.nextBlink <= 0) { this.blinkT = 0.14; this.nextBlink = 1.8 + Math.random() * 4; }
    this.blinkT = Math.max(0, this.blinkT - dt);
    const blink = this.blinkT > 0 ? Math.sin((this.blinkT / 0.14) * Math.PI) : 0;
    for (const e of this.eyes) {
      e.pupil.position.x = Math.sin(eyeYaw) * e.r * 0.5; e.pupil.position.y = -Math.sin(eyePitch) * e.r * 0.5;
      const edge = clamp(0.95 - clamp(f.lidUp, -0.6, 1) * 0.8 - Math.max(0, eyePitch) * 0.5, -1.2, 1.35);
      e.upper.rotation.x = -(edge + (-1.65 - edge) * blink);
      e.lowerPivot.rotation.x = 1.3 - clamp(f.lidLow, 0, 1) * 0.6 - blink * 0.25;
      const asym = f.browAsym * (e.s > 0 ? 1 : -1), inner = f.browIn + asym * 0.6, outer = f.browOut + asym * 0.6;
      e.brow.position.y = 0.085 + (inner + outer) * 0.5 * 0.03; e.brow.rotation.z = e.s * (outer - inner) * 0.32;
    }
    this.talk = damp(this.talk, this.talkTarget, 28, dt);
    const open = clamp(Math.max(f.open, this.talk * 0.85 + f.open * 0.3), 0, 1), smile = clamp(f.smile, -1, 1), width = 0.024 + Math.max(0, smile) * 0.004;
    const p = this.mouth.geometry.attributes.position.array as Float32Array;
    for (let i = 0; i <= SEG; i++) { const u = (i / SEG) * 2 - 1, corner = u * u, depth = Math.pow(Math.max(0, 1 - u * u), 0.75); const yTop = smile * 0.011 * corner + open * 0.002 * (1 - corner); p[i * 6] = u * width; p[i * 6 + 1] = yTop; p[i * 6 + 2] = -corner * 0.004; p[i * 6 + 3] = u * width; p[i * 6 + 4] = yTop - 0.003 - open * 0.03 * depth; p[i * 6 + 5] = -corner * 0.004; }
    this.mouth.geometry.attributes.position.needsUpdate = true;
    for (const b of this.blush) b.material.opacity = 0.3 + (key === 'happy' || key === 'surprised' ? 0.3 : 0);
  }
}
