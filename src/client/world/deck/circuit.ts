// Current running along the floor's traces: a plane over the board whose shader reads the glow map
// (red: a trace; green: how far along it; blue: its phase) and sends a packet of light down every
// route, with a faint steady glow behind it. Additive, so it reads as light in the copper.
import * as THREE from 'three';
import { circuitTex, laneTex } from './textures';

const VERT = /* glsl */ `
  varying vec2 vUv;
  uniform vec2 repeat;
  void main() { vUv = uv * repeat; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D map;
  uniform float time;
  uniform vec3 color;
  uniform float intensity;
  void main() {
    vec4 m = texture2D(map, vUv);
    if (m.r < 0.5) discard;
    float along = m.g, phase = m.b;
    // two packets per route, moving outward, each a short bright head with a tail
    float w = fract(along * 2.0 - time * 0.3 + phase);
    float packet = smoothstep(0.72, 0.96, w) * (1.0 - smoothstep(0.96, 1.0, w));
    float glow = 0.10 + packet * 1.1;
    gl_FragColor = vec4(color * glow * intensity, glow);
  }
`;

export interface Circuit { mesh: THREE.Mesh; update(dt: number, t: number, color: THREE.Color, intensity: number): void }

/** The current material over `map`, repeated `rx` by `ry`. Every material made here is driven by `tick`. */
const made: THREE.ShaderMaterial[] = [];
export function circuitMaterial(map: THREE.Texture, rx = 1, ry = 1, speed = 1) {
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG.replace('time * 0.3', `time * ${(0.3 * speed).toFixed(3)}`),
    uniforms: { map: { value: map }, time: { value: 0 }, color: { value: new THREE.Color('#5cff8a') }, intensity: { value: 1 }, repeat: { value: new THREE.Vector2(rx, ry) } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  made.push(mat);
  return mat;
}

/** Takes materials out of the tick (a chair's, when the chair goes). */
export function dropCircuits(mats: THREE.Material[]) { for (const m of mats) { const i = made.indexOf(m as THREE.ShaderMaterial); if (i >= 0) made.splice(i, 1); } }

/** Moves the current along in every circuit material, in the condition's color. */
export function tickCircuits(t: number, color: THREE.Color, intensity: number) {
  for (const m of made) { m.uniforms.time.value = t; (m.uniforms.color.value as THREE.Color).copy(color); m.uniforms.intensity.value = intensity; }
}

/** The glow plane for a floor of `radius`, its map repeated `repeat` times like the board's. */
export function buildCircuit(radius: number, sides: number, repeat: number): Circuit {
  made.length = 0;   // the floor is the first circuit of a new room: the old room's materials go
  const geo = new THREE.CircleGeometry(radius, sides);
  geo.rotateX(-Math.PI / 2);
  const mat = circuitMaterial(circuitTex(), repeat, repeat);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.006;
  mesh.renderOrder = 1;
  return { mesh, update(_dt, t, color, intensity) { tickCircuits(t, color, intensity); } };
}

/** A wall's glow: sparser routes over a `w` by `h` slab, the same current running through the silicon. */
export function wallCircuit(w: number, h: number, seed: number) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), circuitMaterial(circuitTex(512, seed, 22), w / 4, h / 4, 0.6));
  mesh.renderOrder = 1;
  return mesh;
}

let laneMap: THREE.Texture | null = null;
/** A lane from the core to a chair: a strip with one trace, current running outward along it. */
export function laneStrip(length: number, width = 0.07) {
  laneMap ||= laneTex();
  const geo = new THREE.PlaneGeometry(length, width);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, circuitMaterial(laneMap, 1, 1, 1.6));
  mesh.renderOrder = 1;
  return mesh;
}
