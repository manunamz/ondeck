// The deck's fixtures: the fan overhead (a GPU cooler's axial fan, dark, over its fin stack, lit
// the way a gaming rig is), the components along the skirting (capacitor cans, chokes with their copper coils, SMD
// blocks), the captain's step and the rail behind it, and the mounts that hold the wall screens.
// Shared materials live here too, so every piece reads from the same small palette.
import * as THREE from 'three';
import { noOutline } from '../toon';
import { rbox } from '../util';
import { glowTex, woodTex } from './textures';

export interface DeckMats {
  frame: THREE.MeshStandardMaterial; steel: THREE.MeshStandardMaterial; panel: THREE.MeshStandardMaterial; orange: THREE.MeshStandardMaterial;
  copper: THREE.MeshStandardMaterial; wood: THREE.MeshStandardMaterial; chip: THREE.MeshStandardMaterial; can: THREE.MeshStandardMaterial;
}

export function deckMats(): DeckMats {
  const wood = new THREE.MeshStandardMaterial({ map: woodTex(), roughness: 0.7, metalness: 0.05 });
  wood.map!.wrapS = wood.map!.wrapT = THREE.RepeatWrapping;
  return {
    frame: new THREE.MeshStandardMaterial({ color: '#17231f', roughness: 0.6, metalness: 0.4 }),
    steel: new THREE.MeshStandardMaterial({ color: '#8a9aa6', roughness: 0.35, metalness: 0.9 }),
    panel: new THREE.MeshStandardMaterial({ color: '#f4efe6', roughness: 0.45, metalness: 0.02 }),
    orange: new THREE.MeshStandardMaterial({ color: '#ff5a1f', roughness: 0.8 }),
    copper: new THREE.MeshStandardMaterial({ color: '#e0a366', roughness: 0.3, metalness: 0.85 }),
    wood,
    chip: new THREE.MeshStandardMaterial({ color: '#1f5a37', roughness: 0.45, metalness: 0.15 }),
    can: new THREE.MeshStandardMaterial({ color: '#10243a', roughness: 0.45, metalness: 0.3 }),
  };
}

type Mesh = (geo: THREE.BufferGeometry, m: THREE.Material, x?: number, y?: number, z?: number, parent?: THREE.Object3D) => THREE.Mesh;

/**
 * The fan: a GPU cooler's axial fan, seen from inside the card. Dark all through: a black frame
 * with its corner screws, a black housing, nine smoked blades, and behind them the heat sink's fin
 * stack, plates in parallel across the opening. The light is the kind a rig builder adds: an LED
 * ring inside the housing and a lit hub, and the blades pick their colour up. No lamp; the frame
 * casts a little of the ring's colour onto the ceiling and nothing else.
 */
