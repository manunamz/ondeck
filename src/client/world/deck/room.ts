// The deck: a bridge laid out the Starfleet way, built inside a GPU, finished like the ops room.
// Seven walls: wood panelling to waist height with a copper strip along it, etched green silicon
// above, heat-sink fins at the corners, a light strip under the cornice. A circuit-board floor with
// current running along its traces. Forward is a wide window onto the rest of the die with the
// status of everything on it; the crew's chairs spread from the captain's chair in a reverse
// flying V, each with its console; the core (a die on a plinth, the holo over it) glows between
// the front of the V and the window; a GPU fan turns slowly overhead.
import * as THREE from 'three';
import { rbox } from '../util';
import type { Quality } from '../../../shared/types';
import type { Condition, Room } from '../../core/rooms';
import { CAPTAIN, STEP } from '../../core/view';
import { CORE, CORE_R, H_WALL, HELM_SEATS, R_WALL, WALLS, seatAt, wallAngle } from './layout';

export { CONSOLE_Z, CORE, CORE_R, H_WALL, HELM_SEATS, R_WALL, SEATS, WALLS, seatAt, type Seat } from './layout';
import { noOutline, toToon } from '../toon';
import { buildCircuit, laneStrip, wallCircuit } from './circuit';
import { buildDoor, buildFan, buildMotes, buildSkirting, buildStepAndRail, deckMats, hbmStack, screenMount } from './fixtures';
import { dieTex, glowTex, pcbTex, screenCanvas } from './textures';

const wallWidth = 2 * R_WALL * Math.tan(Math.PI / WALLS);
const WAINSCOT = 1.25;

/** The lighting each condition calls for. */
const COND = {
  green: { core: '#3dff8f', lane: '#2fd27a', strip: '#6cff9c', sky: '#b9e6c8', pulse: 0 },
  yellow: { core: '#ffb020', lane: '#ff9a1f', strip: '#ffc457', sky: '#e2c9a0', pulse: 0.15 },
  red: { core: '#ff3b3b', lane: '#ff2e2e', strip: '#ff4a4a', sky: '#d08080', pulse: 0.6 },
} as const;

