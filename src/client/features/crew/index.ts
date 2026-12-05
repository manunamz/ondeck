/**
 * The crew: a wisp in uniform for every top-level agent, each over a chair on the ring, with
 * their tags and bubbles. Subagents aren't seated here; they show in the holo over the core (see
 * features/holo). Click a crew member to open their console. The chairs and the core are what you
 * walk around (ctx.view.obstacles).
 */
import * as THREE from 'three';
import type { AgentState } from '../../../shared/orch';
import type { Ctx } from '../../core/context';
import type { Parts } from '../../core/parts';
import { buildChair, CHAIR, type ChairHeat } from '../../world/deck/chairs';
import { dropCircuits } from '../../world/deck/circuit';
import { CORE, CORE_R, SEATS } from '../../world/deck/room';
import { outlineSafe, toonify, toToon } from '../../world/toon';
import { disposeTree } from '../../world/util';
import { Bubbles } from './bubbles';
import { buildConsole, buildWallBank, drawConsole, type Console } from './console';
import { distinctColor, lookFor } from './look';
import { bodyKind, makeWisp, RANKS, type Wisp, type WispStatus } from './wisp';
import { assignSeats } from './seating';
import { roleFor } from './roles';
import type { Role } from '../../../shared/orch';

export interface Member {
  agent: AgentState;
  wisp: Wisp;
  chair: THREE.Group;
  seat: number;
  /** What they look at while working: their console's screen, or the terminal's. */
  look: THREE.Vector3;
  selected: boolean;
  el?: HTMLElement;
  tagKey?: string;
  bubKey?: string;
  /** When they last said something (game time). */
  saidAt: number;
  /** When they last raised a hand (while asking). */
  wavedAt?: number;
  /** When they finished or failed (game time): they report to you a while, then turn back. */
  endedAt?: number;
  /** When you last picked them (game time): they turn to you for a moment, then back to work. */
  selectedAt?: number;
  /** When they went quiet on this deck (wall clock), and how long after that they doze off: one to five minutes, their own. */
  restingSince?: number;
  dozeAfter: number;
  /** How hot their chair runs, 0 to 1: up with work and subagents, down slowly when they rest. */
  heat: number;
  /** The role their pips show, as last put on. */
  role?: Role;
}

/** How many chairs the deck has for `n` crew: every seat the bridge has (the V and the wall stations), and more only if the crew outgrows them. */
export const seats = (n: number) => Math.max(SEATS, n + 1);

