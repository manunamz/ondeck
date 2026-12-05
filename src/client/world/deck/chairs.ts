// The crew's chairs: the ops room's tulip, cut low at the front, with its orange cushions and the
// glyph pad on the right arm, but built the way a GPU is cooled. The shell is the chip from the
// wisp logo, a green package, and it stands on that chip's pins in a socket (a plate with a grid
// of gold pads and a retention lever). Round the back the shell is finned like a cooler, a stack
// of thin plates following the tulip's flare, with two copper heat pipes rising from the chip up
// through them. The back is kept low so whoever's in it shows head and shoulders from behind; the
// crew sit on the cushion (CHAIR.seatY), and yours is the one you look out from.
import * as THREE from 'three';
import { rbox } from '../util';
import { circuitMaterial } from './circuit';
import { circuitTex, padTex } from './textures';

/** Where a wisp's root goes to sit on the cushion, how high the back comes up, the floor it takes. */
export const CHAIR = { seatY: 0.74, backTop: 0.84, footprint: 0.6 };   // seated high enough that the tunic clears the rim

/** The parts of a chair that run hot when whoever's in it is busy, and its circuit materials (to hand back when the chair goes). */
export interface ChairHeat { fins: THREE.MeshStandardMaterial; pipes: THREE.MeshStandardMaterial; chip: THREE.MeshStandardMaterial; circuits: THREE.Material[] }

let padT: THREE.Texture | null = null;
let mats: Record<'shell' | 'shellIn' | 'cream' | 'chip' | 'rim' | 'pin' | 'dot' | 'socket' | 'fin', THREE.MeshStandardMaterial> | null = null;
let padGeo: THREE.CylinderGeometry | null = null;

const SEAT = 0.42, CHIP = 0.3;
/** The tulip's radius at height `y`: the stem, then the flare out to the arms and the back. */
const PROFILE: [r: number, y: number][] = [[0.08, SEAT - 0.02], [0.3, SEAT - 0.01], [0.36, SEAT + 0.03], [0.4, SEAT + 0.2], [0.46, CHAIR.backTop - 0.1], [0.5, CHAIR.backTop]];
function radiusAt(y: number) {
  for (let i = 1; i < PROFILE.length; i++) {
    const [r0, y0] = PROFILE[i - 1], [r1, y1] = PROFILE[i];
    if (y <= y1) return r0 + (r1 - r0) * Math.max(0, (y - y0) / (y1 - y0));
  }
  return PROFILE[PROFILE.length - 1][0];
}

/** How far up the back rises: full in the middle of the back (-z in lathe space), nothing at the wings or below the arms. */
const BUMP = 0.1;
function backWeight(x: number, z: number, y: number) {
  const r = Math.hypot(x, z);
  const across = r > 0.001 ? Math.max(0, -z / r) : 0;              // 1 at the middle of the back, 0 at the sides
  const up = Math.min(1, Math.max(0, (y - SEAT - 0.1) / (CHAIR.backTop - SEAT - 0.1)));
  return across ** 3 * up * up;
}
/** Lifts the lathe's rim in the middle of the back. */
function raiseBack(geo: THREE.BufferGeometry) {
  const p = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setY(i, y + BUMP * backWeight(x, z, y)); }
  p.needsUpdate = true; geo.computeVertexNormals();
}

/** A cooler fin: a flat arc from radius `r0` to `r1`, `width` radians round the back (+z), `thick` tall. */
function finGeo(r0: number, r1: number, width: number, thick: number) {
  const s = new THREE.Shape();
  // shape y becomes -z once laid flat, so the back (+z) is at -π/2
  s.absarc(0, 0, r1, -Math.PI / 2 - width / 2, -Math.PI / 2 + width / 2, false);
  s.absarc(0, 0, r0, -Math.PI / 2 + width / 2, -Math.PI / 2 - width / 2, true);
  const geo = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.25, bevelSize: 0.004, bevelSegments: 2 });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/** One chair, facing -z. */