export function buildFan(M: DeckMats, mesh: Mesh, fine: boolean): { group: THREE.Group; blades: THREE.Group; rgb: { mat: THREE.MeshStandardMaterial; k: number; tint: boolean }[]; light: THREE.PointLight } {
  const group = new THREE.Group();
  const R = 3.0;
  const black = new THREE.MeshStandardMaterial({ color: '#0b100e', roughness: 0.55, metalness: 0.35 });
  const fin = new THREE.MeshStandardMaterial({ color: '#2a3431', roughness: 0.4, metalness: 0.8 });
  const led = new THREE.MeshStandardMaterial({ color: '#163a2a', emissive: '#5cff8a', emissiveIntensity: 1.4, roughness: 0.5 });
  const smoke = new THREE.MeshStandardMaterial({ color: '#101714', emissive: '#5cff8a', emissiveIntensity: 0.12, roughness: 0.35, metalness: 0.3, transparent: true, opacity: 0.86 });
  const rgb = [{ mat: led, k: 1.4, tint: true }, { mat: smoke, k: 0.12, tint: false }];
  // the frame: four bars round the opening, screws at the corners, the plate between frame and housing
  const W = R * 2.3, bar = (W - R * 2) / 2 + 0.1;
  for (const [x, z, bw, bd] of [[0, W / 2 - bar / 2, W, bar], [0, -W / 2 + bar / 2, W, bar], [W / 2 - bar / 2, 0, bar, W], [-W / 2 + bar / 2, 0, bar, W]] as const) mesh(rbox(bw, 0.22, bd, 0.03), black, x, 0.05, z, group).castShadow = false;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const screw = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 16), M.steel, sx * (W / 2 - 0.3), -0.065, sz * (W / 2 - 0.3), group); screw.castShadow = false;
    mesh(rbox(0.1, 0.012, 0.02, 0.004), black, sx * (W / 2 - 0.3), -0.085, sz * (W / 2 - 0.3), group).rotation.y = 0.6;
  }
  const hole = mesh(new THREE.RingGeometry(R + 0.02, W * 0.75, 64), new THREE.MeshStandardMaterial({ color: '#070c0a', roughness: 0.7, side: THREE.DoubleSide }), 0, -0.07, 0, group);
  hole.rotation.x = Math.PI / 2; hole.castShadow = false;
  const housing = mesh(new THREE.TorusGeometry(R, 0.14, 12, 72), black, 0, 0, 0, group); housing.rotation.x = Math.PI / 2;
  // the LED ring inside the housing, facing down
  const ring = mesh(new THREE.TorusGeometry(R - 0.17, 0.035, 8, 96), led, 0, -0.08, 0, group); ring.rotation.x = Math.PI / 2; noOutline(ring); ring.castShadow = false;
  // the heat sink behind the blades: the fin stack across the opening, and the dark of the card above it
  const finGeo = new THREE.BoxGeometry(0.02, 0.08, 1);
  const pitch = 0.12, cols: number[] = [];
  for (let x = -R + pitch; x < R - 0.05; x += pitch) if (R * R - x * x > 0.1) cols.push(x);
  const fins = new THREE.InstancedMesh(finGeo, fin, cols.length);
  const Mx = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3();
  cols.forEach((x, i) => { const half = Math.sqrt(R * R - x * x); fins.setMatrixAt(i, Mx.compose(pos.set(x, 0.06, 0), q, scl.set(1, 1, half * 2 - 0.04))); });
  fins.castShadow = fins.receiveShadow = false; group.add(fins);
  const back = mesh(new THREE.CircleGeometry(R, 48), black, 0, 0.095, 0, group); back.rotation.x = Math.PI / 2; back.castShadow = false; noOutline(back);
  // blades: a swept shape, extruded thin, pitched; smoked, lit from the hub
  const shape = new THREE.Shape();
  shape.moveTo(0.3, -0.18); shape.quadraticCurveTo(1.6, -0.9, R - 0.35, -0.3); shape.quadraticCurveTo(R - 0.2, 0.2, R - 0.55, 0.42); shape.quadraticCurveTo(1.3, 0.25, 0.3, 0.2); shape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.035, bevelEnabled: false });
  bladeGeo.rotateX(Math.PI / 2);
  const blades = new THREE.Group(); group.add(blades);
  for (let i = 0; i < 9; i++) {
    const b = new THREE.Mesh(bladeGeo, smoke);
    b.rotation.order = 'YXZ'; b.rotation.y = (i / 9) * Math.PI * 2; b.rotation.x = 0.42;   // yawed round the hub, then pitched about its own radial axis
    b.castShadow = fine; blades.add(b);
  }
  // the hub: black, a lit ring round its face, a copper badge in the middle
  mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.36, 32), black, 0, 0, 0, blades);
  const hubRing = mesh(new THREE.TorusGeometry(0.44, 0.035, 8, 48), led, 0, -0.19, 0, blades); hubRing.rotation.x = Math.PI / 2; noOutline(hubRing);
  mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.012, 24), M.copper, 0, -0.185, 0, blades).castShadow = false;
  // the struts that hold the motor, under the blades
  for (let i = 0; i < 2; i++) { const s = mesh(rbox(R * 2, 0.06, 0.09, 0.02), black, 0, -0.26, 0, group); s.rotation.y = (i / 2) * Math.PI + 0.3; s.castShadow = false; }
  const light = new THREE.PointLight('#5cff8a', 2.5, 9, 1.6); light.position.y = -0.5; group.add(light);
  return { group, blades, rgb, light };
}