export function installCrew(ctx: Ctx, parts: Pick<Parts, 'bridge' | 'console' | 'hud'>) {
  const root = new THREE.Group();
  const chairs = new THREE.Group();
  ctx.scene.add(root, chairs);
  let members: Member[] = [];
  let count = 0;
  let hovered: Member | null = null;
  const consoles = new Map<number, Console>();   // seat → the console in front of it
  /** Which seat each crew member has (they keep it), and the seat you clicked to engage the next one into. */
  const seatOf = new Map<string, number>();
  let wanted: number | null = null;
  /** A crew member being moved: the next chair or pane you click is theirs (whoever's there takes their old seat). */
  let moving: string | null = null;
  let seatChairs: THREE.Group[] = [];              // seat → its chair (the chairs group also holds the consoles)
  const bubbles = new Bubbles(ctx, document.querySelector<HTMLElement>('#bubbles')!);
  bubbles.onTag = (m) => parts.console.select(m.agent.id);
  bubbles.onAnswer = (m, ask, choice) => parts.bridge.answer(m.agent.id, ask.id, choice);

  /** Their role: the one picked at engage, else read off what they do. */
  const roleOf = (a: AgentState): Role => roleFor(a, (id) => parts.bridge.children(id));
  /** The pips on their collar follow their role; put on again only when it changes. */
  function wearRank(m: Member) {
    const role = roleOf(m.agent);
    if (m.role === role) return;
    m.role = role;
    m.wisp.setRank(RANKS[role]);
  }

  /** Everyone on deck (top-level agents, newest last), each in a chair. */
  function place() {
    const agents = parts.bridge.agents().filter((a) => !a.parentId);
    const n = seats(agents.length);
    const rebuild = n !== count;
    if (rebuild) {
      count = n;
      for (const c of [...chairs.children]) { const h = c.userData.heat as ChairHeat | undefined; if (h) dropCircuits(h.circuits); chairs.remove(c); disposeTree(c); }
      seatChairs = [];
      const room = ctx.rooms.current!;
      ctx.view.obstacles = [{ x: CORE.x, z: CORE.z, r: CORE_R + 0.35 }];
      for (let i = 0; i < n; i++) {
        const seat = room.seat(i, n);
        const { position, yaw } = seat;
        if (seat.kind === 'wall' && seat.bank) {
          // a terminal on the wall, in a bank built once at its first seat; the crew member floats in front
          if (seat.bank.index === 0) {
            const bank = buildWallBank(seat.bank.n, seat.bank.pitch);
            bank[0].group.position.copy(seat.bank.center); bank[0].group.rotation.y = yaw; bank[0].group.userData.seat = i;
            toonify(bank[0].group); chairs.add(bank[0].group);
            bank.forEach((k, j) => { consoles.set(i + j, k); seatChairs[i + j] = k.group; for (const o of k.marks || []) o.userData.seat = i + j; });
          }
          ctx.view.obstacles.push({ x: position.x, z: position.z, r: 0.5 });
          continue;
        }
        const c = buildChair({ captain: i === 0 });
        c.position.copy(position); c.rotation.y = yaw;
        c.userData.seat = i;
        toonify(c); chairs.add(c); seatChairs[i] = c;
        if (i === 0) continue;
        ctx.view.obstacles.push({ x: position.x, z: position.z, r: CHAIR.footprint });
        const k = buildConsole();
        k.group.position.copy(position); k.group.rotation.y = yaw; k.group.userData.seat = i;
        toonify(k.group); chairs.add(k.group); consoles.set(i, k);
        ctx.view.obstacles.push({ x: seat.look.x, z: seat.look.z, r: 0.55 });
      }
      consoles.forEach((k, i) => { if (i >= n) consoles.delete(i); });
    }
    const taken: string[] = [];
    const keep = new Map(members.map((m) => [m.agent.id, m]));
    // seats: everyone keeps theirs; a newcomer takes the seat you clicked, if it's free, else the first free one
    assignSeats(seatOf, agents, n, wanted); wanted = null;
    const next: Member[] = agents.map((a) => {
      const seat = seatOf.get(a.id)!; // seat 0 is yours
      const had = keep.get(a.id);
      const look = lookFor(a.name, a.division, ctx.settings.era, ctx.settings.crew[a.name]);
      if (!ctx.settings.crew[a.name]?.body) look.body = distinctColor(look.body, taken);
      taken.push(look.body);
      let m: Member;
      if (had && !rebuild && had.wisp.kind === bodyKind() && JSON.stringify(had.wisp.look) === JSON.stringify(look)) { m = had; m.agent = a; keep.delete(a.id); }
      else {
        if (had) { root.remove(had.wisp.root); disposeTree(had.wisp.root); keep.delete(a.id); }
        const wisp = makeWisp({ name: a.name, look, division: look.division || a.division, era: ctx.settings.era, status: a.status as WispStatus });
        outlineSafe(wisp.root);
        wisp.root.traverse((o) => { o.userData.member = a.id; });
        root.add(wisp.root);
        m = { agent: a, wisp, chair: seatChairs[seat], seat, look: ctx.rooms.current!.seat(seat, n).look, selected: false, saidAt: -99, dozeAfter: 60_000 + Math.random() * 240_000, heat: 0 };
      }
      const { position, yaw, look: watch } = ctx.rooms.current!.seat(seat, n);
      const moved = m.seat !== seat || m !== had;
      m.chair = seatChairs[seat];
      m.look = watch;
      m.wisp.root.position.set(position.x, position.y + CHAIR.seatY, position.z);
      if (moved) m.wisp.root.rotation.y = yaw + Math.PI;   // the wisp's front is its +z; a seated member keeps whichever way they're turned (place runs on every snapshot)
      wearRank(m);
      m.seat = seat;
      return m;
    });
    for (const gone of keep.values()) { root.remove(gone.wisp.root); disposeTree(gone.wisp.root); }
    members = next;
    bubbles.setMembers(members);
  }

  /** The wisp's status and line follow the agent's. */
  function sync(a: AgentState) {
    const m = members.find((x) => x.agent.id === a.id);
    if (!m) { if (!a.parentId) place(); return; }
    const said = a.lastSaid && a.lastSaid !== m.agent.lastSaid;
    const was = m.agent.status;
    m.agent = a;
    wearRank(m);   // a first subagent makes a manager of them
    if (said) { m.wisp.say(a.lastSaid); m.saidAt = ctx.time(); }
    if (a.status !== was) {
      if (a.status === 'done' || a.status === 'error') m.endedAt = ctx.time();
      m.wisp.setStatus(a.status as WispStatus);
      if (a.status === 'asking') { m.wisp.wave(); ctx.audio.hail(); }
      if (a.status === 'done') { m.wisp.hop(); ctx.audio.done(); }
      if (a.status === 'error') ctx.audio.fail();
    }
    if (a.status === 'speaking') ctx.view.focus = m.wisp.headWorld();
  }

  ctx.events.on('room', place);
  ctx.events.on('snapshot', place);
  ctx.events.on('agent', sync);
  ctx.events.on('gone', place);
  ctx.changes.on('crew', place);
  ctx.changes.on('era', place);
  ctx.events.on('select', (a) => { for (const m of members) { const on = !!a && m.agent.id === a.id; if (on && !m.selected) m.selectedAt = ctx.time(); m.selected = on; } });

  ctx.interactions.targets(() => [root, chairs]);
  ctx.interactions.define<Member>('crew', {
    match: (o) => (o.userData.member ? members.find((m) => m.agent.id === o.userData.member) || null : null),
    key: (m) => m,
    hover: (m) => { hovered = m; bubbles.hover(m); },
    use: (m) => { parts.console.select(m.agent.id); m.wisp.react('happy', 0.4); ctx.audio.blip(); },
  });
  // hovering a tag or bubble counts too
  const bubbleRoot = document.querySelector<HTMLElement>('#bubbles')!;
  bubbleRoot.addEventListener('pointerover', (e) => { const el = (e.target as HTMLElement).closest<HTMLElement>('.agent-ui'); const m = el && members.find((x) => x.agent.id === el.dataset.id); if (m) hovered = m; });
  bubbleRoot.addEventListener('pointerout', (e) => { const el = (e.target as HTMLElement).closest<HTMLElement>('.agent-ui'); if (el && hovered?.agent.id === el.dataset.id && !el.contains(e.relatedTarget as Node | null)) hovered = null; });
  ctx.interactions.define<number>('chair', {
    match: (o) => { let p: THREE.Object3D | null = o; while (p) { if (p.userData.seat !== undefined) return p.userData.seat as number; p = p.parent; } return null; },
    key: (i) => i,
    use: (i) => {
      if (moving) {
        const who = members.find((x) => x.agent.id === moving); moving = null;
        if (!who || i === 0) { parts.hud.toast('Not that one: your chair is yours.'); return; }
        const there = members.find((x) => x.seat === i);
        if (there) seatOf.set(there.agent.id, who.seat);   // a swap
        seatOf.set(who.agent.id, i);
        place(); ctx.audio.blip();
        parts.hud.toast(there ? `${who.agent.name} and ${there.agent.name} swap seats` : `${who.agent.name} moves`);
        return;
      }
      if (i === 0) { ctx.view.home(); ctx.audio.blip(); return; }
      const m = members.find((x) => x.seat === i);
      if (m) { parts.console.select(m.agent.id); ctx.audio.blip(); }   // a taken seat: their console
      else { wanted = i; parts.console.engage(); }                       // a free one: the next crew member sits here
    },
  });

  const gaze = new THREE.Vector3();
  ctx.ticks.add('people', ({ dt, t }) => {
    for (const m of members) {
      // they work at their console, and turn to you when you hover them, when they need you (a hand up),
      // when they're reporting, or when you're on them
      const s = m.agent.status;
      // they turn to you (the whole wisp swivels in the chair) when you hover them, when they need you, when
      // they're talking to you or you're on them, and for a few seconds after they finish; otherwise they
      // face their console and work
      const reporting = (s === 'done' || s === 'error') && t - (m.endedAt ?? -99) < 8;
      const talking = s === 'speaking' || t - m.saidAt < 6;   // a runner flips back to working right after a line; they keep facing you a while
      const needsYou = s === 'asking' || !!m.agent.ask;
      // left standing by, done or paused for a while, they doze; a hover wakes them with a start
      const resting = s === 'idle' || s === 'done' || s === 'paused';
      if (!resting) m.restingSince = undefined; else m.restingSince ??= Date.now();
      const dozing = resting && Date.now() - m.restingSince! > m.dozeAfter && hovered !== m;
      if (dozing !== (m.wisp.mood === 'sleepy')) {
        if (!dozing && m.wisp.mood === 'sleepy') { m.wisp.react('surprised', 1.2); m.restingSince = Date.now(); }   // woken: it's a while before they nod off again
        m.wisp.mood = dozing ? 'sleepy' : 'neutral';
      }
      const picked = m.selected && t - (m.selectedAt ?? -99) < 5;   // a click gets a look; while working they're back at the console after that
      const toYou = ctx.mode() === 'play' && (hovered === m || picked || talking || needsYou || reporting);
      if (s === 'asking' && t - (m.wavedAt ?? -9) > 2.6) { m.wisp.wave(); m.wavedAt = t; }
      const chairYaw = m.chair.rotation.y;
      const you = ctx.mode() === 'play' ? ctx.view.pos : ctx.camera.position;
      // the wisp faces along its own +z, so its yaw is the chair's (which faces -z) plus a half turn
      const wantYaw = toYou ? Math.atan2(you.x - m.wisp.root.position.x, you.z - m.wisp.root.position.z) : chairYaw + Math.PI;
      let dy = wantYaw - m.wisp.root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      m.wisp.root.rotation.y += dy * (1 - Math.exp(-dt * 6));
      const at = toYou ? gaze.copy(you) : gaze.copy(m.look);
      m.wisp.update(dt, at, ctx.camera);
      // the chair runs hot with the work: fins, heat pipes and the chip glow, slowly, and cool slower
      const busyKids = parts.bridge.children(m.agent.id).filter((k) => k.status !== 'done' && k.status !== 'error').length;
      const want = Math.min(1, (s === 'working' || s === 'thinking' ? 0.45 : s === 'speaking' ? 0.25 : 0) + Math.min(0.55, busyKids * 0.18));
      m.heat += (want - m.heat) * (1 - Math.exp(-dt * (want > m.heat ? 0.35 : 0.1)));
      const h = m.chair.userData.heat as ChairHeat | undefined;
      if (h) {
        const glow = (mat: THREE.MeshStandardMaterial, color: string, k: number) => { const t = toToon(mat) as THREE.MeshStandardMaterial | THREE.MeshToonMaterial; t.emissive.set(color); t.emissiveIntensity = m.heat * k; };
        glow(h.fins, '#ff6a2a', 0.9); glow(h.pipes, '#ff8a40', 0.9); glow(h.chip, '#ff4a1a', 0.45);
      }
    }
  });
  ctx.ticks.add('hud', () => bubbles.update());
  // the consoles redraw a few times a second: lamps blink, the progress block pulses; the empty ones only now and then
  let drewAt = -1, drewEmptyAt = -1;
  ctx.ticks.add('world', ({ t }) => {
    if (t - drewAt < 0.25) return;
    drewAt = t;
    const empties = t - drewEmptyAt > 2;
    if (empties) drewEmptyAt = t;
    consoles.forEach((k, seat) => { const a = members.find((m) => m.seat === seat)?.agent || null; if (a || empties) drawConsole(k, a, t); });
  });
  // the banks' fans turn with whoever's at them: quick while they work, slow at rest, still once they're done
  ctx.ticks.add('world', ({ dt }) => {
    consoles.forEach((k, seat) => {
      if (!k.rotor) return;
      const s = members.find((m) => m.seat === seat)?.agent.status;
      const speed = !s || s === 'done' || s === 'error' || s === 'paused' ? 0 : s === 'working' || s === 'thinking' ? 9 : s === 'asking' ? 2 : 4;
      k.rotor.rotation.z += dt * speed;
    });
  });
  ctx.ticks.add('render', () => { if (ctx.quality() !== 'low') ctx.outline(root); });

  ctx.keys.add('window', (e) => { if (e.key === 'Escape' && moving) { moving = null; parts.hud.toast('Move called off'); return true; } return false; });

  return {
    members: () => members,
    member: (id: string) => members.find((m) => m.agent.id === id) || null,
    bubbles,
    /** Starts moving a crew member: the next chair or pane clicked is theirs. */
    move(id: string) { const m = members.find((x) => x.agent.id === id); if (!m) return; moving = id; parts.hud.toast(`Click a chair or a pane for ${m.agent.name} (Esc to call it off)`); },
    moving: () => moving,
  };
}
