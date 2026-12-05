/**
 * Where everything on the deck stands: the walls, the core, and every seat, yours at the back on
 * its step, four at the helm on an arc facing the window, and the banks of terminals round the
 * walls. Numbers and vectors only, no scenery, so it can be tested on its own and read by anything
 * that needs to know where a seat is.
 */
import * as THREE from 'three';
import { CAPTAIN, STEP } from '../../core/view';

/** The walls' apothem and height, and how many there are. */
export const WALLS = 7, R_WALL = 8.4, H_WALL = 4.6;
/** The core: the die, the lanes' source, the holo's table. Between the helm and the window. */
export const CORE = new THREE.Vector3(0, 0, -3.4);
export const CORE_R = 1.6;
/** Where wall `k` faces from: wall 3 is straight ahead (the window), wall 0 behind your right shoulder. */
export const wallAngle = (k: number) => ((2 * k + 1) * Math.PI) / WALLS;
/** How far a chair's console stands in front of it (crew/console.ts builds it there). */
export const CONSOLE_Z = -0.78;

/** The helm: this many chairs on a wide arc in front of you, all facing the core and the window, their consoles making the curve. */
export const HELM_SEATS = 4;
const HELM_R = 4.3, HELM_ANGLES = [-0.3, 0.3, -0.82, 0.82];   // from straight ahead: the pair in front, then the pair further round, well clear of your chair
/** The banks of terminals on the walls, each `n` long, in the order they fill: the walls either side
 * of the window first, then the ones beside you, then the back walls (the door on wall 0 is at
 * 1.4, so that wall has one bank, on its far side). A bank is a wall, where its middle sits along it,
 * and how many terminals it has. */
const BANK_N = 3, BANK_PITCH = 1.25;
const BANKS: [wall: number, x: number][] = [[2, -1.85], [4, 1.85], [1, -1.85], [5, 1.85], [6, 1.85], [0, -1.85], [2, 1.85], [4, -1.85], [1, 1.85], [5, -1.85], [6, -1.85]];   // 1.85 keeps the corner seats of neighbouring walls a metre apart
/** How far someone at a wall terminal floats from the wall. */
const WALL_OUT = 0.8;
/** Every seat the deck has: yours, the helm, and the terminals on the walls. */
export const SEATS = 1 + HELM_SEATS + BANKS.length * BANK_N;

/** A place on the deck: where to be, which way to face, what to look at while working, and whether it's a chair or a terminal on the wall. */
export interface Seat {
  position: THREE.Vector3; yaw: number; kind: 'captain' | 'chair' | 'wall'; look: THREE.Vector3;
  /** For a wall terminal: the bank it's part of (its seats are contiguous, this one `index` along), and where the bank's middle stands on the wall. */
  bank?: { key: string; n: number; index: number; center: THREE.Vector3; pitch: number };
}

/** Where seat `i` is: your chair at the back, raised; four chairs in a row in front of you facing
 * the window, each with a console (the helm); past those, terminals on the walls, like a rack of
 * cards, the crew floating at them and facing the wall, so the deck takes a large crew. */
export function seatAt(i: number): Seat {
  if (i === 0) return { position: new THREE.Vector3(CAPTAIN.x, STEP.h, CAPTAIN.z), yaw: 0, kind: 'captain', look: new THREE.Vector3(0, 2.3, -R_WALL) };
  if (i <= HELM_SEATS) {
    // on the arc, every chair turned to the core and the window ahead
    const t = HELM_ANGLES[i - 1];
    const position = new THREE.Vector3(CAPTAIN.x + Math.sin(t) * HELM_R, 0, CAPTAIN.z - Math.cos(t) * HELM_R);
    const ahead = new THREE.Vector3(0, 0, -R_WALL + 1);   // the window, past the core
    const yaw = Math.atan2(-(ahead.x - position.x), -(ahead.z - position.z));
    return { position, yaw, kind: 'chair', look: new THREE.Vector3(position.x + Math.sin(yaw) * CONSOLE_Z, 0.95, position.z + Math.cos(yaw) * CONSOLE_Z) };
  }
  const k = (i - HELM_SEATS - 1) % (BANKS.length * BANK_N), b = Math.floor(k / BANK_N), index = k % BANK_N;
  const [wall, bx] = BANKS[b];
  const a = wallAngle(wall);
  const x = bx + (index - (BANK_N - 1) / 2) * BANK_PITCH;
  // the wall's centre, then along it (its local +x) and in from it (its local +z)
  const at = (ax: number, d: number) => new THREE.Vector3(Math.sin(a) * R_WALL - Math.cos(a) * ax - Math.sin(a) * d, 0, Math.cos(a) * R_WALL + Math.sin(a) * ax - Math.cos(a) * d);
  const look = at(x, 0.06); look.y = 1.45;
  const position = at(x, WALL_OUT); position.y = 0.32;   // floating up at the screen, not at the floor
  return { position, yaw: a + Math.PI, kind: 'wall', look, bank: { key: `${wall}:${bx}`, n: BANK_N, index, center: at(bx, 0), pitch: BANK_PITCH } };
}

