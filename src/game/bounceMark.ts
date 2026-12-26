import * as THREE from 'three';

export const MAX_BOUNCE_MARKS = 10;

export interface BounceMarkInput {
  x: number;
  z: number;
  velX?: number;
  velZ?: number;
  speedSq: number;
  spinX: number;
  spinZ: number;
  impact?: number;
  halfWidth: number;
  halfLength: number;
}

export interface BounceMarkDescriptor {
  spawn: boolean;
  opacity: number;
  lengthScale: number;
  widthScale: number;
  angleRad: number;
  maxLifeSec: number;
  colorHex: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Pure gating & styling logic for subtle ball-on-table friction marks.
 * Ignores out-of-bounds hits and very gentle rolls/taps so the table stays clean.
 */
export function evaluateBounceMark(input: BounceMarkInput): BounceMarkDescriptor {
  const spinMag = Math.hypot(input.spinX, input.spinZ);
  const impact = input.impact ?? 0;

  // Reject anything outside the table playing surface
  if (
    !Number.isFinite(input.x) ||
    !Number.isFinite(input.z) ||
    Math.abs(input.x) > input.halfWidth - 0.02 ||
    Math.abs(input.z) > input.halfLength - 0.02
  ) {
    return {
      spawn: false,
      opacity: 0,
      lengthScale: 1,
      widthScale: 1,
      angleRad: 0,
      maxLifeSec: 1,
      colorHex: 0xf1f5f9,
    };
  }

  // Reject gentle rolls / weak drops so the table never gets cluttered
  const isStrongEnough = input.speedSq >= 13.5 || spinMag >= 0.36 || impact >= 1.45;
  if (!isStrongEnough) {
    return {
      spawn: false,
      opacity: 0,
      lengthScale: 1,
      widthScale: 1,
      angleRad: 0,
      maxLifeSec: 1,
      colorHex: 0xf1f5f9,
    };
  }

  const speedNorm = clamp((input.speedSq - 10) / 50, 0, 1);
  const spinNorm = clamp(spinMag / 2.2, 0, 1);
  const energy = clamp(speedNorm * 0.65 + spinNorm * 0.45 + clamp(impact / 6, 0, 0.3), 0, 1);

  const vx = input.velX ?? 0;
  const vz = input.velZ ?? 0;
  const angleRad = Math.hypot(vx, vz) > 0.15 ? Math.atan2(vx, vz) : 0;

  let colorHex = 0xeff4fc; // subtle matte chalk/scuff highlight
  if (speedNorm > 0.68) {
    colorHex = 0xfef3c7; // warm fast smash impression
  } else if (input.spinX > 0.5) {
    colorHex = 0xfde2e4; // faint topspin kiss
  } else if (input.spinX < -0.5) {
    colorHex = 0xdff7f4; // faint backspin kiss
  }

  return {
    spawn: true,
    opacity: 0.14 + energy * 0.2,
    lengthScale: 0.95 + energy * 0.72,
    widthScale: 0.8 + energy * 0.24,
    angleRad,
    maxLifeSec: 1.05 + energy * 1.25, // ~1.05..2.30s fade-out
    colorHex,
  };
}

interface MarkSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  baseOpacity: number;
}

/**
 * Fixed-size, zero-allocation pooled decal layer for subtle ball friction marks
 * on the table surface (sits cleanly beneath expanding bounceRings).
 */
export class TableBounceMarksPool {
  private readonly slots: MarkSlot[] = [];
  private readonly geo: THREE.PlaneGeometry;
  private cursor = 0;

  constructor(scene: THREE.Scene, markTexture: THREE.Texture, poolSize = MAX_BOUNCE_MARKS) {
    this.geo = new THREE.PlaneGeometry(0.056, 0.056);
    for (let i = 0; i < poolSize; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: markTexture,
        color: 0xeff4fc,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new THREE.Mesh(this.geo, mat);
      mesh.rotation.order = 'YXZ';
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      mesh.renderOrder = 1;
      scene.add(mesh);
      this.slots.push({
        mesh,
        mat,
        life: 0,
        maxLife: 1.5,
        baseOpacity: 0.2,
      });
    }
  }

  public spawn(input: BounceMarkInput, tableHeight: number): boolean {
    const desc = evaluateBounceMark(input);
    if (!desc.spawn) return false;

    const slot = this.slots[this.cursor];
    this.cursor = (this.cursor + 1) % this.slots.length;
    slot.mesh.visible = true;
    slot.mesh.position.set(input.x, tableHeight + 0.0022, input.z);
    slot.mesh.rotation.set(-Math.PI / 2, desc.angleRad, 0);
    slot.mesh.scale.set(desc.widthScale, desc.lengthScale, 1);
    slot.mat.color.setHex(desc.colorHex);
    slot.mat.opacity = desc.opacity;
    slot.baseOpacity = desc.opacity;
    slot.life = 0;
    slot.maxLife = desc.maxLifeSec;
    return true;
  }

  public update(dt: number): void {
    const safeDt = Math.max(0, Math.min(0.1, dt));
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (!s.mesh.visible) continue;
      s.life += safeDt;
      if (s.life >= s.maxLife) {
        s.mesh.visible = false;
        s.mat.opacity = 0;
        continue;
      }
      // Smooth cubic fade-out so marks linger lightly then disappear cleanly
      const rem = 1 - s.life / s.maxLife;
      s.mat.opacity = s.baseOpacity * rem * rem;
    }
  }

  public clear(): void {
    for (let i = 0; i < this.slots.length; i++) {
      this.slots[i].mesh.visible = false;
      this.slots[i].mat.opacity = 0;
      this.slots[i].life = 0;
    }
  }

  public dispose(): void {
    for (let i = 0; i < this.slots.length; i++) {
      this.slots[i].mesh.parent?.remove(this.slots[i].mesh);
      this.slots[i].mat.dispose();
    }
    this.geo.dispose();
  }
}
