/**
 * The holo: the deck in miniature, floating over the core, for the selected agent's subagents.
 * The agent stays in their chair for you to talk to; their crew sits in a tiny ring of chairs
 * in the hologram, each a small wisp with its own status light, and a subagent's own subagents
 * ring around it smaller still. Click a tiny wisp to put the console on it.
 */
import * as THREE from 'three';
import type { AgentState } from '../../../shared/orch';
import type { Ctx } from '../../core/context';
import type { Parts } from '../../core/parts';
import { buildChair } from '../../world/deck/chairs';
import { glowTex } from '../../world/deck/textures';
import { outlineSafe } from '../../world/toon';
import { disposeTree } from '../../world/util';
import { lookFor } from '../crew/look';
import { makeWisp, type Wisp, type WispStatus } from '../crew/wisp';

interface Mini { agent: AgentState; wisp: Wisp; group: THREE.Group; depth: number }

/** How big each level of the miniature is, against the deck. */
const SCALE = [0.36, 0.16];
const RING_R = [1.0, 0.45];

export function installHolo(ctx: Ctx, parts: Pick<Parts, 'bridge' | 'console'>) {
  const root = new THREE.Group();
  let minis: Mini[] = [];
  let rootId: string | null = null;
  let glowT: THREE.Texture | null = null;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 1.45, 1.2, 48, 1, true), new THREE.MeshBasicMaterial({ color: '#36d6ff', transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  beam.position.y = -0.3;
  const plate = new THREE.Mesh(new THREE.CircleGeometry(1.3, 48), new THREE.MeshBasicMaterial({ color: '#36d6ff', transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  plate.rotation.x = -Math.PI / 2;
  const label = document.createElement('div'); label.className = 'holo-label'; label.hidden = true;
  document.querySelector('#bubbles')!.appendChild(label);

  /** The hologram's chairs and wisps for `agent`'s subagents, around `center`. */
  function ring(agent: AgentState, parent: THREE.Object3D, depth: number) {
    const kids = parts.bridge.children(agent.id);
    if (!kids.length || depth >= SCALE.length) return;
    const n = Math.max(5, kids.length + 1), R = RING_R[depth], s = SCALE[depth];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.PI;
      const c = buildChair();
      c.scale.setScalar(s); c.position.set(Math.sin(a) * R, 0, Math.cos(a) * R); c.rotation.y = Math.atan2(-Math.sin(a), -Math.cos(a));
      c.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = m.receiveShadow = false; const mat = (m.material as THREE.MeshStandardMaterial).clone(); mat.transparent = true; mat.opacity = 0.85; m.material = mat; } });
      parent.add(c);
      const kid = kids[i - 1];
      if (i === 0 || !kid) continue;
      const look = lookFor(kid.name, kid.division, ctx.settings.era, ctx.settings.crew[kid.name]);
      const wisp = makeWisp({ name: kid.name, look, division: kid.division, era: ctx.settings.era, status: kid.status as WispStatus });
      outlineSafe(wisp.root);
      const g = new THREE.Group(); g.position.copy(c.position); g.position.y = 0.5 * s; g.rotation.y = c.rotation.y; g.scale.setScalar(s * 1.9);
      g.add(wisp.root);
      wisp.root.traverse((o) => { o.userData.mini = kid.id; });
      parent.add(g);
      minis.push({ agent: kid, wisp, group: g, depth });
      // their own subagents, in a smaller ring around them
      ring(kid, g, depth + 1);
    }
  }

  function clear() {
    for (const c of [...root.children]) { root.remove(c); disposeTree(c); }
    minis = [];
  }

  function show(id: string | null) {
    rootId = id;
    clear();
    const a = id ? parts.bridge.agent(id) : null;
    if (!a || !a.children.length) { label.hidden = true; return; }
    root.add(beam, plate);
    ring(a, root, 0);
    label.hidden = false;
    label.textContent = `${a.name}'s crew`;
  }

  ctx.events.on('room', () => { ctx.rooms.current!.holo.add(root); show(rootId); });
  ctx.events.on('select', (a) => show(a?.id || null));
  ctx.events.on('agent', (a) => {
    const m = minis.find((x) => x.agent.id === a.id);
    if (m) { if (m.agent.status !== a.status) m.wisp.setStatus(a.status as WispStatus); m.agent = a; }
    // a new subagent under the shown agent (or under one of its crew): rebuild the ring
    else if (rootId && a.parentId && (a.parentId === rootId || minis.some((x) => x.agent.id === a.parentId))) show(rootId);
  });
  ctx.events.on('gone', (id) => { if (minis.some((m) => m.agent.id === id) || id === rootId) show(id === rootId ? null : rootId); });

  ctx.interactions.targets(() => [root]);
  ctx.interactions.define<Mini>('mini', {
    match: (o) => (o.userData.mini ? minis.find((m) => m.agent.id === o.userData.mini) || null : null),
    key: (m) => m,
    hover: (m) => { label.textContent = m ? `${m.agent.name}: ${m.agent.task}` : rootId ? `${parts.bridge.agent(rootId)?.name}'s crew` : ''; },
    use: (m) => { parts.console.select(m.agent.id, true); ctx.audio.blip(); },
  });

  const gaze = new THREE.Vector3();
  ctx.ticks.add('people', ({ dt, t }) => {
    if (!minis.length) return;
    root.rotation.y = t * 0.08;
    (plate.material as THREE.MeshBasicMaterial).opacity = 0.1 + Math.sin(t * 2) * 0.03;
    for (const m of minis) m.wisp.update(dt, gaze.copy(ctx.camera.position), ctx.camera);
    const p = ctx.project(new THREE.Vector3(0, 1.7, 0));
    label.style.transform = `translate(${p.x.toFixed(0)}px, ${p.y.toFixed(0)}px)`;
    label.style.opacity = p.visible ? '1' : '0';
    if (!glowT) glowT = glowTex();
  });

  return { show, shown: () => rootId };
}
