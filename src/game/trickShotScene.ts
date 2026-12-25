import * as THREE from 'three';
import { TABLE_HEIGHT } from './rules';
import {
  CUP_HEIGHT,
  CUP_RADIUS_BOTTOM,
  CUP_RADIUS_TOP,
  type TrickShotCupDef,
  type TrickShotLevel,
  type TrickShotObstacleDef,
  type TrickShotRingDef,
} from './trickShotLevels';

const MAX_CUPS = 12;
const MAX_RINGS = 4;
const MAX_OBSTACLES = 4;

interface PooledCup {
  group: THREE.Group;
  body: THREE.Mesh;
  rim: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  active: boolean;
  hit: boolean;
  def: TrickShotCupDef | null;
  baseX: number;
  baseY: number;
  baseZ: number;
  fallVelX: number;
  fallVelY: number;
  fallVelZ: number;
  rotVelX: number;
  rotVelZ: number;
  animTime: number;
}

interface PooledRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  active: boolean;
  passed: boolean;
  def: TrickShotRingDef | null;
  cx: number;
  cy: number;
  cz: number;
  radius: number;
}

interface PooledObstacle {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  active: boolean;
  def: TrickShotObstacleDef | null;
  cx: number;
  cy: number;
  cz: number;
  halfW: number;
  halfH: number;
  halfD: number;
}

export interface TrickShotCheckResult {
  hitCup: boolean;
  hitRing: boolean;
  hitObstacle: boolean;
  spinRejected: boolean;
  cupsHit: number;
  cupsTotal: number;
  ringsHit: number;
  ringsTotal: number;
  allCleared: boolean;
}

function segmentToPointDistSq(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  px: number,
  py: number,
  pz: number,
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const abLenSq = abx * abx + aby * aby + abz * abz;
  let t = 0;
  if (abLenSq > 1e-8) {
    t = ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / abLenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
  }
  const cx = ax + abx * t - px;
  const cy = ay + aby * t - py;
  const cz = az + abz * t - pz;
  return cx * cx + cy * cy + cz * cz;
}

/**
 * Pooled, zero-GC Three.js controller for Trick Shot cups, target rings, and moving obstacles.
 */
export class TrickShotSceneController {
  readonly group = new THREE.Group();
  private cups: PooledCup[] = [];
  private rings: PooledRing[] = [];
  private obstacles: PooledObstacle[] = [];
  private cupGeo: THREE.CylinderGeometry;
  private rimGeo: THREE.TorusGeometry;
  private rimMat: THREE.MeshStandardMaterial;
  private ringGeo: THREE.TorusGeometry;
  private obstacleGeo: THREE.BoxGeometry;
  private currentLevel: TrickShotLevel | null = null;
  private cupsTotal = 0;
  private ringsTotal = 0;

