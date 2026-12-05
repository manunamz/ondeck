/**
 * Where you are and where you're looking. On the title screen the camera circles the deck; once
 * you engage it sits in the captain's chair, turns as you drag or press the arrow keys, zooms with
 * the wheel, and drifts toward whoever's reporting (`focus`) while you leave it alone. W/A/S/D (or
 * the thumbstick on a phone) walk you around the deck; H, or your own chair, sits you back down.
 */
import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../world/util';
import type { Ctx } from './context';
import type { Stage } from './scene';

/** Eye height standing on the floor. */
export const EYE = 1.42;
/** The captain's chair: center-back, on a raised step, facing the window. */
export const CAPTAIN = new THREE.Vector3(0, 0, 3.2);
export const STEP = { r: 1.25, h: 0.32 };
/** Where you sit: eye height over the captain's chair, a little back in the seat. */
export const PLAYER = new THREE.Vector3(CAPTAIN.x, EYE + STEP.h, CAPTAIN.z + 0.15);
/** How far from the middle you can walk (inside the walls, with room for the fins). */
export const WALK_R = 7.3;

export interface Obstacle { x: number; z: number; r: number }

const typingIn = (e: Event) => (e.target as Element).closest?.('input, textarea, select, [contenteditable]');
const WALK_KEYS: Record<string, [number, number]> = { w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0], W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0] };

export class View {
  yaw = 0;
  pitch = -0.1;
  yawT = 0;
  pitchT = -0.1;
  fovT = 58;
  lastInput = -10;
  focus: THREE.Vector3 | null = null;
  /** Where you stand (eye level), and where you're headed. */
  readonly pos = PLAYER.clone();
  /** Things you walk around: the core, the chairs. */
  obstacles: Obstacle[] = [];
  /** The thumbstick's push, -1..1 each way. */
  stick = { x: 0, y: 0 };
  private readonly held = new Set<string>();
  private readonly feet = new THREE.Vector3(CAPTAIN.x, 0, CAPTAIN.z + 0.15);

  constructor(private readonly ctx: Ctx, private readonly stage: Stage) {
    ctx.camera.position.copy(PLAYER);
  }

  /** Whether you're up and about, rather than in your chair. */
  get walking() { return this.feet.distanceTo(new THREE.Vector3(CAPTAIN.x, 0, CAPTAIN.z + 0.15)) > 0.2; }

  /** Back to the captain's chair. */
  home() {
    this.feet.set(CAPTAIN.x, 0, CAPTAIN.z + 0.15);
    this.lastInput = this.ctx.time();
  }

  lookAtPoint(p: THREE.Vector3, strength = 1) {
    const d = new THREE.Vector3().subVectors(p, this.pos);
    const yaw = Math.atan2(-d.x, -d.z);
    const pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
    // the shortest way round
    let dy = yaw - this.yawT; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.yawT += dy * strength;
    this.pitchT = clamp(this.pitchT + (pitch - this.pitchT) * strength, -0.6, 0.5);
  }

  drag(dx: number, dy: number) {
    const k = 0.0042 * (this.ctx.camera.fov / 58);
    this.yawT -= dx * k;
    this.pitchT = clamp(this.pitchT - dy * k, -0.75, 0.6);
    this.lastInput = this.ctx.time();
  }

  zoom(deltaY: number) {
    this.fovT = clamp(this.fovT + deltaY * 0.03, 28, 78);
    this.lastInput = this.ctx.time();
  }

  key(e: KeyboardEvent) {
    const k = 0.12, t = this.ctx.time();
    if (e.key === 'ArrowLeft') { this.yawT += k; this.lastInput = t; }
    if (e.key === 'ArrowRight') { this.yawT -= k; this.lastInput = t; }
    if (e.key === 'ArrowUp') { this.pitchT = clamp(this.pitchT + k * 0.7, -0.75, 0.6); this.lastInput = t; }
    if (e.key === 'ArrowDown') { this.pitchT = clamp(this.pitchT - k * 0.7, -0.75, 0.6); this.lastInput = t; }
    if (e.key in WALK_KEYS) { this.held.add(e.key.toLowerCase()); this.lastInput = t; }
    if (e.key === 'h' || e.key === 'H') this.home();
  }