export function buildDeck({ quality = 'high' }: { quality?: Quality }): Room {
  const group = new THREE.Group();
  const fine = quality !== 'low';
  const M = deckMats();
  const add = <T extends THREE.Object3D>(o: T, parent: THREE.Object3D = group) => { parent.add(o); return o; };
  const mesh = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, parent: THREE.Object3D = group) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = fine; return add(o, parent); };
  const emissive = (color: THREE.ColorRepresentation, k = 1) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.25), emissive: color, emissiveIntensity: k, roughness: 0.6 });
  const lit: { mat: THREE.MeshStandardMaterial; k: number; kind: 'core' | 'lane' | 'strip' }[] = [];
  // the room is toonified once built, which swaps every material for a copy: tint the copy that renders
  const live = (m: THREE.MeshStandardMaterial) => toToon(m) as THREE.MeshStandardMaterial | THREE.MeshToonMaterial;
  const litMat = (kind: 'core' | 'lane' | 'strip', k: number) => { const m = emissive(COND.green[kind], k); lit.push({ mat: m, k, kind }); return m; };

  // --- floor and ceiling ------------------------------------------------------------------------
  const floorR = R_WALL / Math.cos(Math.PI / WALLS);
  const floorGeo = new THREE.CircleGeometry(floorR, WALLS);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshStandardMaterial({ map: pcbTex(), roughness: 0.65, metalness: 0.1 });
  floorMat.map!.repeat.set(3, 3); floorMat.map!.wrapS = floorMat.map!.wrapT = THREE.RepeatWrapping;
  const floor = mesh(floorGeo, floorMat);
  floor.castShadow = false;
  const circuit = buildCircuit(floorR, WALLS, 3);
  noOutline(circuit.mesh); add(circuit.mesh);
  const ceilMat = new THREE.MeshStandardMaterial({ map: dieTex(5), color: '#4e6c5e', roughness: 0.9, side: THREE.BackSide });
  ceilMat.map!.repeat.set(2, 2); ceilMat.map!.wrapS = ceilMat.map!.wrapT = THREE.RepeatWrapping;
  const ceil = mesh(new THREE.CircleGeometry(floorR, WALLS), ceilMat, 0, H_WALL, 0);
  ceil.rotation.x = -Math.PI / 2; ceil.castShadow = false;

  // --- walls: wood to the waist, silicon above, a light strip under the cornice, fins at the corners
  const slabMat = new THREE.MeshStandardMaterial({ map: dieTex(3), roughness: 0.3, metalness: 0.35 });
  const slabMat2 = new THREE.MeshStandardMaterial({ map: dieTex(9), roughness: 0.3, metalness: 0.35 });
  const walls: THREE.Group[] = [];
  for (let k = 0; k < WALLS; k++) {
    const a = wallAngle(k);
    const w = new THREE.Group();
    w.position.set(Math.sin(a) * R_WALL, 0, Math.cos(a) * R_WALL);
    w.rotation.y = a + Math.PI; // facing the room (+z of the wall points inward)
    add(w);
    walls.push(w);
    const slab = mesh(new THREE.BoxGeometry(wallWidth, H_WALL - WAINSCOT, 0.4), k % 2 ? slabMat : slabMat2, 0, WAINSCOT + (H_WALL - WAINSCOT) / 2, -0.2, w);
    slab.castShadow = false;
    const wood = mesh(new THREE.BoxGeometry(wallWidth, WAINSCOT, 0.46), M.wood, 0, WAINSCOT / 2, -0.17, w);
    wood.castShadow = false;
    mesh(rbox(wallWidth, 0.16, 0.1, 0.02), M.frame, 0, 0.08, 0.08, w);                 // skirting board
    mesh(rbox(wallWidth, 0.05, 0.08, 0.012), M.copper, 0, WAINSCOT + 0.02, 0.1, w);      // the copper strip along the panelling
    mesh(rbox(wallWidth, 0.14, 0.14, 0.03), M.panel, 0, H_WALL - 0.07, 0.04, w);        // cornice
    noOutline(mesh(new THREE.BoxGeometry(wallWidth - 0.3, 0.05, 0.05), litMat('strip', 0.9), 0, H_WALL - 0.19, 0.1, w));
    for (const x of [-wallWidth / 2 + 0.3, wallWidth / 2 - 0.3]) mesh(new THREE.BoxGeometry(0.08, H_WALL - 0.3, 0.06), M.frame, x, H_WALL / 2, 0.02, w);
    // the same current runs through the silicon, sparser
    const wg = wallCircuit(wallWidth - 0.2, H_WALL - WAINSCOT - 0.4, 30 + k); wg.position.set(0, WAINSCOT + (H_WALL - WAINSCOT) / 2, 0.012); noOutline(wg); w.add(wg);
  }
  // ribs across the ceiling from the fan to each corner, and a ring where they meet the shroud
  for (let k = 0; k < WALLS; k++) {
    const a = (2 * Math.PI * k) / WALLS, len = floorR - 0.3 - 3.5;
    const rib = mesh(new THREE.BoxGeometry(0.12, 0.1, len), M.panel, Math.sin(a) * (3.5 + len / 2), H_WALL - 0.05, Math.cos(a) * (3.5 + len / 2)); rib.rotation.y = a; rib.castShadow = false;
  }
  const PLATES = fine ? 50 : 22;
  const fins = new THREE.InstancedMesh(rbox(0.62, 0.025, 0.62, 0.01), M.steel, WALLS * PLATES);
  const Mx = new THREE.Matrix4();
  const rr = floorR - 0.3;
  for (let k = 0; k < WALLS; k++) {
    const a = (2 * Math.PI * k) / WALLS;
    for (let p = 0; p < PLATES; p++) { Mx.makeRotationY(a); Mx.setPosition(Math.sin(a) * rr, 0.25 + (p / PLATES) * (H_WALL - 0.5), Math.cos(a) * rr); fins.setMatrixAt(k * PLATES + p, Mx); }
    mesh(new THREE.BoxGeometry(0.3, H_WALL, 0.3), M.frame, Math.sin(a) * rr, H_WALL / 2, Math.cos(a) * rr).rotation.y = a;
  }
  fins.castShadow = fine; noOutline(fins); add(fins);
  buildSkirting(M, mesh, walls, emissive('#c9d4dc', 0.25));

  // --- the door, behind your right shoulder; memory stacks on the walls beside the screens --------
  buildDoor(M, mesh, walls[0], 1.4, litMat('strip', 0.8));
  for (const [k, x, n] of [[0, -2.2, 3], [6, 2.4, 3], [1, -3.0, 2], [5, 3.0, 2], [2, -3.0, 2], [4, 3.0, 2]] as const) hbmStack(M, mesh, walls[k], x, 2.25, n);   // above the banks of terminals

  // --- screens ---------------------------------------------------------------------------------
  const screens: Room['screens'] = {};
  const screen = (id: string, wall: number, w: number, h: number, x: number, y: number, px: number, py: number, tilt = 0, heavy = false) => {
    const { canvas, texture } = screenCanvas(px, py);
    const g = new THREE.Group(); g.position.set(x, y, 0.06); g.rotation.x = tilt; walls[wall].add(g);
    screenMount(M, mesh, g, w, h, { heavy });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture }));
    face.position.z = 0.062; face.userData.screen = id; g.add(face);
    screens[id] = { canvas, texture };
    return g;
  };
  screen('window', 3, 7.2, 3.2, 0, 2.35, 960, 436, 0, true);
  mesh(new THREE.BoxGeometry(7.7, 0.12, 0.5), M.panel, 0, 0.6, 0.25, walls[3]);                   // the sill
  // all above the banks of terminals (which reach 2.05 up the wall), under the cornice
  screen('main', 2, 3.4, 1.9, 0, 3.15, 1024, 580);
  screen('flow', 4, 1.6, 1.9, 0.5, 3.15, 512, 608);
  screen('lamps', 1, 2.4, 1.5, 0, 3.2, 768, 490);
  screen('list', 5, 1.8, 1.9, 0, 3.15, 576, 608);
  screen('feed', 6, 3.0, 1.2, -0.3, 3.0, 1024, 400);

  // --- the captain's step and rail, the core, the lanes, the holo -------------------------------
  buildStepAndRail(M, mesh, CAPTAIN, STEP, fine, litMat('lane', 0.5), litMat('strip', 0.6));
  const plinth = mesh(new THREE.CylinderGeometry(CORE_R - 0.1, CORE_R, 0.14, 48), M.frame, CORE.x, 0.07, CORE.z);
  plinth.castShadow = false;
  mesh(new THREE.CylinderGeometry(CORE_R + 0.02, CORE_R + 0.02, 0.03, 48), M.panel, CORE.x, 0.015, CORE.z).castShadow = false;
  const die = mesh(new THREE.BoxGeometry(1.1, 0.08, 1.1), litMat('core', 0.9), CORE.x, 0.18, CORE.z);
  die.rotation.y = Math.PI / 4; noOutline(die);
  mesh(new THREE.BoxGeometry(1.3, 0.04, 1.3), M.chip, CORE.x, 0.15, CORE.z).rotation.y = Math.PI / 4;
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; mesh(new THREE.BoxGeometry(0.04, 0.02, 0.18), M.copper, CORE.x + Math.sin(a) * 0.86, 0.155, CORE.z + Math.cos(a) * 0.86).rotation.y = a; }
  const ring = mesh(new THREE.TorusGeometry(CORE_R - 0.15, 0.025, 8, 72), litMat('lane', 0.7), CORE.x, 0.145, CORE.z); ring.rotation.x = Math.PI / 2; noOutline(ring);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: COND.green.core, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.position.set(CORE.x, 0.3, CORE.z); glow.scale.set(3, 1.6, 1); add(glow);
  const coreLight = add(new THREE.PointLight(COND.green.core, 9, 12, 1.6)); coreLight.position.set(CORE.x, 1.0, CORE.z);
  const holo = add(new THREE.Group()); holo.position.set(CORE.x, 0.9, CORE.z);
  const laneMat = litMat('lane', 0.55);
  for (let i = 0; i <= HELM_SEATS; i++) {   // lanes to the helm; the wall terminals have the walls' own current
    const to = seatAt(i).position;
    const d = new THREE.Vector3(to.x - CORE.x, 0, to.z - CORE.z), len = d.length() - CORE_R - 0.5;
    if (len < 0.3) continue;
    const mid = d.clone().normalize().multiplyScalar(CORE_R + 0.05 + len / 2);
    const bed = mesh(new THREE.BoxGeometry(len, 0.01, 0.09), M.copper, CORE.x + mid.x, 0.005, CORE.z + mid.z); bed.rotation.y = Math.atan2(d.x, d.z) + Math.PI / 2; bed.castShadow = false;
    const l = laneStrip(len); l.position.set(CORE.x + mid.x, 0.012, CORE.z + mid.z); l.rotation.y = Math.atan2(d.x, d.z) + Math.PI / 2; noOutline(l); add(l);
  }
  const motes = buildMotes(CORE, CORE_R - 0.3); noOutline(motes.points); add(motes.points);

  // --- the fan overhead: dark, with its RGB ------------------------------------------------------
  const fan = buildFan(M, mesh, fine);
  fan.group.position.set(0, H_WALL - 0.1, 0); add(fan.group);
  const rgb = new THREE.Color('#5cff8a');

  // --- light --------------------------------------------------------------------------------------
  const hemi = add(new THREE.HemisphereLight(COND.green.sky, '#06120b', 0.9));
  const sun = add(new THREE.DirectionalLight('#eafff0', 1.5));
  sun.position.set(0.5, 10, 1.2); sun.target.position.set(0, 0, 0); add(sun.target);
  sun.castShadow = fine;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 22 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  const fill = add(new THREE.PointLight('#ffb27a', 3, 13, 1.5)); fill.position.set(0, 2.4, CAPTAIN.z + 2.4);
  const windowLight = add(new THREE.PointLight('#9fffc8', 3.5, 10, 1.5)); windowLight.position.set(0, 2.3, -R_WALL + 0.8);

  // --- condition and the frame ------------------------------------------------------------------
  let cond: Condition = 'green';
  const target = { core: new THREE.Color(COND.green.core), lane: new THREE.Color(COND.green.lane), strip: new THREE.Color(COND.green.strip), sky: new THREE.Color(COND.green.sky) };
  const setCondition = (c: Condition) => {
    cond = c;
    target.core.set(COND[c].core); target.lane.set(COND[c].lane); target.strip.set(COND[c].strip); target.sky.set(COND[c].sky);
  };

  return {
    group,
    fog: new THREE.FogExp2('#040c08', 0.022),
    background: '#040c08',
    envIntensity: 0.35,
    exposure: 1,
    ambience: 'deck',
    screens,
    holo,
    seat: (i) => seatAt(i),
    setCondition,
    update(dt, t) {
      fan.blades.rotation.y += dt * (cond === 'red' ? 1.1 : 0.45);
      const k = 1 - Math.exp(-dt * 2.5);
      // the fan's RGB drifts between green and magenta while all is well (never through yellow or
      // red, which mean something here), and holds the condition's colour when it isn't
      if (cond === 'green') rgb.setHSL(0.33 + 0.6 * (0.5 - 0.5 * Math.cos(t * 0.12)), 0.85, 0.55); else rgb.copy(target.strip);
      for (const r of fan.rgb) { const m = live(r.mat); m.emissive.lerp(rgb, k); if (r.tint) m.color.copy(m.emissive).multiplyScalar(0.25); }
      fan.light.color.lerp(rgb, k);
      const pulse = COND[cond].pulse;
      const beat = pulse ? 1 + Math.sin(t * (cond === 'red' ? 4 : 2)) * pulse : 1 + Math.sin(t * 1.3) * 0.08;
      for (const l of lit) {
        const want = l.kind === 'core' ? target.core : l.kind === 'lane' ? target.lane : target.strip;
        const m = live(l.mat);
        m.emissive.lerp(want, k); m.color.copy(m.emissive).multiplyScalar(0.25);
        m.emissiveIntensity = l.k * (l.kind === 'strip' ? 1 : beat);
      }
      coreLight.color.lerp(target.core, k); coreLight.intensity = 9 * beat;
      (glow.material as THREE.SpriteMaterial).color.lerp(target.core, k);
      hemi.color.lerp(target.sky, k);
      windowLight.color.lerp(target.strip, k);
      circuit.update(dt, t, live(laneMat).emissive, cond === 'red' ? 1.3 : 0.9);
      motes.update(dt, t, target.core);
    },
  };
}