/** The components along the skirting of `walls`. */
export function buildSkirting(M: DeckMats, mesh: Mesh, walls: THREE.Group[], glow: THREE.Material) {
  const parts: [wall: number, x: number, kind: 'cap' | 'choke' | 'smd', size: number][] = [
    // low on the walls, under the banks of terminals (whose feet are 0.86 up), in the gaps between them
    [0, -3.7, 'cap', 0.7], [0, 0, 'choke', 0.5], [6, 3.7, 'cap', 0.72], [6, 0, 'cap', 0.65], [6, -3.7, 'smd', 0.6],
    [5, -3.7, 'cap', 0.68], [5, 0, 'choke', 0.5], [5, 3.7, 'cap', 0.66], [1, 3.7, 'cap', 0.7], [1, 0, 'cap', 0.62], [1, -3.7, 'smd', 0.6],
    [2, 3.7, 'cap', 0.66], [4, -3.7, 'cap', 0.66], [2, 0, 'choke', 0.5], [4, 0, 'choke', 0.5],
  ];

  const chokeMat = new THREE.MeshStandardMaterial({ color: '#3a4a46', roughness: 0.7, metalness: 0.3 });
  for (const [k, x, kind, sz] of parts) {
    const w = walls[k];
    if (kind === 'cap') {
      mesh(new THREE.CylinderGeometry(0.22 * sz, 0.22 * sz, sz, 28), M.can, x, sz / 2, 0.5, w);
      mesh(new THREE.CylinderGeometry(0.2 * sz, 0.2 * sz, 0.03, 28), M.steel, x, sz + 0.01, 0.5, w);
      mesh(new THREE.BoxGeometry(0.3 * sz, 0.004, 0.03), M.frame, x, sz + 0.03, 0.5, w);
      mesh(new THREE.BoxGeometry(0.03, 0.004, 0.3 * sz), M.frame, x, sz + 0.03, 0.5, w);
      noOutline(mesh(new THREE.BoxGeometry(0.44 * sz, 0.05, 0.02), glow, x, sz * 0.72, 0.5 + 0.22 * sz, w));
    } else if (kind === 'choke') {
      mesh(rbox(sz, sz * 0.7, sz, 0.03), chokeMat, x, sz * 0.35, 0.55, w);
      mesh(new THREE.TorusGeometry(sz * 0.36, sz * 0.1, 8, 28), M.copper, x, sz * 0.72, 0.55, w).rotation.x = Math.PI / 2;
    } else {
      mesh(rbox(sz, 0.3, 0.45, 0.025), chokeMat, x, 0.15, 0.55, w);
      for (const s of [-1, 1]) mesh(rbox(0.08, 0.26, 0.4, 0.012), M.steel, x + s * (sz / 2 + 0.04), 0.13, 0.55, w);
    }
  }
}

/** The captain's step and the rail that curves behind it. Returns the lit parts to tint by condition. */
export function buildStepAndRail(M: DeckMats, mesh: Mesh, captain: THREE.Vector3, step: { r: number; h: number }, fine: boolean, edgeLit: THREE.Material, railLit: THREE.Material) {
  const s = mesh(new THREE.CylinderGeometry(step.r, step.r + 0.08, step.h, 48), new THREE.MeshStandardMaterial({ color: '#102018', roughness: 0.6, metalness: 0.3 }), captain.x, step.h / 2, captain.z);
  s.castShadow = false;
  const edge = mesh(new THREE.TorusGeometry(step.r + 0.04, 0.015, 6, 64), edgeLit, captain.x, step.h - 0.02, captain.z); edge.rotation.x = Math.PI / 2; noOutline(edge);
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) { const a = Math.PI * (0.5 - 0.58) + (i / 40) * Math.PI * 1.16; pts.push(new THREE.Vector3(captain.x + Math.cos(a) * 2.05, 0.98, captain.z + Math.sin(a) * 2.05)); }
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.045, 10), M.panel).castShadow = fine;
  for (const i of [0, 10, 20, 30, 40]) mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.98, 12), M.frame, pts[i].x, 0.49, pts[i].z);
  noOutline(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x, 0.9, p.z))), 48, 0.012, 6), railLit));
}

