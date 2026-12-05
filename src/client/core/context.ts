/**
 * What every part of the deck gets to work with: the scene, the sound and the settings, where
 * you're looking, the room, the hub, and the registries to plug into (see registry.ts). Types
 * only: a feature takes a `Ctx` (`import type { Ctx }`) and never imports main.ts; core/ctx.ts
 * builds the one there is.
 */
import type * as THREE from 'three';
import type { AgentState, AppInfo, Ask, BackendInfo, LogEntry, Orchestrator } from '../../shared/orch';
import type { Quality, Settings } from '../../shared/types';
import type { Audio } from '../sound/audio';
import type { Hooks, Interactions, Keys, Ticks } from './registry';
import type { Rooms } from './rooms';
import type { View } from './view';

/** The title screen, or on deck. */
export type Mode = 'title' | 'play';

/** What changed in Settings (the panel has saved it already). */
export type SettingsChange = 'close' | 'crew' | 'alert' | 'era' | 'theme' | 'quality' | 'audio' | 'display' | 'backend' | 'reset';
export type Changes = { [K in SettingsChange]: string | undefined };

/** What happens on deck that other parts hear about, on `ctx.events`. */
export type DeckEvents = {
  /** The room went up (at boot, and when the graphics change): what stands in it is built again. */
  room: undefined;
  /** You engaged: the title screen is going. */
  start: undefined;
  /** The hub sent everyone, at boot and on reconnect. */
  snapshot: { agents: AgentState[]; backends: BackendInfo[] };
  /** An agent's state changed (or a new one came on deck). */
  agent: AgentState;
  /** An agent left the deck. */
  gone: string;
  /** A line in some agent's log. */
  log: LogEntry;
  /** Someone needs you. */
  ask: { agent: AgentState; ask: Ask };
  /** Which agent the console is on (null: none). */
  select: AgentState | null;
  /** The hub connection came or went. */
  link: boolean;
  /** The apps a session can be handed to arrived from the server. */
  apps: AppInfo[];
};

/** Where a point in the room lands on the screen, in CSS pixels. */
export interface ScreenPoint {
  x: number;
  y: number;
  visible: boolean;
  behind?: boolean;
}

export interface Ctx {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  readonly audio: Audio;
  /** Everything in Settings: one object, edited in place, and written to the browser by save(). */
  readonly settings: Settings;
  save(): void;
  /** The hub: the orchestration API the deck drives. */
  readonly orch: Orchestrator;

  mode(): Mode;
  play(): void;
  time(): number;
  quality(): Quality;
  setQuality(q: Quality): void;

  readonly view: View;
  readonly rooms: Rooms;
  project(v: THREE.Vector3, out?: ScreenPoint): ScreenPoint;
  outline(o: THREE.Object3D): void;

  readonly ticks: Ticks;
  readonly keys: Keys<KeyboardEvent>;
  readonly interactions: Interactions<THREE.Object3D, PointerEvent>;
  readonly changes: Hooks<Changes>;
  readonly events: Hooks<DeckEvents>;
}
