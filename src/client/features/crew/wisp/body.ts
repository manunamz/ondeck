/**
 * What a crew body is, whichever one is on deck: the face the crew, the holo and the uniform are
 * written against. The wisps (vendor/wisp, the author's, not in the repo) and the deck's own
 * ghosts (crew/bean) both answer to it.
 */
import type * as THREE from 'three';
import type { WispLook } from '../../../../shared/types';

export type WispStatus = 'idle' | 'thinking' | 'working' | 'speaking' | 'asking' | 'paused' | 'done' | 'error';
export type Mood = 'neutral' | 'happy' | 'curious' | 'surprised' | 'sleepy' | 'worried';

/** Where things sit on the body, in the root's units: the eyes' height (hy) and the face about it. */
export interface BodyAnchors {
  hy: number; top: number; face: { ex: number; ey: number; my: number; [key: string]: number }; hand: [number, number]; neck: [number, number];
  /** Where clothes should end at the bottom, on a body with a hem of its own (the ghost's skirt); left out, they run as far down as the body has girth. */
  waist?: number;
  /** The lowest point of the face, from the eyes (below the mouth, open): clothes stop under it. Left out, a little under the mouth. */
  chin?: number;
}

export interface BodyOptions {
  name?: string; look?: Partial<WispLook>; status?: WispStatus; mood?: Mood; lines?: string[]; ask?: string;
  /** Called after every build, to add the host's own dressing to `upper`. */
  onBuild?: (body: Body) => void;
}

export interface Body {
  name: string; look: WispLook; status: WispStatus; mood: Mood; ask: string;
  /** Characters typed per second while speaking. */
  typeRate: number;
  /** What's been typed of the current line so far. */
  readonly shown: string;
  readonly root: THREE.Group;
  /** The part that breathes and sways: dressing goes here. */
  readonly upper: THREE.Group;
  readonly head: THREE.Group;
  readonly anchors: BodyAnchors;
  build(): void;
  setLook(look: Partial<WispLook>): void;
  setStatus(s: WispStatus, force?: boolean): void;
  setMood(m: Mood): void;
  react(mood: Mood, secs?: number): void;
  say(lines: string | string[]): void;
  hop(): void;
  wave(): void;
  /** Front surface depth at (x, y), y from the eyes: for fitting clothes to this body. */
  surfaceZ(x: number, y: number): number;
  headWorld(v?: THREE.Vector3): THREE.Vector3;
  topWorld(v?: THREE.Vector3): THREE.Vector3;
  update(dt: number, lookAt: THREE.Vector3 | null, camera: THREE.Camera): void;
  dispose(): void;
}

/** The vendored wisp module, when it's there. */
export interface WispModule {
  Wisp: new (opts?: BodyOptions) => Body;
  SHAPES: Record<string, { name: string }>;
  STATUS: Record<WispStatus, string>;
}
