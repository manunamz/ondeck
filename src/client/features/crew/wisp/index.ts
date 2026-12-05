/**
 * The crew's bodies: which one is on deck, and the typed face the crew feature calls. The wisps are
 * vendor/wisp/wisp.js, a single built file from the wisp project: © manunamz, all rights reserved,
 * and not in this repository (vendor/ is ignored; the author drops it in, and the demo build fetches
 * it from WISP_URL). Without it the crew are the deck's own ghosts (crew/bean, ours, MIT). This
 * folder (the wrapper, the body interface and the uniform) is ours, under this project's license.
 */
import type * as THREE from 'three';
import type { Division } from '../../../../shared/orch';
import type { Era, WispLook } from '../../../../shared/types';
import { Bean, BEAN_SHAPES, BEAN_STATUS } from '../bean';
import type { Body, Mood, WispModule, WispStatus } from './body';
import { UNIFORM, buildPips, buildUniform, type Pip, type Uniform } from './uniform';

export { UNIFORM, RANKS, type Pip } from './uniform';
export type { Mood, WispStatus } from './body';

/** A crew body with the deck's additions: rank on the collar. */
export interface Wisp extends Body {
  /** The pips on their collar: their role; none takes them off. */
  setRank(pips: Pip[]): void;
  /** Which crew this body is from. */
  readonly kind: 'wisp' | 'ghost';
}

export interface WispOpts {
  name: string;
  look: WispLook;
  division?: Division | null;
  era?: Era;
  status?: WispStatus;
  mood?: Mood;
}

let vendor: WispModule | null = null;
/** Set from Settings: ghosts even when the wisps are here. */
let preferGhosts = false;
export function preferGhostCrew(on: boolean) { preferGhosts = on; Object.assign(STATUS_COLOR, on || !vendor ? BEAN_STATUS : vendor.STATUS); for (const k of Object.keys(WISP_SHAPES)) delete WISP_SHAPES[k]; Object.assign(WISP_SHAPES, on || !vendor ? BEAN_SHAPES : vendor.SHAPES); }
/** Whether the wisps can be had at all here. */
export const wispsAvailable = () => !!vendor;
/** The body shapes on offer, filled in once the bodies are loaded (the wisps' shapes, or the ghosts'). */
export const WISP_SHAPES: Record<string, { name: string }> = {};
export const STATUS_COLOR: Record<WispStatus, string> = { ...BEAN_STATUS };

/** Which crew is on deck: the wisps, when the author's file is there, else the deck's own ghosts. */
export const bodyKind = (): 'wisp' | 'ghost' => (vendor && !preferGhosts ? 'wisp' : 'ghost');

/** Loads the wisps if they're here. Called once, before the crew is installed. */
export async function loadBodies() {
  const mods = import.meta.glob('/vendor/wisp/wisp.js') as Record<string, () => Promise<unknown>>;
  const load = Object.values(mods)[0];
  if (load) { try { vendor = (await load()) as WispModule; } catch { vendor = null; } }
  for (const k of Object.keys(WISP_SHAPES)) delete WISP_SHAPES[k];
  Object.assign(WISP_SHAPES, vendor ? vendor.SHAPES : BEAN_SHAPES);
  Object.assign(STATUS_COLOR, vendor ? vendor.STATUS : BEAN_STATUS);
  return bodyKind();
}

export const makeWisp = ({ name, look, division = null, era = 'tng', status = 'idle', mood = 'neutral' }: WispOpts): Wisp => {
  let tunic: THREE.Mesh | null = null, uniform: Uniform | null = null, rank: Pip[] = [], pips: THREE.Group | null = null;
  const wearRank = (b: Body) => { pips?.removeFromParent(); pips = uniform && rank.length ? buildPips(b, uniform.collar, rank) : null; };
  const opts = {
    name, look, status, mood,
    // the uniform goes on after every build, so a change of look keeps it, and the rank with it
    onBuild: division ? (b: Body) => { uniform = buildUniform(b, (UNIFORM[era] || UNIFORM.tng)[division], era); tunic = uniform.tunic; pips = null; wearRank(b); } : undefined,
  };
  const w: Body = vendor && !preferGhosts ? new vendor.Wisp(opts) : new Bean(opts);
  (w as unknown as { kind: string }).kind = bodyKind();
  w.typeRate = 18;
  (w as Wisp).setRank = (p) => { rank = p; wearRank(w); };
  // the cloth is lit from inside: the flame behind it shows as a glow that breathes, and flares with the work
  const update = w.update.bind(w);
  let t = Math.random() * 10;
  (w as { update: Body['update'] }).update = (dt, gaze, camera) => {
    update(dt, gaze, camera);
    if (!tunic) return;
    t += dt;
    const m = tunic.material as THREE.MeshToonMaterial;
    const s = w.status;
    const base = s === 'working' || s === 'thinking' ? 0.42 : s === 'speaking' ? 0.5 : s === 'asking' ? (Math.sin(t * 4) > 0 ? 0.6 : 0.2) : s === 'done' || s === 'paused' ? 0.12 : 0.22;
    const flicker = 0.5 + 0.5 * Math.sin(t * 2.3) * Math.sin(t * 0.7 + 1.3);
    m.emissive.copy(m.color);
    m.emissiveIntensity = base * (0.7 + 0.3 * flicker);
  };
  return w as Wisp;
};
