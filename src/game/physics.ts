import { BALL_RADIUS, GRAVITY, NET_HEIGHT, TABLE_HALF_W, TABLE_HEIGHT, applySpinOnBounce, getTableSideAt } from './rules';

export interface Vec3 { x: number; y: number; z: number }

/** Yerçekimi, spin sapması ve hava direnci. pos ve vel yerinde güncellenir. */
export function integrateBall(pos: Vec3, vel: Vec3, spinZ: number, dt: number): void {
  vel.y += GRAVITY * dt;
  vel.x += spinZ * dt * 0.55;
  const drag = Math.exp(-0.08 * dt);
  vel.x *= drag; vel.y *= drag; vel.z *= drag;
  pos.x += vel.x * dt; pos.y += vel.y * dt; pos.z += vel.z * dt;
}

/** Top fileye takıldıysa hızını söndürür ve true döner. */
export function collideNet(prevZ: number, pos: Vec3, vel: Vec3): boolean {
  if (prevZ * pos.z > 0 || Math.abs(pos.x) >= TABLE_HALF_W + 0.12) return false;
  if (pos.y >= TABLE_HEIGHT + NET_HEIGHT + BALL_RADIUS * 0.45) return false;
  pos.z = prevZ > 0 ? 0.03 : -0.03;
  vel.z *= -0.18;
  vel.x *= 0.4;
  vel.y = Math.min(vel.y, 0.35);
  return true;
}

/** Masadan sekme. Sekme yoksa null döner. */
export function bounceOnTable(prevY: number, pos: Vec3, vel: Vec3, spinZ: number) {
  const surfaceY = TABLE_HEIGHT + BALL_RADIUS;
  if (!(prevY >= surfaceY && pos.y < surfaceY && vel.y < 0)) return null;
  const side = getTableSideAt(pos.x, pos.z);
  if (!side) return null;
  const impact = Math.abs(vel.y);
  pos.y = surfaceY;
  vel.y = impact * 0.82;
  vel.x = applySpinOnBounce(vel.x, spinZ);
  return { side, impact, spinZ: spinZ * 0.65 };
}