/** A wall screen's mount: a cream bezel with a dark inner frame, two brackets to the wall, an orange bar beneath. */
export function screenMount(M: DeckMats, mesh: Mesh, g: THREE.Group, w: number, h: number, { heavy = false } = {}) {
  const lip = heavy ? 0.3 : 0.18;
  const bezel = mesh(rbox(w + lip, h + lip, 0.1, 0.035), heavy ? M.frame : M.panel, 0, 0, 0, g); bezel.castShadow = false;
  const inner = mesh(rbox(w + 0.04, h + 0.04, 0.02, 0.006), M.frame, 0, 0, 0.05, g); inner.castShadow = false;
  for (const s of [-1, 1]) mesh(rbox(0.08, 0.3, 0.2, 0.015), M.steel, s * (w / 2 - 0.2), -h / 2 - lip / 2 + 0.08, -0.1, g);   // from the bezel's back into the wall
  mesh(rbox(w * 0.6, 0.05, 0.06, 0.012), M.orange, 0, -h / 2 - lip / 2 - 0.025, 0.02, g);   // tucked under the bezel's lower edge
}

/** The door: two cream leaves with an orange stripe, a lit seam between them, a keypad beside. */
export function buildDoor(M: DeckMats, mesh: Mesh, wall: THREE.Group, x: number, seam: THREE.Material) {
  const frame = mesh(rbox(1.9, 2.9, 0.14, 0.03), M.frame, x, 1.45, 0.02, wall); frame.castShadow = false;
  for (const s of [-1, 1]) {
    const leaf = mesh(rbox(0.84, 2.7, 0.06, 0.02), M.panel, x + s * 0.44, 1.35, 0.1, wall); leaf.castShadow = false;
    mesh(rbox(0.84, 0.12, 0.012, 0.004), M.orange, x + s * 0.44, 1.9, 0.134, wall).castShadow = false;
    mesh(rbox(0.5, 0.05, 0.01, 0.004), M.frame, x + s * 0.44, 0.9, 0.134, wall).castShadow = false;
  }
  noOutline(mesh(new THREE.BoxGeometry(0.03, 2.7, 0.02), seam, x, 1.35, 0.14, wall));
  mesh(rbox(0.22, 0.3, 0.05, 0.012), M.panel, x + 1.15, 1.4, 0.06, wall).castShadow = false;
  for (let i = 0; i < 3; i++) noOutline(mesh(new THREE.BoxGeometry(0.14, 0.05, 0.01), new THREE.MeshStandardMaterial({ color: '#301608', emissive: '#ff9966', emissiveIntensity: 0.5 }), x + 1.15, 1.48 - i * 0.08, 0.09, wall));
}

/** A stack of memory dies on the wall: `n` tiers of a dark package with copper pads, like HBM beside a GPU die. */
export function hbmStack(M: DeckMats, mesh: Mesh, wall: THREE.Group, x: number, y: number, n: number) {
  const dark = new THREE.MeshStandardMaterial({ color: '#0d1512', roughness: 0.5, metalness: 0.3 });
  mesh(rbox(0.9, 0.16 * n + 0.12, 0.06, 0.02), M.chip, x, y + (0.16 * n) / 2, 0.02, wall).castShadow = false;
  for (let i = 0; i < n; i++) {
    mesh(rbox(0.78, 0.11, 0.08, 0.015), dark, x, y + 0.08 + i * 0.16, 0.06, wall).castShadow = false;
    for (let p = -3; p <= 3; p++) mesh(rbox(0.05, 0.03, 0.024, 0.006), M.copper, x + p * 0.1, y + 0.08 + i * 0.16, 0.104, wall).castShadow = false;
  }
}

/** Motes of light rising from the core and fading, looping forever. */
export function buildMotes(at: THREE.Vector3, radius: number, count = 90) {
  const pos = new Float32Array(count * 3), seed = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) { seed[i * 2] = Math.random(); seed[i * 2 + 1] = Math.random(); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ map: glowTex(), size: 0.09, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, color: '#5cff8a', sizeAttenuation: true });
  const points = new THREE.Points(geo, mat);
  return {
    points,
    update(_dt: number, t: number, color: THREE.Color) {
      mat.color.lerp(color, 0.05);
      const a = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < count; i++) {
        const s0 = seed[i * 2], s1 = seed[i * 2 + 1];
        const life = ((t * (0.08 + s1 * 0.08) + s0) % 1), ang = s0 * Math.PI * 2 + t * 0.15, r = radius * (0.2 + s1 * 0.8) * (1 - life * 0.4);
        a.setXYZ(i, at.x + Math.cos(ang) * r, at.y + 0.25 + life * 2.2, at.z + Math.sin(ang) * r);
      }
      a.needsUpdate = true;
    },
  };
}