export function buildChair({ cushion = 0xff5a1f, captain = false }: { cushion?: number; captain?: boolean } = {}) {
  const g = new THREE.Group();
  if (captain) g.scale.setScalar(1.14);
  mats ||= {
    shell: new THREE.MeshStandardMaterial({ color: '#1f5a37', roughness: 0.45, metalness: 0.15 }),
    shellIn: new THREE.MeshStandardMaterial({ color: '#1f5a37', roughness: 0.45, metalness: 0.15, side: THREE.DoubleSide }),
    cream: new THREE.MeshStandardMaterial({ color: '#f4efe6', roughness: 0.4, metalness: 0.02 }),
    chip: new THREE.MeshStandardMaterial({ color: '#1f5a37', roughness: 0.45, metalness: 0.15 }),
    rim: new THREE.MeshStandardMaterial({ color: '#3f9460', roughness: 0.4, metalness: 0.2 }),
    pin: new THREE.MeshStandardMaterial({ color: '#e0a366', roughness: 0.3, metalness: 0.85 }),
    dot: new THREE.MeshStandardMaterial({ color: '#f4efe6', roughness: 0.5 }),
    socket: new THREE.MeshStandardMaterial({ color: '#12301f', roughness: 0.5, metalness: 0.2 }),
    fin: new THREE.MeshStandardMaterial({ color: '#c9d0d6', roughness: 0.35, metalness: 0.8 }),   // the consoles' pedestals, the same stock
  };
  const orange = new THREE.MeshStandardMaterial({ color: cushion, roughness: 0.9, side: THREE.DoubleSide });
  // this chair's own copies of what glows when it runs hot
  const heat: ChairHeat = { fins: mats.fin.clone(), pipes: mats.pin.clone(), chip: mats.chip.clone(), circuits: [] };
  g.userData.heat = heat;
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };

  // the socket: a plate with a grid of gold pads around the chip's footprint, a lever on the right
  add(rbox(0.76, 0.04, 0.76, 0.014), mats.socket, 0, 0.02, 0);
  add(rbox(0.78, 0.012, 0.78, 0.005), mats.rim, 0, 0.044, 0);
  // current along the socket's traces, like the floor's
  const traces = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.72), circuitMaterial(circuitTex(256, 11, 9), 1, 1, 1.3));
  traces.rotation.x = -Math.PI / 2; traces.position.y = 0.052; traces.renderOrder = 1; traces.userData.outlineParameters = { visible: false }; g.add(traces);
  heat.circuits.push(traces.material);
  padGeo ||= new THREE.CylinderGeometry(0.012, 0.012, 0.012, 6);
  const pads = new THREE.InstancedMesh(padGeo, mats.pin, 64);
  const Mx = new THREE.Matrix4(); let n = 0;
  for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) {
    if (i >= 2 && i <= 7 && j >= 2 && j <= 7) continue;   // the chip sits over the middle
    Mx.setPosition(-0.315 + i * 0.07, 0.05, -0.315 + j * 0.07); pads.setMatrixAt(n++, Mx);
  }
  pads.castShadow = false; g.add(pads);
  const lever = add(rbox(0.03, 0.03, 0.5, 0.012), mats.fin, 0.355, 0.06, 0.05); lever.rotation.x = -0.1;   // on the plate, not past its edge
  add(rbox(0.03, 0.03, 0.08, 0.012), mats.fin, 0.355, 0.065, -0.24);

  // the chip the chair stands on: the wisp logo's package, pin-one dot, eight copper pins to the socket
  add(rbox(0.56, 0.09, 0.56, 0.02), heat.chip, 0, CHIP, 0);
  add(rbox(0.6, 0.016, 0.6, 0.006), mats.rim, 0, CHIP + 0.05, 0);
  add(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 12), mats.dot, -0.22, CHIP + 0.062, -0.2);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const z = -0.21 + i * 0.14;
    add(rbox(0.04, CHIP - 0.09, 0.06, 0.008), mats.pin, s * 0.3, 0.05 + (CHIP - 0.09) / 2, z);
  }
  // the stem: a copper block on the chip, the cooler's base
  add(new THREE.CylinderGeometry(0.1, 0.13, 0.1, 20), mats.pin, 0, CHIP + 0.1, 0);

  // the tulip: the package again, a lathe from the stem up and out to the arms, the front open
  // the back rises in the middle, the way the bridge's chairs do, and stays low at the wings
  const profile = PROFILE.map(([x, y]) => new THREE.Vector2(x, y));
  const tubGeo = new THREE.LatheGeometry(profile, 48, Math.PI * 0.32, Math.PI * 1.36);
  raiseBack(tubGeo);
  const tub = add(tubGeo, mats.shellIn);
  tub.rotation.y = Math.PI; tub.scale.z = 1.08;
  add(new THREE.CylinderGeometry(0.36, 0.3, 0.06, 36), mats.shell, 0, SEAT, 0).scale.z = 1.08;
  // the cooler: fins stacked up the back, each following the shell's flare, and two heat pipes
  // rising from the chip's copper up through them
  for (let y = SEAT + 0.09; y < CHAIR.backTop; y += 0.065) {
    const r = radiusAt(y);
    const fin = add(finGeo(r + 0.005, r + 0.085, Math.PI * 1.02, 0.012), heat.fins, 0, y, 0);
    fin.scale.z = 1.08;
  }
  for (const s of [-1, 1]) {
    const pts = [new THREE.Vector3(s * 0.06, CHIP + 0.1, 0.1), new THREE.Vector3(s * 0.09, SEAT - 0.02, 0.22)];
    for (let y = SEAT + 0.04; y <= CHAIR.backTop + 0.04; y += 0.1) { const r = radiusAt(Math.min(y, CHAIR.backTop)) + 0.05; pts.push(new THREE.Vector3(s * Math.sin(0.2) * r, y, Math.cos(0.2) * r * 1.08)); }
    const pipe = add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.022, 8), heat.pipes);
    pipe.castShadow = false;
    const end = pts[pts.length - 1];
    add(new THREE.SphereGeometry(0.022, 8, 6), heat.pipes, end.x, end.y, end.z);
  }
  // the arms: the rim thickens where the hands rest, in the room's cream, the glyph pad on the right
  for (const s of [-1, 1]) {
    const arm = add(rbox(0.1, 0.05, 0.3, 0.018), mats.cream, s * 0.36, SEAT + 0.26, -0.12);
    arm.rotation.z = s * 0.08;
    if (s === 1 || captain) {
      add(rbox(0.1, 0.012, 0.18, 0.005), mats.dot, s * 0.36, SEAT + 0.29, -0.12).rotation.x = -0.2;
      padT ||= padTex();
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.16), new THREE.MeshBasicMaterial({ map: padT }));
      face.rotation.x = -Math.PI / 2 - 0.2; face.position.set(s * 0.36, SEAT + 0.297, -0.12);
      g.add(face);
    } else {
      add(rbox(0.08, 0.012, 0.16, 0.005), orange, s * 0.36, SEAT + 0.29, -0.12).rotation.x = -0.2;
    }
  }
  // the cushions: a round seat pad and a curved back pad inside the shell
  add(new THREE.CylinderGeometry(0.31, 0.31, 0.07, 36), orange, 0, SEAT + 0.065, 0.02).scale.z = 1.05;
  const backPad = add(new THREE.CylinderGeometry(0.445, 0.375, 0.26, 36, 1, true, -Math.PI * 0.25, Math.PI * 0.5), orange, 0, SEAT + 0.25, 0);
  backPad.scale.z = 1.08;   // centred on +z: the back, a hair inside the shell so it reads as padding on it
  // a small headrest pad where the back rises
  const headPad = add(new THREE.CylinderGeometry(0.47, 0.47, 0.11, 24, 1, true, -Math.PI * 0.13, Math.PI * 0.26), orange, 0, CHAIR.backTop + 0.01, 0);
  headPad.scale.z = 1.08;
  // a copper rim along the top edge, following the rise
  const rimPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 48; i++) { const th = Math.PI * 0.32 + (i / 48) * Math.PI * 1.36; const v = new THREE.Vector3(0.5 * Math.sin(th), CHAIR.backTop + 0.01, 0.5 * Math.cos(th)); v.y += BUMP * backWeight(v.x, v.z, v.y); rimPts.push(v); }
  const rim = add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rimPts), 64, 0.014, 8), mats.pin);
  rim.rotation.y = Math.PI; rim.scale.z = 1.08; rim.castShadow = false;
  return g;
}
