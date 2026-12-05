/**
 * Bit, the deck's pet: the little polyhedron from Tron. It drifts about the deck at head height,
 * spinning and bobbing, keeping clear of the core, the crew and your chair: a faint background
 * thing, unless you hover it, when it spins up and comes a little closer. It only knows two words. When someone finishes it flips to its yellow "yes" with a
 * hop; when someone fails, or you deny a request, its red spiky "no". Click it and it answers you,
 * one or the other, in its own mind.
 */
import * as THREE from 'three';
import { CAPTAIN, WALK_R } from '../../core/view';
import type { Ctx } from '../../core/context';
import type { Parts } from '../../core/parts';
import { CORE, CORE_R } from '../../world/deck/room';

type Word = 'yes' | 'no';
const HEIGHT = 1.35;

/** The neutral form: two tetrahedra through each other (the stella octangula), in Bit's blue. */
function neutral(mat: THREE.Material) {
  const g = new THREE.Group();
  for (const flip of [0, Math.PI]) { const t = new THREE.Mesh(new THREE.TetrahedronGeometry(0.2, 0), mat); t.rotation.x = flip; g.add(t); }
  return g;
}
/** "Yes": a plain octahedron. */
const yes = (mat: THREE.Material) => new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), mat);
/** "No": an icosahedron with every face pulled out to a spike. */
function no(mat: THREE.Material) {
  const geo = new THREE.IcosahedronGeometry(0.16, 0).toNonIndexed();
  const p = geo.attributes.position as THREE.BufferAttribute, n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const out = new Float32Array(p.count * 3 * 3);   // each face becomes three faces round a spike tip
  let k = 0;
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    n.copy(a).add(b).add(c).divideScalar(3).normalize().multiplyScalar(0.36);
    for (const [u, v] of [[a, b], [b, c], [c, a]]) { out.set([u.x, u.y, u.z, v.x, v.y, v.z, n.x, n.y, n.z], k); k += 9; }
  }
  const spiky = new THREE.BufferGeometry(); spiky.setAttribute('position', new THREE.BufferAttribute(out, 3)); spiky.computeVertexNormals();
  return new THREE.Mesh(spiky, mat);
}

