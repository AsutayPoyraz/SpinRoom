export type RoomMode = 'singles' | 'doubles';
export type DoublesTeam = 'A' | 'B';
export type DoublesSlot = 'A1' | 'A2' | 'B1' | 'B2';
export type DoublesFaultMode = 'fault' | 'warn';

export interface DoublesTurnState {
  servingTeam: DoublesTeam;
  serverSlot: DoublesSlot;
  receiverSlot: DoublesSlot;
  activeHitterSlot: DoublesSlot;
  lastHitterSlot: DoublesSlot | null;
  lastHitterByTeam: Record<DoublesTeam, DoublesSlot | null>;
  rotationIndex: number; // 0: A1->B1, 1: B1->A2, 2: A2->B2, 3: B2->A1
  faultMode: DoublesFaultMode;
  lastFaultWarning: string;
}

export interface DoublesHudSnapshot {
  active: boolean;
  isLocalAi: boolean;
  serverSlot: DoublesSlot;
  receiverSlot: DoublesSlot;
  activeHitterSlot: DoublesSlot;
  activeTeam: DoublesTeam;
  faultMode: DoublesFaultMode;
  warning: string;
  slotNames: Record<DoublesSlot, string>;
}

const ROTATION_ORDER: readonly { server: DoublesSlot; receiver: DoublesSlot }[] = [
  { server: 'A1', receiver: 'B1' },
  { server: 'B1', receiver: 'A2' },
  { server: 'A2', receiver: 'B2' },
  { server: 'B2', receiver: 'A1' },
];

export const DOUBLES_SLOT_LABELS: Record<DoublesSlot, string> = {
  A1: 'Siz (A1)',
  A2: 'Ortak (A2)',
  B1: 'Rakip 1 (B1)',
  B2: 'Rakip 2 (B2)',
};

export function getTeamOfSlot(slot: DoublesSlot): DoublesTeam {
  return slot.startsWith('A') ? 'A' : 'B';
}

export function getPartnerSlot(slot: DoublesSlot): DoublesSlot {
  switch (slot) {
    case 'A1':
      return 'A2';
    case 'A2':
      return 'A1';
    case 'B1':
      return 'B2';
    case 'B2':
      return 'B1';
  }
}

export function createInitialDoublesState(
  initialTeam: DoublesTeam = 'A',
  faultMode: DoublesFaultMode = 'fault',
): DoublesTurnState {
  const rotationIndex = initialTeam === 'A' ? 0 : 1;
  const pair = ROTATION_ORDER[rotationIndex];
  return {
    servingTeam: initialTeam,
    serverSlot: pair.server,
    receiverSlot: pair.receiver,
    activeHitterSlot: pair.server,
    lastHitterSlot: null,
    lastHitterByTeam: { A: null, B: null },
    rotationIndex,
    faultMode,
    lastFaultWarning: '',
  };
}

/**
 * In doubles table tennis, serves MUST travel diagonally from the server's right half
 * to the receiver's right half. Team A (+Z side) right half is +X; Team B (-Z side) right half is -X.
 */
export function isDiagonalDoublesServeValid(
  serverSlot: DoublesSlot,
  bounceX: number,
  tolerance = 0.08,
): boolean {
  const servingTeam = getTeamOfSlot(serverSlot);
  // Team A serves from +X to receiver's right half (-X). Team B serves from -X to receiver's right half (+X).
  if (servingTeam === 'A') {
    return bounceX <= tolerance;
  }
  return bounceX >= -tolerance;
}

export function validateDoublesHit(
  state: DoublesTurnState,
  hitterSlot: DoublesSlot,
): { valid: boolean; reason?: string; pointWinnerTeam?: DoublesTeam } {
  const hitterTeam = getTeamOfSlot(hitterSlot);
  const partner = getPartnerSlot(hitterSlot);

  // If the same player tries to hit twice in a row for their team
  if (state.lastHitterByTeam[hitterTeam] === hitterSlot) {
    const reason = `Sıra ${partner} oyuncusundaydı (${hitterSlot} üst üste vuramaz)!`;
    return {
      valid: false,
      reason,
      pointWinnerTeam: state.faultMode === 'fault' ? (hitterTeam === 'A' ? 'B' : 'A') : undefined,
    };
  }

  // On serve return, only designated receiver can strike
  if (state.lastHitterSlot === state.serverSlot && hitterSlot !== state.receiverSlot) {
    const reason = `Servisi yalnızca ${state.receiverSlot} karşılayabilir!`;
    return {
      valid: false,
      reason,
      pointWinnerTeam: state.faultMode === 'fault' ? getTeamOfSlot(state.serverSlot) : undefined,
    };
  }

  return { valid: true };
}

