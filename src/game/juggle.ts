/** Servis öncesi top sektirme: skor, ralli ve çarpışma sisteminden tamamen ayrı durum. */
export class Juggle {
  active = false;
  count = 0;
  y = 0;
  private vy = 0;

  /** base: raket yüzeyinin yüksekliği. Sayaç arttıysa true döner. */
  press(base: number): boolean {
    if (!this.active) {
      this.active = true;
      this.y = base;
      this.count = 0;
    } else if (this.vy >= 0 || this.y - base > 0.28) {
      return false; // yalnızca inişte ve rakete yakınken
    }
    this.count += 1;
    this.vy = 1.9;
    return true;
  }

  step(dt: number, base: number): void {
    if (!this.active) return;
    this.vy -= 6 * dt;
    this.y += this.vy * dt;
    if (this.vy < 0 && this.y < base - 0.02) this.reset();
  }

  reset(): void {
    this.active = false;
    this.count = 0;
  }
}
