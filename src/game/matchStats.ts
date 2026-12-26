import { TABLE_LENGTH, TABLE_WIDTH } from './rules';

export interface Shot { x: number; z: number; side: 'player' | 'opponent'; winning: boolean }

export interface PointHistoryEntry {
  index: number;
  setNo: number;
  playerScore: number;
  opponentScore: number;
  winner: 'player' | 'opponent';
  /** Oyuncu skoru - Rakip skoru (+ üst: oyuncu önde, - alt: rakip önde) */
  diff: number;
}

export interface MomentumStreak {
  winner: 'player' | 'opponent';
  length: number;
  startIndex: number; // 0-based index into history
  endIndex: number;   // 0-based index into history
  label: string;
}

export interface MomentumAnalysis {
  maxAbsDiff: number;
  /** Öne geçme veya geriden gelip eşitleme anlarının 0-based index listesi */
  breakIndices: number[];
  longestStreak: MomentumStreak | null;
}

const MAX_SHOTS = 100;
const MAX_POINT_HISTORY = 120;

export function analyzeMomentum(history: readonly PointHistoryEntry[]): MomentumAnalysis {
  if (history.length === 0) {
    return { maxAbsDiff: 2, breakIndices: [], longestStreak: null };
  }

  let maxAbsDiff = 2;
  const breakIndices: number[] = [];
  let prevSign = 0;
  let peakAbsSinceTie = 0;

  let curWinner: 'player' | 'opponent' | null = null;
  let curLen = 0;
  let curStart = 0;
  let bestLen = 0;
  let bestWinner: 'player' | 'opponent' = 'player';
  let bestStart = 0;
  let bestEnd = 0;

  for (let i = 0; i < history.length; i++) {
    const entry = history[i];
    const absD = Math.abs(entry.diff);
    if (absD > maxAbsDiff) maxAbsDiff = absD;

    const sign = entry.diff > 0 ? 1 : entry.diff < 0 ? -1 : 0;
    const isNewSet = i > 0 && entry.setNo !== history[i - 1].setNo;
    if (isNewSet) {
      prevSign = 0;
      peakAbsSinceTie = 0;
    }
    if (!isNewSet && prevSign !== 0 && sign !== 0 && sign !== prevSign) {
      breakIndices.push(i);
      peakAbsSinceTie = absD;
    } else if (!isNewSet && prevSign !== 0 && sign === 0 && peakAbsSinceTie >= 2) {
      breakIndices.push(i);
      peakAbsSinceTie = 0;
    } else if (sign === 0) {
      peakAbsSinceTie = 0;
    } else {
      peakAbsSinceTie = Math.max(peakAbsSinceTie, absD);
    }
    prevSign = sign;

    if (!isNewSet && entry.winner === curWinner) {
      curLen += 1;
    } else {
      curWinner = entry.winner;
      curLen = 1;
      curStart = i;
    }

    if (curLen > bestLen) {
      bestLen = curLen;
      bestWinner = entry.winner;
      bestStart = curStart;
      bestEnd = i;
    }
  }

  let longestStreak: MomentumStreak | null = null;
  if (bestLen >= 2) {
    const before = bestStart > 0 && history[bestStart - 1].setNo === history[bestStart].setNo
      ? `${history[bestStart - 1].playerScore}-${history[bestStart - 1].opponentScore}`
      : '0-0';
    const afterEntry = history[bestEnd];
    const after = `${afterEntry.playerScore}-${afterEntry.opponentScore}`;
    const signStr = bestWinner === 'player' ? '+' : '-';
    longestStreak = {
      winner: bestWinner,
      length: bestLen,
      startIndex: bestStart,
      endIndex: bestEnd,
      label: `${before} → ${after} (${signStr}${bestLen} Seri)`,
    };
  }

  return { maxAbsDiff, breakIndices, longestStreak };
}

