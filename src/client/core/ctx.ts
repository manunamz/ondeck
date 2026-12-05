/**
 * Builds the context every part of the deck plugs into (see context.ts), and the deck's own state
 * behind it: the title screen or play, and the clock.
 */
import type { Orchestrator } from '../../shared/orch';
import type { Settings } from '../../shared/types';
import { saveSettings } from '../settings';
import { Audio } from '../sound/audio';
import type { Ctx, Mode } from './context';
import type { Parts } from './parts';
import { Hooks, Interactions, Keys, Ticks } from './registry';
import type { Stage } from './scene';

export interface CoreState {
  mode: Mode;
  t: number;
}

export function createCtx(settings: Settings, parts: Parts, orch: Orchestrator): { ctx: Ctx; core: CoreState } {
  const core: CoreState = { mode: 'title', t: 0 };
  const audio = new Audio();
  audio.configure(settings.audio);
  const stage = (): Stage => parts.stage;
  const ctx: Ctx = {
    get scene() { return stage().scene; },
    get camera() { return stage().camera; },
    get renderer() { return stage().renderer; },
    get canvas() { return stage().canvas; },
    audio,
    settings,
    save: () => saveSettings(settings),
    orch,
    mode: () => core.mode,
    play: () => { core.mode = 'play'; },
    time: () => core.t,
    quality: () => stage().quality,
    setQuality: (q) => stage().setQuality(q),
    get view() { return parts.view; },
    get rooms() { return parts.rooms; },
    project: (v, out) => stage().project(v, out),
    outline: (o) => stage().outline(o),
    ticks: new Ticks(),
    keys: new Keys<KeyboardEvent>(),
    interactions: new Interactions(),
    changes: new Hooks(),
    events: new Hooks(),
  };
  ctx.changes.on('audio', () => audio.configure(settings.audio));
  return { ctx, core };
}