export function installPet(ctx: Ctx, parts: Pick<Parts, 'bridge' | 'hud' | 'crew'>) {
  const root = new THREE.Group();
  root.position.set(2.5, HEIGHT, 1.5);
  ctx.scene.add(root);
  const mats = {
    blue: new THREE.MeshStandardMaterial({ color: '#4fa3ff', emissive: '#2b7fff', emissiveIntensity: 0.9, roughness: 0.3, metalness: 0.2, flatShading: true }),
    yes: new THREE.MeshStandardMaterial({ color: '#ffd84a', emissive: '#ffb300', emissiveIntensity: 1.2, roughness: 0.3, flatShading: true }),
    no: new THREE.MeshStandardMaterial({ color: '#ff4a4a', emissive: '#ff1f1f', emissiveIntensity: 1.2, roughness: 0.3, flatShading: true }),
  };
  const forms = { neutral: neutral(mats.blue), yes: yes(mats.yes), no: no(mats.no) };
  for (const f of Object.values(forms)) { f.visible = false; f.traverse((o) => { o.userData.pet = true; }); root.add(f); }
  forms.neutral.visible = true;
  const light = new THREE.PointLight('#2b7fff', 1.2, 4, 2); root.add(light);

  let word: Word | null = null, wordUntil = 0, hop = 0;
  function say(w: Word) {
    word = w; wordUntil = ctx.time() + (w === 'yes' ? 1.6 : 2.2); hop = 1;
    forms.neutral.visible = false; forms.yes.visible = w === 'yes'; forms.no.visible = w === 'no';
    light.color.set(w === 'yes' ? '#ffb300' : '#ff1f1f');
    if (w === 'yes') ctx.audio.blip(); else ctx.audio.fail();
  }
  function settle() {
    word = null; forms.neutral.visible = true; forms.yes.visible = forms.no.visible = false; light.color.set('#2b7fff');
  }

  // the wander: a spot to drift to, then another; clear of the core, the walls and you
  const goal = new THREE.Vector3();
  const pick = () => {
    for (let i = 0; i < 20; i++) {
      const r = 1.5 + Math.random() * (WALK_R - 2.2), a = Math.random() * Math.PI * 2;
      goal.set(Math.sin(a) * r, HEIGHT + (Math.random() - 0.5) * 0.5, Math.cos(a) * r);
      if (goal.distanceTo(CORE) > CORE_R + 1.2 && Math.hypot(goal.x - CAPTAIN.x, goal.z - CAPTAIN.z) > 3.2) return;
    }
    goal.set(2, HEIGHT, 1);
  };
  pick();
  const vel = new THREE.Vector3();
  const tmp = new THREE.Vector3();

  ctx.ticks.add('world', ({ dt, t }) => {
    if (ctx.mode() !== 'play') return;
    // steer toward the goal, gently; a new one when it's there or has lingered (unless it's on an errand)
    tmp.subVectors(goal, root.position);
    if (tmp.length() < 0.25 && !errand) pick();
    const speed = word ? 0.3 : errand ? 1.4 : 0.6;
    tmp.normalize().multiplyScalar(speed);
    vel.lerp(tmp, 1 - Math.exp(-dt * 1.2));
    root.position.addScaledVector(vel, dt);
    // never through the core's holo or into you
    const dc = Math.hypot(root.position.x - CORE.x, root.position.z - CORE.z);
    if (dc < CORE_R + 0.9) { root.position.x = CORE.x + ((root.position.x - CORE.x) / dc) * (CORE_R + 0.9); root.position.z = CORE.z + ((root.position.z - CORE.z) / dc) * (CORE_R + 0.9); }
    const you = ctx.view.pos, dy = Math.hypot(root.position.x - you.x, root.position.z - you.z);
    if (dy < 0.9) { root.position.x = you.x + ((root.position.x - you.x) / dy) * 0.9; root.position.z = you.z + ((root.position.z - you.z) / dy) * 0.9; }
    // spin and bob; a hop and a shiver when it has something to say
    if (hop > 0) hop = Math.max(0, hop - dt * 1.6);
    const bob = Math.sin(t * 1.7) * 0.06 + Math.sin(hop * Math.PI) * 0.35;
    root.children.forEach((f) => { if (f.visible && f !== light) { f.position.y = bob; f.rotation.y += dt * (word === 'no' ? 6 : word === 'yes' ? 3.5 : 0.9); f.rotation.x += dt * (word ? 2.5 : 0.5); } });
    if (word === 'no') root.position.x += Math.sin(t * 40) * 0.004;
    if (word && t > wordUntil) settle();
  });

  // errands: news from the crew is carried. It drifts to whoever finished or failed and says its
  // word beside them. Asks are carried too: it hovers by whoever needs you and says NO NO NO until
  // you answer. It keeps to the crew and the floor; it never comes up to you unless you call it
  // over by hovering.
  const errands: { at: THREE.Vector3; word: Word }[] = [];
  let errand: { at: THREE.Vector3; word: Word } | null = null, errandSaid = false;
  const seen = new Map<string, string>();
  const whereIs = (id: string) => parts.crew.member(id)?.wisp.headWorld(new THREE.Vector3()) ?? null;
  const carry = (id: string, word: Word) => { const at = whereIs(id); if (at) errands.push({ at: at.clone().add(new THREE.Vector3(0.55, 0.25, 0)), word }); else say(word); };
  ctx.events.on('agent', (a) => { if (a.parentId) return; const was = seen.get(a.id); seen.set(a.id, a.status); if (was && was !== a.status) { if (a.status === 'done') carry(a.id, 'yes'); else if (a.status === 'error') carry(a.id, 'no'); } });
  ctx.events.on('log', (e) => { if (e.kind === 'answer' && e.text === 'Deny') say('no'); });
  ctx.events.on('gone', (id) => seen.delete(id));
  let nagAt = 0;
  ctx.ticks.add('world', ({ dt, t }) => {
    if (ctx.mode() !== 'play') return;
    if (!errand && errands.length) { errand = errands.shift()!; errandSaid = false; }
    if (errand) {
      goal.copy(errand.at);
      if (!errandSaid && root.position.distanceTo(goal) < 0.5) { say(errand.word); errandSaid = true; }
      if (errandSaid && !word) errand = null;
    } else if (!word && t > nagAt) {
      // someone waiting on you: it goes and hovers by them, and nags
      const waiting = parts.bridge.agents().find((a) => a.ask && !a.parentId);
      const at = waiting ? whereIs(waiting.id) : null;
      if (at) { goal.copy(at).add(new THREE.Vector3(0.55, 0.3, 0)); if (root.position.distanceTo(goal) < 0.6) { say('no'); nagAt = t + 6; } }
    }
    void dt;
  });

  // the trail: a ribbon of its light behind it
  const TRAIL = 40;
  const trailPos = new Float32Array(TRAIL * 3), trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  const trailMat = new THREE.PointsMaterial({ color: '#4fa3ff', size: 0.06, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const trail = new THREE.Points(trailGeo, trailMat); trail.frustumCulled = false; trail.userData.outlineParameters = { visible: false }; ctx.scene.add(trail);
  let trailAt = 0;
  ctx.ticks.add('world', ({ t }) => {
    if (t - trailAt < 0.05) return; trailAt = t;
    for (let i = TRAIL - 1; i > 0; i--) { trailPos[i * 3] = trailPos[i * 3 - 3]; trailPos[i * 3 + 1] = trailPos[i * 3 - 2]; trailPos[i * 3 + 2] = trailPos[i * 3 - 1]; }
    trailPos[0] = root.position.x; trailPos[1] = root.position.y + (forms.neutral.visible ? forms.neutral.position.y : 0); trailPos[2] = root.position.z;
    (trailGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    trailMat.color.set(word === 'yes' ? '#ffb300' : word === 'no' ? '#ff1f1f' : '#4fa3ff');
  });

  // you: hovered, it spins up and comes a little closer; clicked, it answers
  let hovered = false;
  ctx.interactions.targets(() => [root]);
  ctx.interactions.define<true>('pet', {
    match: (o) => (o.userData.pet ? true : null),
    key: () => true,
    hover: (h) => { hovered = !!h; },
    use: () => { const w: Word = Math.random() < 0.6 ? 'yes' : 'no'; say(w); parts.hud.toast(w === 'yes' ? 'Bit: YES. YES. YES.' : 'Bit: NO. NO. NO.'); },
  });
  ctx.ticks.add('world', ({ dt }) => {
    if (!hovered || word) return;
    forms.neutral.rotation.y += dt * 5;
    const you = ctx.view.pos; tmp.set(you.x - root.position.x, 0, you.z - root.position.z);
    if (tmp.length() > 1.4) root.position.addScaledVector(tmp.normalize(), dt * 0.6);
  });

  return { say, root };
}
