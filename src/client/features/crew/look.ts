// What a crew member looks like: a wisp look from the seed of their name, with whatever you picked
// in Settings laid over it, and the uniform their division calls for.
import type { Division } from '../../../shared/orch';
import type { Era, WispLook } from '../../../shared/types';
import { hashString, rng } from '../../world/util';
import { bodyKind, UNIFORM, WISP_SHAPES } from './wisp';

export const BODY_COLORS = ['#9fd2ff', '#8fe3e0', '#9fe0b4', '#ffe08a', '#ffb38a', '#ffb8d9', '#c9b5ff', '#e3eeff', '#ffd6a5', '#b5f0ff'];

export const LOOK_OPTIONS = {
  /** Filled once the bodies are loaded (see shapeOptions). */
  shape: {} as Record<string, string>,
  eyes: { round: 'Round', big: 'Big', small: 'Small', sleepy: 'Sleepy' },
  light: { orb: 'Dot', halo: 'Halo' },
  hat: { none: 'None', bow: 'Bow', beanie: 'Beanie' },
  neck: { none: 'None', scarf: 'Scarf', bowtie: 'Bow tie' },
  carry: { none: 'Empty hands', mug: 'Mug', tablet: 'Tablet', can: 'Watering can' },
  feet: { none: 'Hover', chip: 'Logo chip' },
  colors: BODY_COLORS,
};

/** A body color well apart in hue from the ones already seated. */
export function distinctColor(want: string, taken: string[]): string {
  const hue = (c: string) => { const n = parseInt(c.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return 0; const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return ((h / 6) + 1) % 1; };
  const gap = (c: string) => Math.min(...taken.map((t) => { const d = Math.abs(hue(c) - hue(t)); return Math.min(d, 1 - d); }), 1);
  if (!taken.length || gap(want) > 0.07) return want;
  return [...BODY_COLORS].sort((a, b) => gap(b) - gap(a))[0];
}

const pickKey = <T extends Record<string, string>>(r: ReturnType<typeof rng>, o: T, weights?: (keyof T & string)[]) => (weights ? r.pick(weights) : r.pick(Object.keys(o)));

/** The shapes on offer, by the body on deck; fills LOOK_OPTIONS.shape too. */
export function shapeOptions() {
  for (const k of Object.keys(LOOK_OPTIONS.shape)) delete LOOK_OPTIONS.shape[k];
  for (const [k, v] of Object.entries(WISP_SHAPES)) LOOK_OPTIONS.shape[k] = v.name;
  return LOOK_OPTIONS.shape;
}

/** What some of the stock crew names always come with, whatever the dice say. */
const SIGNATURES: Record<string, Partial<WispLook>> = {
  data: { glasses: true, body: '#e3eeff', eyes: 'round' },
  laforge: { glasses: true },   // the visor
  worf: { glasses: false },
  picard: { hat: 'none', glasses: false },
  spock: { glasses: false, eyes: 'small' },
};

/** A look from the name's seed, with what you picked laid over it. */
export function lookFor(name: string, division: Division, era: Era, picked: Partial<WispLook> = {}): WispLook {
  const r = rng(hashString(name.toLowerCase()));
  const look: WispLook = {
    shape: pickKey(r, LOOK_OPTIONS.shape, bodyKind() === 'wisp' ? ['wisp', 'wisp', 'candle', 'crown', 'puff', 'curl', 'wick', 'pillar', 'wave'] : ['bean', 'bean', 'bean', 'tall', 'round']),
    body: r.pick(BODY_COLORS),
    garment: UNIFORM[era][division],
    eyes: pickKey(r, LOOK_OPTIONS.eyes, ['round', 'round', 'round', 'big', 'small', 'sleepy']),
    light: r() < 0.8 ? 'orb' : 'halo',
    hat: pickKey(r, LOOK_OPTIONS.hat, ['none', 'none', 'none', 'none', 'bow', 'beanie']),
    neck: pickKey(r, LOOK_OPTIONS.neck, ['none', 'none', 'none', 'scarf', 'bowtie']),
    carry: pickKey(r, LOOK_OPTIONS.carry, ['none', 'none', 'tablet', 'tablet', 'mug']),
    feet: 'none',
    glasses: r() < 0.22,
    height: +r.range(0.94, 1.06).toFixed(2),
    build: +r.range(0.95, 1.08).toFixed(2),
    division,
  };
  // a few of the stock names have their signatures, before anything you picked
  Object.assign(look, SIGNATURES[name.toLowerCase()] || {});
  for (const [k, v] of Object.entries(picked)) if (v !== undefined && v !== null && v !== '') (look as unknown as Record<string, unknown>)[k] = v;
  // the uniform follows the division, unless you dressed them yourself
  if (!picked.garment) look.garment = UNIFORM[era][look.division || division];
  return look;
}
