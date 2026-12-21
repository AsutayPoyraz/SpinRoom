/** raket_stili sırasıyla: Pro Karbon, Klasik Ahşap, Hız Serisi */
export const RACKETS = [
  { speed: 1, spin: 1.15, control: 1 },
  { speed: 0.93, spin: 1, control: 1.25 },
  { speed: 1.12, spin: 0.9, control: 0.82 },
];
export const racketStats = (style: number) => RACKETS[style] ?? RACKETS[0];
