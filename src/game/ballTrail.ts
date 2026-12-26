import * as THREE from 'three';
import type { BallColor } from './types';

const N = 16;
const WHITE_BALL_COLORS = {
  normal: [1, 1, 1, 0.3],
  topspin: [1, 0.3, 0.06, 0.75],
  slice: [0.1, 0.75, 1, 0.75],
  smash: [1, 0.78, 0.12, 0.85],
} as const;

const ORANGE_BALL_COLORS = {
  normal: [1, 0.93, 0.78, 0.32],
  topspin: [1, 0.18, 0.42, 0.82],
  slice: [0.05, 0.86, 0.96, 0.84],
  smash: [1, 0.96, 0.45, 0.9],
} as const;

/** Sabit halka tamponlu, kare başına allocation yapmayan top izi şeridi. */
export class BallTrail {
  private points = Array.from({ length: N }, () => new THREE.Vector3());
  private head = 0;
  private size = 0;
  private pos = new Float32Array(N * 6);
  private col = new Float32Array(N * 8);
  private color = [1, 1, 1, 0.3];
  private ballColor: BallColor = 'white';
  private dir = new THREE.Vector3();
  private side = new THREE.Vector3();
  private geo = new THREE.BufferGeometry();
  private mat = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  readonly mesh: THREE.Mesh;

  constructor() {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    const index: number[] = [];
    for (let i = 0; i < N - 1; i++) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    this.geo.setIndex(index);
    this.geo.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
  }

  setBallColor(color: BallColor): void {
    this.ballColor = color;
  }

  clear(): void {
    this.size = 0;
    this.geo.setDrawRange(0, 0);
  }

  update(
    ball: THREE.Vector3,
    camera: THREE.Vector3,
    spinX: number,
    kmh: number,
    dt: number,
    spinZ = 0,
  ): void {
    this.head = (this.head + 1) % N;
    this.points[this.head].copy(ball);
    this.size = Math.min(N, this.size + 1);
    const spinMag = Math.hypot(spinX, spinZ);
    const palette = this.ballColor === 'orange' ? ORANGE_BALL_COLORS : WHITE_BALL_COLORS;
    const target = kmh >= 85 ? palette.smash
      : spinX > 0.45 ? palette.topspin
      : spinX < -0.3 ? palette.slice
      : palette.normal;
    const k = 1 - Math.exp(-14 * dt);
    for (let c = 0; c < 4; c++) this.color[c] += (target[c] - this.color[c]) * k;
    const widthScale = Math.min(1.65, 1 + spinMag * 0.16 + Math.max(0, kmh - 60) / 140);
    const alphaBoost = Math.min(1.25, 0.9 + spinMag * 0.12);
    const hdrGain = kmh >= 85 ? 1.32 : spinMag > 0.5 ? Math.min(1.24, 1.0 + (spinMag - 0.5) * 0.35) : 1.0;

    for (let i = 0; i < this.size; i++) {
      const p = this.points[(this.head - i + N) % N];
      const q = this.points[(this.head - (i === this.size - 1 ? i - 1 : i + 1) + N) % N];
      const fade = 1 - i / N;
      this.dir.subVectors(p, q);
      if (i === this.size - 1) this.dir.negate();
      this.side.subVectors(camera, p).cross(this.dir).normalize().multiplyScalar(0.016 * widthScale * fade);
      const v = i * 6;
      this.pos[v] = p.x + this.side.x;
      this.pos[v + 1] = p.y + this.side.y;
      this.pos[v + 2] = p.z + this.side.z;
      this.pos[v + 3] = p.x - this.side.x;
      this.pos[v + 4] = p.y - this.side.y;
      this.pos[v + 5] = p.z - this.side.z;
      for (let e = 0; e < 2; e++) {
        const o = i * 8 + e * 4;
        this.col[o] = this.color[0] * hdrGain;
        this.col[o + 1] = this.color[1] * hdrGain;
        this.col[o + 2] = this.color[2] * hdrGain;
        this.col[o + 3] = Math.min(1, this.color[3] * alphaBoost) * fade;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.geo.setDrawRange(0, Math.max(0, this.size - 1) * 6);
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}