export function advanceDoublesHit(
  state: DoublesTurnState,
  hitterSlot: DoublesSlot,
): DoublesTurnState {
  const hitterTeam = getTeamOfSlot(hitterSlot);
  const isFirstServeStroke = state.lastHitterSlot === null && hitterSlot === state.serverSlot;
  const nextTeam: DoublesTeam = hitterTeam === 'A' ? 'B' : 'A';
  const prevOnNextTeam = state.lastHitterByTeam[nextTeam];

  const nextActive: DoublesSlot = isFirstServeStroke
    ? state.receiverSlot
    : prevOnNextTeam
      ? getPartnerSlot(prevOnNextTeam)
      : nextTeam === 'A'
        ? 'A1'
        : 'B1';

  return {
    ...state,
    lastHitterSlot: hitterSlot,
    lastHitterByTeam: {
      ...state.lastHitterByTeam,
      [hitterTeam]: hitterSlot,
    },
    activeHitterSlot: nextActive,
    lastFaultWarning: '',
  };
}

/** Rotates serve every 2 points (or every 1 point in deuce) in official A1->B1->A2->B2 order. */
export function advanceDoublesPointRotation(
  state: DoublesTurnState,
  totalPoints: number,
  targetScore: number,
  officialMode: boolean,
): DoublesTurnState {
  const deuceThreshold = Math.max(2, (targetScore - 1) * 2);
  const shouldRotate =
    totalPoints > 0 &&
    ((officialMode && totalPoints >= deuceThreshold) || totalPoints % 2 === 0);

  const nextIdx = shouldRotate
    ? (state.rotationIndex + 1) % ROTATION_ORDER.length
    : state.rotationIndex;
  const pair = ROTATION_ORDER[nextIdx];

  return {
    ...state,
    servingTeam: getTeamOfSlot(pair.server),
    serverSlot: pair.server,
    receiverSlot: pair.receiver,
    activeHitterSlot: pair.server,
    lastHitterSlot: null,
    lastHitterByTeam: { A: null, B: null },
    rotationIndex: nextIdx,
    lastFaultWarning: '',
  };
}

/** Deterministically assigns lobby players into A1, A2, B1, B2 slots. */
export function assignDoublesSlots<T extends { id: string; team?: DoublesTeam }>(
  players: readonly T[],
): Map<string, { team: DoublesTeam; slot: DoublesSlot }> {
  const result = new Map<string, { team: DoublesTeam; slot: DoublesSlot }>();
  const teamA: T[] = [];
  const teamB: T[] = [];

  for (const p of players) {
    if (p.team === 'B' && teamB.length < 2) {
      teamB.push(p);
    } else if (p.team === 'A' && teamA.length < 2) {
      teamA.push(p);
    } else if (teamA.length <= teamB.length && teamA.length < 2) {
      teamA.push(p);
    } else if (teamB.length < 2) {
      teamB.push(p);
    }
  }

  const aSlots: DoublesSlot[] = ['A1', 'A2'];
  const bSlots: DoublesSlot[] = ['B1', 'B2'];
  teamA.forEach((p, i) => result.set(p.id, { team: 'A', slot: aSlots[i] }));
  teamB.forEach((p, i) => result.set(p.id, { team: 'B', slot: bSlots[i] }));
  return result;
}

/** Anchor floor positions (x, z) for the 4 players around the table. */
export function doublesSlotPosition(slot: DoublesSlot): { x: number; z: number } {
  switch (slot) {
    case 'A1':
      return { x: 0.48, z: 1.92 };
    case 'A2':
      return { x: -0.48, z: 2.02 };
    case 'B1':
      return { x: -0.48, z: -1.92 };
    case 'B2':
      return { x: 0.48, z: -2.02 };
  }
}
