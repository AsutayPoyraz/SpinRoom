import { TABLE_LENGTH, TABLE_WIDTH } from './rules';

export interface Shot { x: number; z: number; side: 'player' | 'opponent'; winning: boolean }
const MAX_SHOTS = 100;

export class MatchStats {
  /** Masaya sekmeler, 0..1 normalize (z=0 rakip ucu) */
  shots: Shot[] = [];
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
