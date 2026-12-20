import * as THREE from 'three';
import type { GhostBrideAI } from '../entities/GhostBrideAI';

// A separate shot with the same live skeleton. A wardrobe, wall, or the
// player's height can never put scenery between the lens and the face.
export class CaughtSequence {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(68, 1, 0.025, 5);
  private readonly eyes = new THREE.Vector3();
  private readonly rim = new THREE.DirectionalLight(0xff3930, 3.4);
  private time = 0;
  private parent: THREE.Object3D | null = null;

  constructor() {
    this.scene.background = new THREE.Color(0x100104);
    this.rim.position.set(1.25, 1.4, -1.6);
    this.scene.add(this.rim, new THREE.HemisphereLight(0xa9bdcf, 0x691511, 0.66));
  }

  get active() { return !!this.parent; }

  start(bride: GhostBrideAI) {
    this.time = 0;
    this.parent = bride.group.parent;
    this.scene.add(bride.group);
    bride.group.position.set(0,0,0);
    bride.group.rotation.set(0,0,0);
    bride.headGroup.rotation.set(0.12,0,-0.1);
    bride.prepareCloseUp();
  }

  stop(bride: GhostBrideAI) {
    if (!this.parent) return;
    this.parent.add(bride.group);
    bride.group.visible = false;
    this.parent = null;
  }

  render(dt: number, aspect: number, bride: GhostBrideAI, renderer: THREE.WebGLRenderer) {
    const last = this.time;
    const t = this.time += dt;
    const {smoothstep, lerp} = THREE.MathUtils;
    const pull = smoothstep(t, 0.19, 0.63);
    const snap = smoothstep(t, 0.76, 0.88);
    const shock = snap * (1 - smoothstep(t, 0.88, 1.05));
    bride.headGroup.rotation.set(
      0.14 - 0.13 * snap, 0.08 * (1 - pull),
      lerp(-0.12, 0.19, smoothstep(t,0.17,0.38)) - 0.26 * snap
    );
    bride.animateSilk(t,dt);
    bride.getFaceWorldPosition(this.eyes);
    this.camera.aspect = aspect;
    this.camera.position.set(0.018 * shock * Math.sin(t*79), 1.645, 0.82 - 0.18 * pull - 0.042 * snap);
    this.camera.lookAt(this.eyes.x, this.eyes.y - 0.018 + 0.009 * shock * Math.sin(95*t), this.eyes.z);
    const frame = lerp(0.72,0.29,pull) - 0.044 * snap;
    const height = Math.max(frame, (frame * 0.69) / aspect);
    this.camera.fov = 2 * Math.atan(height * 0.5 / (this.camera.position.z - this.eyes.z)) * 180 / Math.PI;
    this.camera.updateProjectionMatrix();
    this.rim.intensity = 3.4 + 5 * shock;
    bride.expression.update(dt,'caught',0,0,0,t - 0.54);
    renderer.render(this.scene, this.camera);
    return {
      black: 1 - smoothstep(t,0.12,0.2) + smoothstep(t,1.025,1.08),
      scream: last < 0.74 && t >= 0.74,
      whisper: last < 1.12 && t >= 1.12,
      done: t >= 1.32,
    };
  }
}
