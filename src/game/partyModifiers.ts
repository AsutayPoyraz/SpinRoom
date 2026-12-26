import { BALL_RADIUS } from './rules.ts';

export type BallScaleMode = 'normal' | 'giant' | 'micro';

export interface PartyModifiers {
  doubleBall: boolean;
  escalatingRally: boolean;
  ballScaleMode: BallScaleMode;
  lowGravity: boolean;
  lowGravityMult: number; // 0.45..0.9
  neonDarkRoom: boolean;
}

export const DEFAULT_PARTY_MODIFIERS: PartyModifiers = {
  doubleBall: false,
  escalatingRally: false,
  ballScaleMode: 'normal',
  lowGravity: false,
  lowGravityMult: 0.58,
  neonDarkRoom: false,
};

export const PARTY_RALLY_SPEED_STEP = 0.05;
export const PARTY_RALLY_SPEED_CAP = 1.75;

export function sanitizePartyModifiers(raw: unknown): PartyModifiers {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const ballScaleMode: BallScaleMode =
    src.ballScaleMode === 'giant' || src.ballScaleMode === 'micro' || src.ballScaleMode === 'normal'
      ? src.ballScaleMode
      : 'normal';
  const rawG = Number(src.lowGravityMult);
  const lowGravityMult = Number.isFinite(rawG)
    ? Math.max(0.45, Math.min(0.9, Math.round(rawG * 100) / 100))
    : DEFAULT_PARTY_MODIFIERS.lowGravityMult;
  return {
    doubleBall: Boolean(src.doubleBall),
    escalatingRally: Boolean(src.escalatingRally),
    ballScaleMode,
    lowGravity: Boolean(src.lowGravity),
    lowGravityMult,
    neonDarkRoom: Boolean(src.neonDarkRoom),
  };
}

export function hasActivePartyModifiers(mods: PartyModifiers | null | undefined): boolean {
  if (!mods) return false;
  return Boolean(
    mods.doubleBall ||
      mods.escalatingRally ||
      mods.ballScaleMode !== 'normal' ||
      mods.lowGravity ||
      mods.neonDarkRoom,
  );
}

export function countActivePartyModifiers(mods: PartyModifiers | null | undefined): number {
  if (!mods) return 0;
  let n = 0;
  if (mods.doubleBall) n += 1;
  if (mods.escalatingRally) n += 1;
  if (mods.ballScaleMode !== 'normal') n += 1;
  if (mods.lowGravity) n += 1;
  if (mods.neonDarkRoom) n += 1;
  return n;
}

export function getPartyBallRadius(mods: PartyModifiers | null | undefined): number {
  if (!mods) return BALL_RADIUS;
  if (mods.ballScaleMode === 'giant') return BALL_RADIUS * 1.72;
  if (mods.ballScaleMode === 'micro') return BALL_RADIUS * 0.62;
  return BALL_RADIUS;
}

export function getPartyDragMult(mods: PartyModifiers | null | undefined): number {
  if (!mods) return 1;
  if (mods.ballScaleMode === 'giant') return 1.22;
  if (mods.ballScaleMode === 'micro') return 0.86;
  return 1;
}

export function getPartyGravityMult(mods: PartyModifiers | null | undefined): number {
  if (!mods || !mods.lowGravity) return 1;
  return Math.max(0.45, Math.min(0.9, mods.lowGravityMult));
}

export function getPartyRallySpeedMult(
  mods: PartyModifiers | null | undefined,
  rallyCount: number,
): number {
  if (!mods || !mods.escalatingRally) return 1;
  const hits = Math.max(0, Math.floor(rallyCount));
  return Math.min(PARTY_RALLY_SPEED_CAP, Math.pow(1 + PARTY_RALLY_SPEED_STEP, hits));
}

export function listActivePartyLabels(mods: PartyModifiers | null | undefined): string[] {
  if (!mods) return [];
  const out: string[] = [];
  if (mods.doubleBall) out.push('Çift Top');
  if (mods.escalatingRally) out.push('Hızlanan Ralli');
  if (mods.ballScaleMode === 'giant') out.push('Dev Top');
  if (mods.ballScaleMode === 'micro') out.push('Mikro Top');
  if (mods.lowGravity) out.push(`Düşük g (${mods.lowGravityMult.toFixed(2)}x)`);
  if (mods.neonDarkRoom) out.push('Neon Top');
  return out;
}