export class MatchStats {
  /** Masaya sekmeler, 0..1 normalize (z=0 rakip ucu) */
  shots: Shot[] = [];
  /** Sayı bazlı momentum geçmişi */
  pointHistory: PointHistoryEntry[] = [];
  private rallyShot: Shot | null = null;
  maxSpeedKmh = 0;
  maxRally = 0;
  aces = 0;
  errors = 0;
  /** Masa 4 sıra (uzunluk) x 3 sütun (genişlik); sıra 0 rakip ucu */
  heat: number[] = new Array(12).fill(0);
  /** Oyuncunun sayı kaybettiği son sekme sütunları [sol, orta, sağ] */
  playerLossZones: [number, number, number] = [0, 0, 0];
  /** Oyuncunun rakip yarı sahaya gönderdiği sekmeler [sol, orta, sağ] */
  playerTargetCols: [number, number, number] = [0, 0, 0];
  playerTopspinHits = 0;
  playerBackspinHits = 0;
  playerFlatHits = 0;
  playerSmashSpeedSum = 0;
  playerSmashCount = 0;
  netErrors = 0;
  outErrors = 0;
  otherErrors = 0;
  backspinFaced = 0;
  backspinLost = 0;
  private lastIncomingBackspin = false;
  private lastPlayerCol: number | null = null;
  private hits = 0;

  speed(speedMs: number) {
    this.maxSpeedKmh = Math.max(this.maxSpeedKmh, Math.round(speedMs * 3.6));
  }
  hit(speedMs: number) {
    this.hits += 1;
    this.speed(speedMs);
    this.maxRally = Math.max(this.maxRally, this.hits);
  }
  recordScorePoint(
    winner: 'player' | 'opponent',
    playerScore: number,
    opponentScore: number,
    setNo = 1,
  ) {
    this.pointHistory.push({
      index: this.pointHistory.length + 1,
      setNo: Math.max(1, Math.floor(setNo)),
      playerScore: Math.max(0, Math.floor(playerScore)),
      opponentScore: Math.max(0, Math.floor(opponentScore)),
      winner,
      diff: Math.floor(playerScore) - Math.floor(opponentScore),
    });
    if (this.pointHistory.length > MAX_POINT_HISTORY) {
      this.pointHistory.shift();
    }
  }
  recordPlayerShot(speedKmh: number, spinX: number) {
    if (spinX >= 0.35) this.playerTopspinHits += 1;
    else if (spinX <= -0.35) this.playerBackspinHits += 1;
    else this.playerFlatHits += 1;
    if (Number.isFinite(speedKmh) && speedKmh >= 72) {
      this.playerSmashSpeedSum += speedKmh;
      this.playerSmashCount += 1;
    }
  }
  recordOpponentSpin(spinX: number) {
    const isBackspin = spinX <= -0.35;
    this.lastIncomingBackspin = isBackspin;
    if (isBackspin) this.backspinFaced += 1;
  }
  recordPointLossCause(cause: 'net' | 'out' | 'other') {
    if (cause === 'net') this.netErrors += 1;
    else if (cause === 'out') this.outErrors += 1;
    else this.otherErrors += 1;
  }
  bounce(x: number, z: number, side: Shot['side'] = 'player') {
    const unit = (v: number) => Math.max(0, Math.min(1, v + 0.5));
    this.rallyShot = { x: unit(x / TABLE_WIDTH), z: unit(z / TABLE_LENGTH), side, winning: false };
    this.shots.push(this.rallyShot);
    if (this.shots.length > MAX_SHOTS) this.shots.shift();
    const col = Math.max(0, Math.min(2, Math.floor((x / TABLE_WIDTH + 0.5) * 3)));
    const row = Math.max(0, Math.min(3, Math.floor((z / TABLE_LENGTH + 0.5) * 4)));
    this.heat[row * 3 + col] += 1;
    if (side === 'player' && row <= 1) {
      this.playerTargetCols[col] += 1;
    }
    if (row >= 2) {
      this.lastPlayerCol = col;
    }
  }
  /** ace: karşılanamayan servis; errors: oyuncunun kaybettiği ralli */
  point(winner: string, server: string) {
    if (this.rallyShot?.side === winner) this.rallyShot.winning = true;
    this.rallyShot = null;
    if (this.hits === 0 && winner === 'player' && server === 'player') this.aces += 1;
    else if (winner !== 'player') {
      this.errors += 1;
      if (this.lastIncomingBackspin) this.backspinLost += 1;
      if (this.lastPlayerCol !== null) {
        this.playerLossZones[this.lastPlayerCol] += 1;
      }
    }
    this.lastIncomingBackspin = false;
    this.lastPlayerCol = null;
    this.hits = 0;
  }
}
