import { BALL_RADIUS, GRAVITY, NET_HEIGHT, TABLE_HALF_W, TABLE_HEIGHT, applySpinOnBounce, getTableSideAt } from './rules';

export interface Vec3 { x: number; y: number; z: number }

export interface NetCollisionResult {
  hit: boolean;
  grazed: boolean;
}

export interface TableBounceResult {
  side: 'player' | 'opponent';
  impact: number;
  spinZ: number;
  spinX: number;
}

/** Topspin (spinX > 0) aşağı çökme, backspin (spinX < 0) süzülme kuvveti. */
export const SPIN_X_MAGNUS_ACCEL = 1.15;

/** Yerçekimi, yanal/dikey Magnus spin sapması ve üstel hava direnci. pos ve vel yerinde güncellenir. */
export function integrateBall(pos: Vec3, vel: Vec3, spinZ: number, dt: number, spinX = 0): void {
  vel.y += (GRAVITY - spinX * SPIN_X_MAGNUS_ACCEL) * dt;
  vel.x += spinZ * dt * 0.55;
  const drag = Math.exp(-0.08 * dt);
  vel.x *= drag; vel.y *= drag; vel.z *= drag;
  pos.x += vel.x * dt; pos.y += vel.y * dt; pos.z += vel.z * dt;
}

/**
 * File temasını z=0 kesişimindeki ara enterpolasyonlu yükseklik ile kontrol eder.
 * - block: top filenin altına/gövdesine takılır (geri seker)
 * - graze: top file bandına sürtüp geçebilir (servislerde LET tespiti için)
 */
export function checkNetCollision(
  prevY: number,
  prevZ: number,
  pos: Vec3,
  vel: Vec3,
  prevX?: number,
): NetCollisionResult {
  if (prevZ * pos.z > 0) return { hit: false, grazed: false };
  const denom = prevZ - pos.z;
  const t = Math.abs(denom) > 1e-6 ? Math.max(0, Math.min(1, prevZ / denom)) : 1;
  const crossX = prevX !== undefined ? prevX + (pos.x - prevX) * t : pos.x;
  if (Math.abs(crossX) >= TABLE_HALF_W + 0.12) return { hit: false, grazed: false };

  const crossY = prevY + (pos.y - prevY) * t;
  const netTop = TABLE_HEIGHT + NET_HEIGHT;
  const blockLimit = netTop - 0.014;
  const grazeLimit = netTop + BALL_RADIUS * 0.45;

  if (crossY >= grazeLimit) return { hit: false, grazed: false };

  if (crossY >= blockLimit) {
    // Üst banda sürtme: top karşıya geçmeye devam eder ama hafif frenlenir
    vel.z *= 0.84;
    vel.x *= 0.9;
    vel.y = Math.max(vel.y * 0.72, 0.35);
    return { hit: true, grazed: true };
  }

  pos.z = prevZ > 0 ? 0.03 : -0.03;
  vel.z *= -0.18;
  vel.x *= 0.4;
  vel.y = Math.min(vel.y, 0.35);
  return { hit: true, grazed: false };
}

/** Top fileye takıldıysa hızını söndürür ve true döner (geriye dönük uyumlu sarmalayıcı). */
export function collideNet(prevZ: number, pos: Vec3, vel: Vec3, prevY?: number): boolean {
  const res = checkNetCollision(prevY ?? pos.y, prevZ, pos, vel);
  return res.hit && !res.grazed;
}

/**
 * Masadan sekme. Sekme yoksa null döner.
 * Topspin (spinX > 0): ileri hızlanır, daha alçak ve sert fırlar.
 * Backspin (spinX < 0): frenlenir/kısalır, daha dik ve yüksek seker.
 */
export function bounceOnTable(
  prevY: number,
  pos: Vec3,
  vel: Vec3,
  spinZ: number,
  spinX = 0,
): TableBounceResult | null {
  const surfaceY = TABLE_HEIGHT + BALL_RADIUS;
  if (!(prevY >= surfaceY && pos.y < surfaceY && vel.y < 0)) return null;
  const side = getTableSideAt(pos.x, pos.z);
  if (!side) return null;
  const impact = Math.abs(vel.y);
  pos.y = surfaceY;

  const restitution = Math.max(0.68, Math.min(0.92, 0.82 - spinX * 0.035));
  vel.y = impact * restitution;
  vel.x = applySpinOnBounce(vel.x, spinZ);

  const dirZ = vel.z >= 0 ? 1 : -1;
  const speedZ = Math.abs(vel.z);
  if (spinX > 0) {
    // Topspin ileri ivmelenme
    vel.z = dirZ * (speedZ + spinX * 0.32);
  } else if (spinX < 0) {
    // Backspin frenleme
    vel.z = dirZ * Math.max(speedZ * 0.45, speedZ + spinX * 0.38);
  }

  return { side, impact, spinZ: spinZ * 0.65, spinX: spinX * 0.62 };
}

export const FIXED_STEP = 1 / 120;
const MAX_FRAME_DT = 0.05;

/** Sabit adımlı akümülatör. step false dönerse kalan süre atılır. Dönüş: ara değerleme oranı (0..1). */
export class FixedStepper {
  private accumulator = 0;

  advance(frameDt: number, step: (dt: number) => boolean): number {
    this.accumulator += Math.max(0, Math.min(frameDt, MAX_FRAME_DT));
    while (this.accumulator >= FIXED_STEP - 1e-9) {
      this.accumulator -= FIXED_STEP;
      if (!step(FIXED_STEP)) this.accumulator = 0;
    }
    return Math.max(0, this.accumulator / FIXED_STEP);
  }

  reset(): void {
    this.accumulator = 0;
  }
}
