import * as THREE from 'three';

export const DART_SECTORS: readonly number[] = [
  20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5,
];

export const DARTBOARD_POS = { x: 4.16, y: 1.68, z: 5.38 } as const;
export const DARTBOARD_RADIUS = 0.24; // playable outer double ring world radius (m)

export interface DartHitEval {
  score: number;
  multiplier: 0 | 1 | 2 | 3;
  sector: number; // 1..20, 25 for bull, 0 for miss
  label: string;
  isDoubleOrBull: boolean;
}

/**
 * Evaluate normalized board coordinates (nx, ny) where r <= 1.0 hits the playable board.
 * +ny is UP (toward 20), +nx is RIGHT (facing the dartboard).
 */
export function evaluateDartHit(nx: number, ny: number): DartHitEval {
  const r = Math.hypot(nx, ny);
  if (r <= 0.055) {
    return { score: 50, multiplier: 2, sector: 25, label: 'BULL (50)', isDoubleOrBull: true };
  }
  if (r <= 0.135) {
    return { score: 25, multiplier: 1, sector: 25, label: '25', isDoubleOrBull: false };
  }
  if (r > 1.0) {
    return { score: 0, multiplier: 0, sector: 0, label: 'İskaladı', isDoubleOrBull: false };
  }

  // Angle clockwise from straight UP (+ny axis)
  let angle = Math.atan2(nx, ny);
  if (angle < 0) angle += Math.PI * 2;
  const sectorIdx = Math.floor(((angle + Math.PI / 20) % (Math.PI * 2)) / (Math.PI / 10));
  const sector = DART_SECTORS[sectorIdx] ?? 20;

  if (r >= 0.56 && r <= 0.65) {
    return {
      score: sector * 3,
      multiplier: 3,
      sector,
      label: `T${sector} (${sector * 3})`,
      isDoubleOrBull: false,
    };
  }
  if (r >= 0.90) {
    return {
      score: sector * 2,
      multiplier: 2,
      sector,
      label: `D${sector} (${sector * 2})`,
      isDoubleOrBull: true,
    };
  }
  return {
    score: sector,
    multiplier: 1,
    sector,
    label: `${sector}`,
    isDoubleOrBull: false,
  };
}

export interface Dart301Snapshot {
  remaining: number;
  turnStartScore: number;
  dartsThrown: number;
  visitDarts: number; // 0..3 in current turn
  lastHits: string[];
  busted: boolean;
  finished: boolean;
  bestDarts: number | null;
}

export class Dart301Session {
  public remaining = 301;
  public turnStartScore = 301;
  public dartsThrown = 0;
  public visitDarts = 0;
  public lastHits: string[] = [];
  public busted = false;
  public finished = false;
  public bestDarts: number | null = null;

  constructor(bestDarts: number | null = null) {
    this.bestDarts = bestDarts && bestDarts > 0 ? bestDarts : null;
  }

  public reset(): void {
    this.remaining = 301;
    this.turnStartScore = 301;
    this.dartsThrown = 0;
    this.visitDarts = 0;
    this.lastHits = [];
    this.busted = false;
    this.finished = false;
  }

  public applyHit(hit: DartHitEval): {
    busted: boolean;
    finished: boolean;
    newBest: boolean;
    shouldClearDarts: boolean;
  } {
    if (this.finished) {
      this.reset();
    }
    if (this.visitDarts === 0) {
      this.busted = false;
      this.turnStartScore = this.remaining;
      this.lastHits = [];
    }

    this.dartsThrown += 1;
    this.visitDarts += 1;

    const next = this.remaining - hit.score;
    if (next < 0) {
      // Bust: revert turn score and advance turn
      this.remaining = this.turnStartScore;
      this.busted = true;
      this.lastHits.push(`${hit.label} · TAŞTI`);
      this.visitDarts = 0;
      return { busted: true, finished: false, newBest: false, shouldClearDarts: true };
    }

    this.remaining = next;
    this.lastHits.push(hit.label);

    if (next === 0) {
      this.finished = true;
      const newBest = this.bestDarts === null || this.dartsThrown < this.bestDarts;
      if (newBest) {
        this.bestDarts = this.dartsThrown;
      }
      this.visitDarts = 0;
      return { busted: false, finished: true, newBest, shouldClearDarts: false };
    }

    const shouldClearDarts = this.visitDarts >= 3;
    if (shouldClearDarts) {
      this.visitDarts = 0;
    }
    return { busted: false, finished: false, newBest: false, shouldClearDarts };
  }

