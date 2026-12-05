/**
 * The room: the deck, and the alert it's on. Going into it sets the scene's fog, background and
 * light, and tells everyone on `ctx.events` ('room') so the crew and the chairs are built again.
 */
import * as THREE from 'three';
import type { Alert, Quality } from '../../shared/types';
import type { Ambience } from '../sound/audio';
import { buildDeck } from '../world/deck/room';
import { toonify } from '../world/toon';
import type { Seat } from '../world/deck/room';
import { disposeTree } from '../world/util';
import type { Ctx } from './context';
import type { Stage } from './scene';

/** The alert the deck's really on (auto resolved). */
export type Condition = 'green' | 'yellow' | 'red';

export interface Room {
  group: THREE.Group;
  fog: THREE.Fog | THREE.FogExp2 | null;
  background: THREE.ColorRepresentation;
  envIntensity: number;
  exposure: number;
  ambience: Ambience;
  /** Where chair `i` of `n` stands: the ring, with yours at the front. */
  seat(i: number, n: number): Seat;
  /** Changes the lighting to the condition, without a rebuild. */
  setCondition(c: Condition): void;
  /** The wall screens' canvases, to draw on. */
  screens: Record<string, { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture }>;
  /** The core's holo table, where the subagents' miniature deck floats. */
  holo: THREE.Group;
  update(dt: number, t: number, camera?: THREE.Camera): void;
}

export class Rooms {
  current: Room | null = null;
  condition: Condition = 'green';

  constructor(private readonly ctx: Ctx, private readonly stage: Stage) {}

  enter() {
    const { scene, camera } = this.stage;
    if (this.current) { scene.remove(this.current.group); disposeTree(this.current.group); }
    const room = buildDeck({ quality: this.stage.quality as Quality });
    this.current = room;
    toonify(room.group);
    scene.add(room.group);
    scene.fog = room.fog;
    scene.background = new THREE.Color(room.background);
    scene.environmentIntensity = room.envIntensity;
    this.stage.renderer.toneMappingExposure = room.exposure;
    camera.far = 120;
    camera.updateProjectionMatrix();
    room.setCondition(this.condition);
    this.ctx.events.emit('room');
    this.ctx.audio.setAmbience(room.ambience);
  }

  /** The condition the deck shows: Settings' pick, or what the crew calls for on auto. */
  setCondition(c: Condition) {
    if (c === this.condition) return;
    this.condition = c;
    this.current?.setCondition(c);
    document.body.dataset.condition = c;
    this.ctx.audio.setAmbience(c === 'red' ? 'alert' : 'deck');
  }
}

export function installRooms(ctx: Ctx, stage: Stage): Rooms {
  const rooms = new Rooms(ctx, stage);
  const s = ctx.settings;
  stage.setQuality(s.quality);
  ctx.ticks.add('world', ({ dt, t }) => rooms.current?.update(dt, t, ctx.camera));
  ctx.changes.on('quality', () => { stage.setQuality(s.quality); rooms.enter(); });
  const alert = () => { if (s.alert !== 'auto') rooms.setCondition(s.alert as Alert as Condition); };
  ctx.changes.on('alert', alert);
  return rooms;
}
