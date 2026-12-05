/**
 * The deck's saved settings (localStorage `ondeck.settings.v1`) and the look of a crew member.
 * Types only, no DOM, no three.js.
 */
import type { Division, Authorization } from './orch.js';

export type Quality = 'low' | 'medium' | 'high';
/** The deck's lighting: calm, caution, or red alert. `auto` follows the crew (red when someone errors or needs you). */
export type Alert = 'green' | 'yellow' | 'red' | 'auto';
export type Era = 'tng' | 'tos';
export type Theme = 'system' | 'dark' | 'light';

/** What a wisp looks like; every field is optional in what you pick, the name's seed fills the rest. */
export interface WispLook {
  shape: string;
  body: string;
  garment: string;
  eyes: string;
  light: string;
  hat: string;
  neck: string;
  carry: string;
  feet: string;
  glasses: boolean;
  height: number;
  build: number;
  division?: Division;
}

export interface AudioSettings {
  master: number;
  sfx: number;
  ambience: number;
  music: number;
  muted?: boolean;
}

export interface Settings {
  version: 1;
  /** Engaged once, engaged from now on (Settings → Deck turns it off; ?title brings the title back). */
  autoEngage: boolean;
  alert: Alert;
  era: Era;
  theme: Theme;
  quality: Quality;
  audio: AudioSettings;
  showThoughts: boolean;
  /** The crew's looks, by name, laid over the seed. */
  crew: Record<string, Partial<WispLook>>;
  /** The runner new agents go on, and what they get. */
  backend: string;
  cwd: string;
  model: string;
  authorization: Authorization;
  /** The scripted crew's speed, 1 to 8. */
  mockSpeed: number;
  /** The last few tasks, for the engage box. */
  recentTasks: string[];
  /** Folders engaged in lately, newest first. */
  recentFolders: string[];
  /** Apps kept off the console's toolbar, by id. */
  hiddenApps: string[];
  /** Each new crew member gets a GitButler worktree on a branch of their own. */
  gitbutler: boolean;
  /** Which side the console (the menu) slides in from. */
  menuSide: 'right' | 'left';
  /** Which crew: the wisps when they're here (auto), or the deck's own ghosts regardless. */
  crewBody: 'auto' | 'ghost';
}