  public getSnapshot(): Dart301Snapshot {
    return {
      remaining: this.remaining,
      turnStartScore: this.turnStartScore,
      dartsThrown: this.dartsThrown,
      visitDarts: this.visitDarts,
      lastHits: [...this.lastHits],
      busted: this.busted,
      finished: this.finished,
      bestDarts: this.bestDarts,
    };
  }
}

function drawDartboardTexture(): THREE.CanvasTexture {
  const size = 512;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 196;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#141416';
  ctx.fillRect(0, 0, size, size);

  ctx.beginPath();
  ctx.arc(cx, cy, 236, 0, Math.PI * 2);
  ctx.fillStyle = '#111113';
  ctx.fill();

  const sectorAngle = (Math.PI * 2) / 20;
  for (let i = 0; i < 20; i += 1) {
    // 0 rad = straight up (-Y on 2D canvas)
    const startA = -Math.PI / 2 - sectorAngle / 2 + i * sectorAngle;
    const endA = startA + sectorAngle;
    const even = i % 2 === 0;
    const singleColor = even ? '#18181b' : '#f2ead8';
    const ringColor = even ? '#b91c1c' : '#15803d';

    // Outer double ring (0.90..1.00)
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, maxR, startA, endA);
    ctx.closePath();
    ctx.fillStyle = ringColor;
    ctx.fill();

    // Outer single (0.65..0.90)
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, maxR * 0.9, startA, endA);
    ctx.closePath();
    ctx.fillStyle = singleColor;
    ctx.fill();

    // Treble ring (0.56..0.65)
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, maxR * 0.65, startA, endA);
    ctx.closePath();
    ctx.fillStyle = ringColor;
    ctx.fill();

    // Inner single (0.135..0.56)
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, maxR * 0.56, startA, endA);
    ctx.closePath();
    ctx.fillStyle = singleColor;
    ctx.fill();
  }

  // Outer Bull (25) & Inner Bull (50)
  ctx.beginPath();
  ctx.arc(cx, cy, maxR * 0.135, 0, Math.PI * 2);
  ctx.fillStyle = '#15803d';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, maxR * 0.055, 0, Math.PI * 2);
  ctx.fillStyle = '#b91c1c';
  ctx.fill();

  // Thin metallic wire spider dividers
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
  ctx.lineWidth = 1.4;
  for (const frac of [0.055, 0.135, 0.56, 0.65, 0.9, 1.0]) {
    ctx.beginPath();
    ctx.arc(cx, cy, maxR * frac, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 20; i += 1) {
    const a = -Math.PI / 2 - sectorAngle / 2 + i * sectorAngle;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * maxR * 0.135, cy + Math.sin(a) * maxR * 0.135);
    ctx.lineTo(cx + Math.cos(a) * maxR, cy + Math.sin(a) * maxR);
    ctx.stroke();
  }

  // Sector numbers around outside ring
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 20; i += 1) {
    const a = -Math.PI / 2 + i * sectorAngle;
    const nr = 218;
    ctx.fillText(String(DART_SECTORS[i]), cx + Math.cos(a) * nr, cy + Math.sin(a) * nr);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface DartboardProp {
  group: THREE.Group;
  throwAnimatedDart: (nx: number, ny: number) => void;
  clearPinnedDarts: () => void;
  setAimVisible: (visible: boolean, nx?: number, ny?: number) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

export function buildDartboardProp(): DartboardProp {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const group = new THREE.Group();
  group.name = 'yaliDartboard';
  group.position.set(DARTBOARD_POS.x, DARTBOARD_POS.y, DARTBOARD_POS.z);
  // Face -X into the room
  group.rotation.y = -Math.PI / 2;

  const cabinetMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.55 }),
  );
  const backplate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62, 0.64, 0.032)), cabinetMat);
  backplate.castShadow = true;
  backplate.receiveShadow = true;
  group.add(backplate);

  const boardTex = drawDartboardTexture();
  const sideMat = trackMat(new THREE.MeshStandardMaterial({ color: '#111113', roughness: 0.85 }));
  const faceMat = trackMat(new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.72 }));

  // Board disc: DARTBOARD_RADIUS / (196/236) ≈ 0.289 outer visual radius so r=1.0 lines up cleanly
  const visualOuterR = DARTBOARD_RADIUS / (196 / 236);
  const disc = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(visualOuterR, visualOuterR, 0.035, 36)),
    sideMat,
  );
  disc.rotation.x = Math.PI / 2;
  disc.position.z = 0.032;
  disc.castShadow = true;
  disc.receiveShadow = true;
  group.add(disc);

  const face = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(visualOuterR, 36)),
    faceMat,
  );
  face.position.z = 0.0505;
  face.receiveShadow = true;
  group.add(face);

  // Subtle brass aim ring visible only while playing dartboard
  const aimRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(0.011, 0.018, 18)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: '#facc15',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      }),
    ),
  );
  aimRing.position.z = 0.058;
  aimRing.visible = false;
  group.add(aimRing);

  // Pool of 3 dart meshes that fly in and stick to the board
  const barrelMat = trackMat(new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.8, roughness: 0.25 }));
  const flightMat = trackMat(new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 }));
  const dartGeoBody = trackGeo(new THREE.CylinderGeometry(0.004, 0.0025, 0.095, 8));
  const dartGeoFlight = trackGeo(new THREE.ConeGeometry(0.016, 0.032, 4));

  const dartPool: {
    mesh: THREE.Group;
    active: boolean;
    flying: boolean;
    t: number;
    targetX: number;
    targetY: number;
  }[] = [];

  for (let i = 0; i < 3; i += 1) {
    const dg = new THREE.Group();
    const body = new THREE.Mesh(dartGeoBody, barrelMat);
    body.rotation.x = Math.PI / 2;
    body.position.z = 0.048;
    const flight = new THREE.Mesh(dartGeoFlight, flightMat);
    flight.rotation.x = -Math.PI / 2;
    flight.position.z = 0.105;
    dg.add(body, flight);
    dg.visible = false;
    group.add(dg);
    dartPool.push({ mesh: dg, active: false, flying: false, t: 0, targetX: 0, targetY: 0 });
  }
  let nextSlot = 0;

  const clearPinnedDarts = (): void => {
    for (const d of dartPool) {
      d.active = false;
      d.flying = false;
      d.mesh.visible = false;
    }
    nextSlot = 0;
  };

  const throwAnimatedDart = (nx: number, ny: number): void => {
    const d = dartPool[nextSlot % dartPool.length];
    nextSlot += 1;
    d.active = true;
    d.flying = true;
    d.t = 0;
    d.targetX = THREE.MathUtils.clamp(nx, -1.15, 1.15) * DARTBOARD_RADIUS;
    d.targetY = THREE.MathUtils.clamp(ny, -1.15, 1.15) * DARTBOARD_RADIUS;
    d.mesh.visible = true;
    d.mesh.position.set(d.targetX * 0.25, d.targetY * 0.25 - 0.18, 1.45);
    d.mesh.rotation.set(0.08, 0, 0);
  };

  const setAimVisible = (visible: boolean, nx = 0, ny = 0): void => {
    aimRing.visible = visible;
    if (visible) {
      aimRing.position.set(
        THREE.MathUtils.clamp(nx, -1.12, 1.12) * DARTBOARD_RADIUS,
        THREE.MathUtils.clamp(ny, -1.12, 1.12) * DARTBOARD_RADIUS,
        0.058,
      );
    }
  };

  const update = (dt: number): void => {
    for (const d of dartPool) {
      if (!d.active || !d.flying) continue;
      d.t = Math.min(1, d.t + dt * 5.2);
      const ease = 1 - Math.pow(1 - d.t, 2);
      const arcY = Math.sin(d.t * Math.PI) * 0.08;
      d.mesh.position.x = THREE.MathUtils.lerp(d.targetX * 0.25, d.targetX, ease);
      d.mesh.position.y = THREE.MathUtils.lerp(d.targetY * 0.25 - 0.18, d.targetY, ease) + arcY;
      d.mesh.position.z = THREE.MathUtils.lerp(1.45, 0.05, ease);
      d.mesh.rotation.x = THREE.MathUtils.lerp(0.14, 0.04, ease);
      if (d.t >= 1) {
        d.flying = false;
        d.mesh.position.set(d.targetX, d.targetY, 0.05);
        d.mesh.rotation.set(0.04, 0, 0);
      }
    }
  };

  return {
    group,
    throwAnimatedDart,
    clearPinnedDarts,
    setAimVisible,
    update,
    dispose: () => {
      boardTex.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
