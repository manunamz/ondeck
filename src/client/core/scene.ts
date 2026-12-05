/**
 * The renderer, the scene and the camera, and the ink outlines drawn over the crew. What's in the
 * scene is up to the room (core/rooms.ts) and the features.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';
import type { Quality } from '../../shared/types';
import type { ScreenPoint } from './context';

export interface Stage {
  readonly canvas: HTMLCanvasElement;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  fovBase: number;
  quality: Quality;
  setQuality(q: Quality): void;
  resize(): void;
  project(v: THREE.Vector3, out?: ScreenPoint): ScreenPoint;
  outline(o: THREE.Object3D): void;
}

export function createStage(canvas: HTMLCanvasElement): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const effect = new OutlineEffect(renderer, { defaultThickness: 0.0032, defaultColor: [0.05, 0.07, 0.1] });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, 1, 0.05, 120);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const stage: Stage = {
    canvas, renderer, scene, camera,
    fovBase: 58,
    quality: 'high',
    setQuality(q) {
      stage.quality = q;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q === 'high' ? 2 : q === 'medium' ? 1.5 : 1));
      renderer.shadowMap.enabled = q !== 'low';
      stage.resize();
    },
    resize() {
      const w = window.innerWidth, h = window.innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      stage.fovBase = w / h < 0.8 ? 76 : w / h < 1.2 ? 66 : 58;
      camera.updateProjectionMatrix();
    },
    project(v, out = { x: 0, y: 0, visible: false }) {
      const p = v.clone().project(camera);
      out.visible = p.z < 1 && p.z > -1;
      out.x = (p.x * 0.5 + 0.5) * window.innerWidth;
      out.y = (-p.y * 0.5 + 0.5) * window.innerHeight;
      out.behind = p.z >= 1;
      return out;
    },
    outline(o) { effect.renderOutline(o as THREE.Scene, camera); },
  };
  return stage;
}