  constructor() {
    this.group.visible = false;

    this.cupGeo = new THREE.CylinderGeometry(
      CUP_RADIUS_TOP,
      CUP_RADIUS_BOTTOM,
      CUP_HEIGHT,
      18,
      1,
      true,
    );
    this.rimGeo = new THREE.TorusGeometry(CUP_RADIUS_TOP, 0.0045, 8, 18);
    this.rimGeo.rotateX(Math.PI / 2);
    this.rimMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.05,
    });

    for (let i = 0; i < MAX_CUPS; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xe11d48,
        roughness: 0.38,
        metalness: 0.04,
        side: THREE.DoubleSide,
      });
      const g = new THREE.Group();
      const body = new THREE.Mesh(this.cupGeo, mat);
      body.position.y = CUP_HEIGHT * 0.5;
      body.castShadow = true;
      const rim = new THREE.Mesh(this.rimGeo, this.rimMat);
      rim.position.y = CUP_HEIGHT;
      g.add(body, rim);
      g.visible = false;
      this.group.add(g);
      this.cups.push({
        group: g,
        body,
        rim,
        mat,
        active: false,
        hit: false,
        def: null,
        baseX: 0,
        baseY: TABLE_HEIGHT,
        baseZ: 0,
        fallVelX: 0,
        fallVelY: 0,
        fallVelZ: 0,
        rotVelX: 0,
        rotVelZ: 0,
        animTime: 0,
      });
    }

    this.ringGeo = new THREE.TorusGeometry(1, 0.075, 12, 32);
    for (let i = 0; i < MAX_RINGS; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.75,
        roughness: 0.25,
        metalness: 0.45,
      });
      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.rings.push({
        mesh,
        mat,
        active: false,
        passed: false,
        def: null,
        cx: 0,
        cy: TABLE_HEIGHT + 0.25,
        cz: -0.7,
        radius: 0.15,
      });
    }

    this.obstacleGeo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < MAX_OBSTACLES; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        emissive: 0x0f172a,
        emissiveIntensity: 0.2,
        roughness: 0.55,
        metalness: 0.25,
      });
      const mesh = new THREE.Mesh(this.obstacleGeo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.visible = false;
      this.group.add(mesh);
      this.obstacles.push({
        mesh,
        mat,
        active: false,
        def: null,
        cx: 0,
        cy: TABLE_HEIGHT + 0.15,
        cz: -0.6,
        halfW: 0.15,
        halfH: 0.12,
        halfD: 0.025,
      });
    }
  }

  public loadLevel(level: TrickShotLevel): void {
    this.currentLevel = level;
    this.cupsTotal = Math.min(MAX_CUPS, level.cups.length);
    this.ringsTotal = Math.min(MAX_RINGS, level.rings.length);

    for (let i = 0; i < this.cups.length; i++) {
      const c = this.cups[i];
      if (i < this.cupsTotal) {
        const def = level.cups[i];
        c.active = true;
        c.hit = false;
        c.def = def;
        c.baseX = def.x;
        c.baseY = TABLE_HEIGHT + (def.yOffset ?? 0);
        c.baseZ = def.z;
        c.fallVelX = 0;
        c.fallVelY = 0;
        c.fallVelZ = 0;
        c.rotVelX = 0;
        c.rotVelZ = 0;
        c.animTime = 0;
        c.mat.color.setHex(def.color ?? 0xe11d48);
        c.mat.opacity = 1;
        c.mat.transparent = false;
        c.group.position.set(c.baseX, c.baseY, c.baseZ);
        c.group.rotation.set(0, 0, 0);
        c.group.visible = true;
      } else {
        c.active = false;
        c.hit = false;
        c.def = null;
        c.group.visible = false;
      }
    }

    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (i < this.ringsTotal) {
        const def = level.rings[i];
        r.active = true;
        r.passed = false;
        r.def = def;
        r.cx = def.x;
        r.cy = TABLE_HEIGHT + def.yOffset;
        r.cz = def.z;
        r.radius = def.radius;
        r.mesh.position.set(r.cx, r.cy, r.cz);
        r.mesh.scale.setScalar(r.radius);
        r.mat.color.setHex(0xfbbf24);
        r.mat.emissive.setHex(0xf59e0b);
        r.mat.emissiveIntensity = 0.78;
        r.mesh.visible = true;
      } else {
        r.active = false;
        r.passed = false;
        r.def = null;
        r.mesh.visible = false;
      }
    }

    const obsCount = Math.min(MAX_OBSTACLES, level.obstacles.length);
    for (let i = 0; i < this.obstacles.length; i++) {
      const o = this.obstacles[i];
      if (i < obsCount) {
        const def = level.obstacles[i];
        o.active = true;
        o.def = def;
        o.cx = def.x;
        o.cy = TABLE_HEIGHT + def.yOffset;
        o.cz = def.z;
        o.halfW = def.width * 0.5;
        o.halfH = def.height * 0.5;
        o.halfD = (def.depth ?? 0.045) * 0.5;
        o.mesh.position.set(o.cx, o.cy, o.cz);
        o.mesh.scale.set(def.width, def.height, def.depth ?? 0.045);
        o.mesh.visible = true;
      } else {
        o.active = false;
        o.def = null;
        o.mesh.visible = false;
      }
    }

    this.group.visible = true;
  }

  public hide(): void {
    this.group.visible = false;
    this.currentLevel = null;
  }

  public getProgress(): {
    cupsHit: number;
    cupsTotal: number;
    ringsHit: number;
    ringsTotal: number;
    allCleared: boolean;
  } {
    let cupsHit = 0;
    for (let i = 0; i < this.cupsTotal; i++) {
      if (this.cups[i].hit) cupsHit++;
    }
    let ringsHit = 0;
    for (let i = 0; i < this.ringsTotal; i++) {
      if (this.rings[i].passed) ringsHit++;
    }
    const total = this.cupsTotal + this.ringsTotal;
    return {
      cupsHit,
      cupsTotal: this.cupsTotal,
      ringsHit,
      ringsTotal: this.ringsTotal,
      allCleared: total > 0 && cupsHit === this.cupsTotal && ringsHit === this.ringsTotal,
    };
  }

  public update(dt: number, simTime: number): void {
    if (!this.group.visible || !this.currentLevel) return;

    for (let i = 0; i < this.obstacles.length; i++) {
      const o = this.obstacles[i];
      if (!o.active || !o.def) continue;
      const amp = o.def.moveAmp ?? 0;
      const speed = o.def.moveSpeed ?? 0;
      const phase = o.def.phase ?? 0;
      const offset = amp > 0 && speed > 0 ? Math.sin(simTime * speed + phase) * amp : 0;
      o.cx = o.def.x + (o.def.moveAxis === 'x' ? offset : 0);
      o.cy = TABLE_HEIGHT + o.def.yOffset + (o.def.moveAxis === 'y' ? offset : 0);
      o.cz = o.def.z;
      o.mesh.position.set(o.cx, o.cy, o.cz);
    }

    for (let i = 0; i < this.cupsTotal; i++) {
      const c = this.cups[i];
      if (!c.active || !c.hit) continue;
      c.animTime += dt;
      if (c.animTime < 1.6) {
        c.fallVelY -= 8.4 * dt;
        c.group.position.x += c.fallVelX * dt;
        c.group.position.y += c.fallVelY * dt;
        c.group.position.z += c.fallVelZ * dt;
        if (c.group.position.y < TABLE_HEIGHT + 0.032 && Math.abs(c.group.position.z) < 1.42) {
          c.group.position.y = TABLE_HEIGHT + 0.032;
          c.fallVelY = Math.abs(c.fallVelY) * 0.28;
          c.fallVelX *= 0.72;
          c.fallVelZ *= 0.72;
        }
        c.group.rotation.x += c.rotVelX * dt;
        c.group.rotation.z += c.rotVelZ * dt;
        if (c.animTime > 0.95) {
          c.mat.transparent = true;
          c.mat.opacity = Math.max(0, 1 - (c.animTime - 0.95) / 0.65);
        }
      } else {
        c.group.visible = false;
      }
    }

    for (let i = 0; i < this.ringsTotal; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      if (!r.passed) {
        r.mesh.scale.setScalar(r.radius * (1 + Math.sin(simTime * 3.4 + i) * 0.03));
      }
    }
  }

  public checkBall(
    prevPos: { x: number; y: number; z: number },
    curPos: { x: number; y: number; z: number },
    ballVel: { x: number; y: number; z: number },
    ballRadius: number,
    spinOk: boolean,
  ): TrickShotCheckResult {
    let hitCup = false;
    let hitRing = false;
    let hitObstacle = false;
    let spinRejected = false;

    // 1) Obstacles (always block/deflect even if spin requirement wasn't met)
    for (let i = 0; i < this.obstacles.length; i++) {
      const o = this.obstacles[i];
      if (!o.active) continue;
      const dx = curPos.x - o.cx;
      const dy = curPos.y - o.cy;
      const dz = curPos.z - o.cz;
      if (
        Math.abs(dx) <= o.halfW + ballRadius &&
        Math.abs(dy) <= o.halfH + ballRadius &&
        Math.abs(dz) <= o.halfD + ballRadius
      ) {
        hitObstacle = true;
        if (prevPos.z > o.cz + o.halfD) {
          ballVel.z = Math.abs(ballVel.z) * 0.72;
          curPos.z = o.cz + o.halfD + ballRadius + 0.005;
        } else if (prevPos.z < o.cz - o.halfD) {
          ballVel.z = -Math.abs(ballVel.z) * 0.72;
          curPos.z = o.cz - o.halfD - ballRadius - 0.005;
        } else {
          ballVel.y = Math.abs(ballVel.y) * 0.65;
        }
      }
    }

    // 2) Cups (swept segment distance against cup vertical axis center)
    const hitRadius = CUP_RADIUS_TOP + ballRadius + 0.022;
    const hitRadiusSq = hitRadius * hitRadius;
    for (let i = 0; i < this.cupsTotal; i++) {
      const c = this.cups[i];
      if (!c.active || c.hit) continue;
      const midY = c.baseY + CUP_HEIGHT * 0.52;
      const dSq = segmentToPointDistSq(
        prevPos.x,
        prevPos.y,
        prevPos.z,
        curPos.x,
        curPos.y,
        curPos.z,
        c.baseX,
        midY,
        c.baseZ,
      );
      if (dSq <= hitRadiusSq) {
        if (!spinOk) {
          spinRejected = true;
          continue;
        }
        c.hit = true;
        c.animTime = 0;
        const speed = Math.max(1.2, Math.hypot(ballVel.x, ballVel.z));
        c.fallVelX = (ballVel.x / speed) * 1.15 + (c.baseX - curPos.x) * 3.5;
        c.fallVelY = 1.45;
        c.fallVelZ = (ballVel.z / speed) * 1.45 - 0.65;
        c.rotVelX = -6.2 - Math.random() * 2.5;
        c.rotVelZ = (c.baseX >= curPos.x ? -1 : 1) * (4.2 + Math.random() * 2.2);
        hitCup = true;

        // Also knock any pyramid cup stacked directly above this cup
        for (let j = 0; j < this.cupsTotal; j++) {
          const upper = this.cups[j];
          if (
            j !== i &&
            upper.active &&
            !upper.hit &&
            upper.baseY > c.baseY + 0.05 &&
            Math.hypot(upper.baseX - c.baseX, upper.baseZ - c.baseZ) < 0.14
          ) {
            upper.hit = true;
            upper.animTime = 0;
            upper.fallVelX = (Math.random() - 0.5) * 0.9;
            upper.fallVelY = 0.85;
            upper.fallVelZ = c.fallVelZ * 0.55;
            upper.rotVelX = -5.0;
            upper.rotVelZ = (Math.random() < 0.5 ? -1 : 1) * 4.5;
          }
        }
      }
    }

    // 3) Rings (plane crossing detection inside inner radius)
    for (let i = 0; i < this.ringsTotal; i++) {
      const r = this.rings[i];
      if (!r.active || r.passed) continue;
      const crossedZ =
        (prevPos.z >= r.cz && curPos.z <= r.cz) ||
        (prevPos.z <= r.cz && curPos.z >= r.cz);
      if (crossedZ) {
        const dz = curPos.z - prevPos.z;
        const t = Math.abs(dz) > 1e-6 ? THREE.MathUtils.clamp((r.cz - prevPos.z) / dz, 0, 1) : 0.5;
        const ix = prevPos.x + (curPos.x - prevPos.x) * t;
        const iy = prevPos.y + (curPos.y - prevPos.y) * t;
        const dist = Math.hypot(ix - r.cx, iy - r.cy);
        if (dist <= r.radius + ballRadius * 0.5) {
          if (!spinOk) {
            spinRejected = true;
            continue;
          }
          r.passed = true;
          r.mat.color.setHex(0x34d399);
          r.mat.emissive.setHex(0x10b981);
          r.mat.emissiveIntensity = 1.25;
          r.mesh.scale.setScalar(r.radius * 1.12);
          hitRing = true;
        }
      }
    }

    const prog = this.getProgress();
    return {
      hitCup,
      hitRing,
      hitObstacle,
      spinRejected,
      ...prog,
    };
  }

  public dispose(): void {
    this.cupGeo.dispose();
    this.rimGeo.dispose();
    this.rimMat.dispose();
    this.ringGeo.dispose();
    this.obstacleGeo.dispose();
    for (const c of this.cups) c.mat.dispose();
    for (const r of this.rings) r.mat.dispose();
    for (const o of this.obstacles) o.mat.dispose();
  }
}