  keyUp(e: KeyboardEvent) { this.held.delete(e.key.toLowerCase()); }
  /** Every key let go (the window lost focus). */
  release() { this.held.clear(); }

  /** A step of `dt` in the direction you're pushing, kept inside the walls and out of the furniture. */
  private walk(dt: number) {
    let x = this.stick.x, y = this.stick.y;
    for (const k of this.held) { const [dx, dy] = WALK_KEYS[k]; x += dx; y += dy; }
    const len = Math.hypot(x, y);
    if (len < 0.05) return;
    if (len > 1) { x /= len; y /= len; }
    const speed = 2.2 * dt;
    // forward is where you're looking (on the floor)
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    // right is forward turned a quarter clockwise, seen from above
    const rx = -fz, rz = fx;
    const nx = this.feet.x + (fx * -y + rx * x) * speed, nz = this.feet.z + (fz * -y + rz * x) * speed;
    const p = new THREE.Vector3(nx, 0, nz);
    const d = Math.hypot(p.x, p.z);
    if (d > WALK_R) p.multiplyScalar(WALK_R / d);
    for (const o of this.obstacles) {
      const ox = p.x - o.x, oz = p.z - o.z, od = Math.hypot(ox, oz);
      if (od < o.r && od > 1e-4) { p.x = o.x + (ox / od) * o.r; p.z = o.z + (oz / od) * o.r; }
    }
    this.feet.copy(p);
    this.lastInput = this.ctx.time();
  }

  update(dt: number, t: number) {
    const camera = this.ctx.camera;
    const playing = this.ctx.mode() === 'play';
    if (!playing) {
      const a = t * 0.05 + 0.4;
      const orbit = new THREE.Vector3(Math.sin(a) * 5.6, 3.7 + Math.sin(t * 0.17) * 0.2, Math.cos(a) * 5.6);
      camera.position.lerp(orbit, 1 - Math.exp(-dt * 2));
      camera.lookAt(0, 0.6, 0);
      this.held.clear();
    } else {
      this.walk(dt);
      if (this.focus && t - this.lastInput > 4) this.lookAtPoint(this.focus, dt * 0.9);
      this.yaw = damp(this.yaw, this.yawT, 7, dt);
      this.pitch = damp(this.pitch, this.pitchT, 7, dt);
      // eye height: standing, or seated on the step when you're home
      const onStep = smoothstep(STEP.r + 0.4, STEP.r - 0.2, Math.hypot(this.feet.x - CAPTAIN.x, this.feet.z - CAPTAIN.z));
      const eye = EYE + STEP.h * onStep;
      const bob = Math.sin(t * 1.3) * 0.003;
      this.pos.set(this.feet.x, eye, this.feet.z);
      camera.position.lerp(new THREE.Vector3(this.pos.x, this.pos.y + bob, this.pos.z), 1 - Math.exp(-dt * 6));
      const target = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
      camera.quaternion.slerp(target, 1 - Math.exp(-dt * (camera.position.distanceTo(this.pos) > 0.3 ? 2.5 : 30)));
    }
    const fov = (playing ? this.fovT : 58) + (this.stage.fovBase - 58);
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = damp(camera.fov, fov, 6, dt); camera.updateProjectionMatrix(); }
  }
}

export function installView(ctx: Ctx, stage: Stage): View {
  const view = new View(ctx, stage);
  ctx.ticks.add('camera', ({ dt, t }) => view.update(dt, t));
  ctx.keys.add('look', (e) => {
    if (ctx.mode() === 'play' && !typingIn(e)) view.key(e);
    return false;
  });
  ctx.keys.onUp((e) => view.keyUp(e));
  window.addEventListener('blur', () => view.release());
  return view;
}
