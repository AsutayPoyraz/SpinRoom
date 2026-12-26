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
  frictionPhase: FrictionPhase;
}

export interface PaddleHitCandidate {
  hit: boolean;
  t: number; // [0..1] swept interpolation time along the step
  contact: Vec3;
  distance: number;
}

export interface BladePlaneHitCandidate {
  hit: boolean;
  t: number;
  contact: Vec3;
  faceSign: 1 | -1;
  distance: number;
  contactGapCm: number;
}

export interface PaddleImpactParams {
  restitution?: number; // normal bounce elasticity
  friction?: number; // tangential rubber grip
  spinTransfer?: number; // brush velocity -> spin factor
  angularLever?: number; // effective paddle face arm length (m)
  topspinBias?: number; // rubber profile bias (-0.6..0.6)
}

export interface PaddleImpactResult {
  velocity: Vec3;
  spinZ: number; // sidespin (about world Y/vertical axis)
  spinX: number; // topspin > 0, backspin < 0 (about world X axis)
  omega: Vec3; // 3D spin vector (rad/s scaled)
  normalImpulse: number;
  tangentialSpeed: number;
  impactStrength: number; // normalized 0..1.5 for SFX/shake/particles
  spinMagnitude: number;
  frictionPhase: FrictionPhase;
  tangentialImpulse: number; // birim kütle; <= friction * normalImpulse
}

/** Topspin (spinX > 0) aşağı çökme, backspin (spinX < 0) süzülme kuvveti. */
export const SPIN_X_MAGNUS_ACCEL = 1.15;

/** 3D vektörel Magnus katsayısı (a = k * (ω × v)). */
export const MAGNUS_COEFF = 0.095;

/** Hava sürtünme katsayısı (1/s) — üstel sönümleme exp(-DRAG * dt). */
export const AIR_DRAG_RATE = 0.08;

export const FIXED_STEP = 1 / 120;
const MAX_FRAME_DT = 0.05;
const MAX_SUBSTEPS = 8;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function normalizeOr(v: Vec3, fallback: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z);
  if (len < 1e-6) return { ...fallback };
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

/**
 * 3D vektörel Magnus ivmesi: a_magnus = k * (ω × v).
 * Sağ el kuralıyla:
 * - Forward shot (v.z < 0) + topspin (ω.x < 0) => (ω × v).y < 0 (aşağı dalma)
 * - Forward shot (v.z < 0) + backspin (ω.x > 0) => (ω × v).y > 0 (süzülme)
 * - Forward shot (v.z < 0) + sidespin (ω.y > 0) => (ω × v).x < 0 (yana kavis)
 */
export function computeMagnusAccel(omega: Vec3, vel: Vec3, coeff = MAGNUS_COEFF): Vec3 {
  return {
    x: coeff * (omega.y * vel.z - omega.z * vel.y),
    y: coeff * (omega.z * vel.x - omega.x * vel.z),
    z: coeff * (omega.x * vel.y - omega.y * vel.x),
  };
}

/**
 * Oyun spin çiftini (spinX: topspin +, spinZ: sağa kavis +) gerçekçi 3D açısal hız
 * vektörüne dönüştürür (v.z < 0 oyuncu vuruş yönü baz alınır).
 */
export function spinPairToOmega(spinX: number, spinZ: number, travelDirZ = -1): Vec3 {
  const signZ = travelDirZ <= 0 ? 1 : -1;
  // ω.x = -spinX * signZ * s -> ileri giden topspin'de aşağı çöker
  // ω.y = -spinZ * s -> pozitif spinZ pozitif +X yönüne kavis verir
  const speedScale = 2.4;
  return {
    x: -spinX * signZ * speedScale,
    y: -spinZ * signZ * 2.0,
    z: 0,
  };
}

/**
 * Yerçekimi, 3D vektörel Magnus spin sapması ve üstel hava direnci.
 * `pos` ve `vel` yerinde güncellenir.
 */
export function integrateBall(
  pos: Vec3,
  vel: Vec3,
  spinZ: number,
  dt: number,
  spinX = 0,
  magnusMult = 1,
  gravityMult = 1,
  dragMult = 1,
): void {
  const omega = spinPairToOmega(spinX, spinZ, vel.z <= 0 ? -1 : 1);
  const magnus = computeMagnusAccel(omega, vel);
  // Geriye dönük düşük hızlı testlerle tutarlılık için yanal ve dikey alt sınırı koru
  const speedZ = Math.abs(vel.z);
  const blendedMagnusY =
    speedZ > 0.5
      ? magnus.y
      : -spinX * SPIN_X_MAGNUS_ACCEL;
  const sideAccel =
    Math.abs(magnus.x) > Math.abs(spinZ * 0.55) ? magnus.x : spinZ * 0.55;

  vel.y += (GRAVITY * gravityMult + blendedMagnusY * magnusMult) * dt;
  vel.x += sideAccel * magnusMult * dt;
  vel.z += magnus.z * magnusMult * dt * 0.35;

  const drag = Math.exp(-AIR_DRAG_RATE * dragMult * dt);
  vel.x *= drag;
  vel.y *= drag;
  vel.z *= drag;
  pos.x += vel.x * dt;
  pos.y += vel.y * dt;
  pos.z += vel.z * dt;
}

/**
 * Son birkaç karenin filtrelenmiş farkından raket doğrusal ve açısal hızını (v_paddle, ω_paddle)
 * hesaplayan hafif kayan pencere kestiricisi. Ani fare sıçramalarını yumuşatır.
 */
export class PaddleKinematics {
  private samples: Array<{ x: number; y: number; z: number; rx: number; ry: number; rz: number; dt: number }> = [];
  private readonly maxSamples: number;
  public readonly linearVel: Vec3 = { x: 0, y: 0, z: 0 };
  public readonly angularVel: Vec3 = { x: 0, y: 0, z: 0 };

  constructor(maxSamples = 5) {
    this.maxSamples = Math.max(2, maxSamples);
  }

  reset(): void {
    this.samples.length = 0;
    this.linearVel.x = 0;
    this.linearVel.y = 0;
    this.linearVel.z = 0;
    this.angularVel.x = 0;
    this.angularVel.y = 0;
    this.angularVel.z = 0;
  }

  update(pos: Vec3, rot: Vec3, dt: number): void {
    if (dt <= 1e-5 || !Number.isFinite(dt)) return;
    if (this.samples.length > 0) {
      const prev = this.samples[this.samples.length - 1];
      const clampedDt = Math.max(1 / 240, Math.min(dt, 0.05));
      const ivx = clamp((pos.x - prev.x) / clampedDt, -18, 18);
      const ivy = clamp((pos.y - prev.y) / clampedDt, -18, 18);
      const ivz = clamp((pos.z - prev.z) / clampedDt, -22, 22);
      const iwx = clamp((rot.x - prev.rx) / clampedDt, -20, 20);
      const iwy = clamp((rot.y - prev.ry) / clampedDt, -20, 20);
      const iwz = clamp((rot.z - prev.rz) / clampedDt, -20, 20);

      // Üstel düşük geçiren filtre + yeni örneğe daha yüksek ağırlık
      const alpha = 1 - Math.exp(-26 * clampedDt);
      this.linearVel.x += (ivx - this.linearVel.x) * alpha;
      this.linearVel.y += (ivy - this.linearVel.y) * alpha;
      this.linearVel.z += (ivz - this.linearVel.z) * alpha;
      this.angularVel.x += (iwx - this.angularVel.x) * alpha;
      this.angularVel.y += (iwy - this.angularVel.y) * alpha;
      this.angularVel.z += (iwz - this.angularVel.z) * alpha;
    }

    this.samples.push({
      x: pos.x,
      y: pos.y,
      z: pos.z,
      rx: rot.x,
      ry: rot.y,
      rz: rot.z,
      dt,
    });
    if (this.samples.length > this.maxSamples) {
      this.samples.shift();
    }
  }
}

/**
 * Hızlı smaçlarda topun raketin içinden geçmesini (tunneling) önleyen
 * swept-segment / düzlem Continuous Collision Detection (CCD) testi.
 * Göreli hareket (top - raket) üzerinden [0, 1] aralığındaki ilk temas anını bulur.
 */
export function sweptPaddleBallHit(
  prevBall: Vec3,
  currBall: Vec3,
  prevPaddle: Vec3,
  currPaddle: Vec3,
  paddleNormal: Vec3,
  paddleRadiusX = 0.2,
  paddleRadiusY = 0.24,
  ballRadius = BALL_RADIUS,
): PaddleHitCandidate {
  const n = normalizeOr(paddleNormal, { x: 0, y: 0, z: -1 });

  // Göreli top konumu: rel(t) = ball(t) - paddle(t)
  const rel0 = {
    x: prevBall.x - prevPaddle.x,
    y: prevBall.y - prevPaddle.y,
    z: prevBall.z - prevPaddle.z,
  };
  const rel1 = {
    x: currBall.x - currPaddle.x,
    y: currBall.y - currPaddle.y,
    z: currBall.z - currPaddle.z,
  };

  const d0 = dot(rel0, n);
  const d1 = dot(rel1, n);
  const thickness = ballRadius + 0.022;

  // 1) Adım içinde düzlemi ön/arka yüzünden kesme (tunneling önleme)
  let t = -1;
  if (d0 >= -thickness && d1 <= thickness && d0 > d1 + 1e-6) {
    t = clamp((d0 - ballRadius * 0.25) / (d0 - d1), 0, 1);
  } else if (d0 <= thickness && d1 >= -thickness && d1 > d0 + 1e-6) {
    t = clamp((-d0 - ballRadius * 0.25) / (d1 - d0), 0, 1);
  } else if (Math.abs(d1) <= thickness) {
    // 2) Zaten raket hacmine değiyor / hafif nüfuz etmiş
    t = 1;
  } else if (Math.abs(d0) <= thickness) {
    t = 0;
  }

  if (t < 0) {
    return { hit: false, t: 1, contact: { ...currBall }, distance: Infinity };
  }

  const rx = rel0.x + (rel1.x - rel0.x) * t;
  const ry = rel0.y + (rel1.y - rel0.y) * t;
  const rz = rel0.z + (rel1.z - rel0.z) * t;

  // Düzlem içi vektör (normal bileşeni çıkarılmış)
  const dn = rx * n.x + ry * n.y + rz * n.z;
  const px = rx - dn * n.x;
  const py = ry - dn * n.y;
  const pz = rz - dn * n.z;

  const lateralSq =
    (px * px) / Math.max(0.01, paddleRadiusX * paddleRadiusX) +
    ((py * py) / Math.max(0.01, paddleRadiusY * paddleRadiusY)) +
    ((pz * pz) / Math.max(0.01, paddleRadiusX * paddleRadiusX)) * 0.35;

  const dist = Math.hypot(rx, ry, rz);
  if (lateralSq > 1.0) {
    return { hit: false, t, contact: { ...currBall }, distance: dist };
  }

  const contact = {
    x: prevBall.x + (currBall.x - prevBall.x) * t,
    y: prevBall.y + (currBall.y - prevBall.y) * t,
    z: prevBall.z + (currBall.z - prevBall.z) * t,
  };
  return { hit: true, t, contact, distance: dist };
}

/**
 * Gerçek görünür raket lastiği düzlemine (bladeCenter + orthonormal tangentU/tangentV/normal)
 * dayalı yüksek hassasiyetli swept-segment CCD testi ve temas yüzeyi düzeltmesi (contact snap).
 * Hayalet/boşluklu vuruşları önlemek için yalnızca gerçek lastik sınırları ve <=2 cm tolerans içinde tetiklenir.
 */
export function sweptBladePlaneHit(
  prevBall: Vec3,
  currBall: Vec3,
  prevBladeCenter: Vec3,
  currBladeCenter: Vec3,
  bladeNormal: Vec3,
  bladeTangentU: Vec3,
  bladeTangentV: Vec3,
  bladeRadiusU = 0.075,
  bladeRadiusV = 0.082,
  paddleHalfThickness = 0.009,
  ballRadius = BALL_RADIUS,
  maxMargin = 0.012,
  out?: BladePlaneHitCandidate,
): BladePlaneHitCandidate {
  const res: BladePlaneHitCandidate = out ?? {
    hit: false,
    t: 1,
    contact: { x: currBall.x, y: currBall.y, z: currBall.z },
    faceSign: 1,
    distance: Infinity,
    contactGapCm: Infinity,
  };

  const nLen = Math.hypot(bladeNormal.x, bladeNormal.y, bladeNormal.z) || 1;
  const nx = bladeNormal.x / nLen;
  const ny = bladeNormal.y / nLen;
  const nz = bladeNormal.z / nLen;

  const uLen = Math.hypot(bladeTangentU.x, bladeTangentU.y, bladeTangentU.z) || 1;
  const ux = bladeTangentU.x / uLen;
  const uy = bladeTangentU.y / uLen;
  const uz = bladeTangentU.z / uLen;

  const vLen = Math.hypot(bladeTangentV.x, bladeTangentV.y, bladeTangentV.z) || 1;
  const vx = bladeTangentV.x / vLen;
  const vy = bladeTangentV.y / vLen;
  const vz = bladeTangentV.z / vLen;

  const rel0x = prevBall.x - prevBladeCenter.x;
  const rel0y = prevBall.y - prevBladeCenter.y;
  const rel0z = prevBall.z - prevBladeCenter.z;

  const rel1x = currBall.x - currBladeCenter.x;
  const rel1y = currBall.y - currBladeCenter.y;
  const rel1z = currBall.z - currBladeCenter.z;

  const d0 = rel0x * nx + rel0y * ny + rel0z * nz;
  const d1 = rel1x * nx + rel1y * ny + rel1z * nz;

  const contactDist = Math.max(0.012, paddleHalfThickness + ballRadius);
  const tol = clamp(maxMargin, 0.002, 0.02);
  const hitBand = contactDist + tol;

  let t = -1;
  let faceSign: 1 | -1 = d0 >= 0 ? 1 : -1;

  if (d0 >= contactDist && d1 <= contactDist && d0 > d1 + 1e-6) {
    t = clamp((d0 - contactDist) / (d0 - d1), 0, 1);
    faceSign = 1;
  } else if (d0 <= -contactDist && d1 >= -contactDist && d1 > d0 + 1e-6) {
    t = clamp((-contactDist - d0) / (d1 - d0), 0, 1);
    faceSign = -1;
  } else if (Math.abs(d0) <= hitBand) {
    t = 0;
    faceSign = d0 >= 0 ? 1 : -1;
  } else if (Math.abs(d1) <= hitBand) {
    t = 1;
    faceSign = d1 >= 0 ? 1 : -1;
  }

  if (t < 0) {
    res.hit = false;
    res.t = 1;
    res.contact.x = currBall.x;
    res.contact.y = currBall.y;
    res.contact.z = currBall.z;
    res.distance = Math.abs(d1);
    res.contactGapCm = Math.abs(Math.abs(d1) - contactDist) * 100;
    return res;
  }

  const rx = rel0x + (rel1x - rel0x) * t;
  const ry = rel0y + (rel1y - rel0y) * t;
  const rz = rel0z + (rel1z - rel0z) * t;

  const inU = rx * ux + ry * uy + rz * uz;
  const inV = rx * vx + ry * vy + rz * vz;

  const effU = Math.max(0.03, bladeRadiusU + ballRadius * 0.45 + tol * 0.5);
  const effV = Math.max(0.03, bladeRadiusV + ballRadius * 0.45 + tol * 0.5);
  const ellipSq = (inU * inU) / (effU * effU) + (inV * inV) / (effV * effV);

  const distAtT = Math.hypot(rx, ry, rz);
  const rawPlaneDist = Math.abs(rx * nx + ry * ny + rz * nz);
  if (ellipSq > 1.0) {
    res.hit = false;
    res.t = t;
    res.contact.x = currBall.x;
    res.contact.y = currBall.y;
    res.contact.z = currBall.z;
    res.distance = distAtT;
    res.contactGapCm = Math.abs(rawPlaneDist - contactDist) * 100;
    return res;
  }

  // Blade world position at t + exact rubber surface snap along face normal
  const bx = prevBladeCenter.x + (currBladeCenter.x - prevBladeCenter.x) * t;
  const by = prevBladeCenter.y + (currBladeCenter.y - prevBladeCenter.y) * t;
  const bz = prevBladeCenter.z + (currBladeCenter.z - prevBladeCenter.z) * t;

  const offsetN = faceSign * contactDist;
  res.hit = true;
  res.t = t;
  res.faceSign = faceSign;
  res.distance = distAtT;
  res.contactGapCm = Math.abs(rawPlaneDist - contactDist) * 100;
  res.contact.x = bx + ux * inU + vx * inV + nx * offsetN;
  res.contact.y = by + uy * inU + vy * inV + ny * offsetN;
  res.contact.z = bz + uz * inU + vz * inV + nz * offsetN;
  return res;
}

/**
 * Çarpışma impulsunu normal bileşen (elastiklik / restitution) ve teğetsel bileşen
 * (sürtünme & spin transferi) olarak ayırarak gerçekçi topspin, backspin ve sidespin üretir.
 */
export function resolvePaddleImpact(
  ballVel: Vec3,
  ballSpinZ: number,
  ballSpinX: number,
  paddleVel: Vec3,
  paddleAngVel: Vec3,
  paddleNormal: Vec3,
  params: PaddleImpactParams = {},
): PaddleImpactResult {
  const n = normalizeOr(paddleNormal, { x: 0, y: 0.14, z: -0.99 });
  const restitution = clamp(params.restitution ?? 0.88, 0.5, 1.18);
  const friction = clamp(params.friction ?? 0.72, 0.15, 1.2);
  const spinTransfer = clamp(params.spinTransfer ?? 0.58, 0.1, 1.4);
  const lever = params.angularLever ?? 0.08;
  const bias = params.topspinBias ?? 0;

  // Açısal hızdan raket temas noktasındaki teğetsel ek hız (ω_paddle × r)
  const effPaddleVel: Vec3 = {
    x: paddleVel.x + paddleAngVel.y * lever * n.z - paddleAngVel.z * lever * n.y,
    y: paddleVel.y + paddleAngVel.z * lever * n.x - paddleAngVel.x * lever * n.z,
    z: paddleVel.z + paddleAngVel.x * lever * n.y - paddleAngVel.y * lever * n.x,
  };

  // Göreli hız: v_rel = v_ball - v_paddle
  const relVel: Vec3 = {
    x: ballVel.x - effPaddleVel.x,
    y: ballVel.y - effPaddleVel.y,
    z: ballVel.z - effPaddleVel.z,
  };

  const vRelN = dot(relVel, n);
  const relTan: Vec3 = {
    x: relVel.x - vRelN * n.x,
    y: relVel.y - vRelN * n.y,
    z: relVel.z - vRelN * n.z,
  };
  const tanSpeed = Math.hypot(relTan.x, relTan.y, relTan.z);

  // Normal impuls: raketin baktığı yöne doğru elastik geri tepme
  const approachSpeed = Math.abs(Math.min(vRelN, 0));
  const outNormalSpeed = Math.max(2.6, approachSpeed * restitution + Math.max(0, dot(effPaddleVel, n)) * 0.45);
  const normalImpulse = approachSpeed + outNormalSpeed;

  // Teğetsel sürtünme etkisi (tarama yönü: -relTan yani raketin topa göre sürtme yönü)
  const brushX = -relTan.x;
  const brushY = -relTan.y;
  // Coulomb: kauçuğun istediği kayma impulsu mu*J_n'i aşarsa temas kayar
  const gripScale = coulombScale(tanSpeed * SHELL_STICK_FACTOR, normalImpulse, friction);
  const kickScale = friction * 0.28 * gripScale;
  const frictionPhase: FrictionPhase = gripScale < 1 ? 'slip' : 'stick';

  const velocity: Vec3 = {
    x: effPaddleVel.x + n.x * outNormalSpeed + brushX * kickScale + ballSpinZ * 0.04,
    y: effPaddleVel.y + n.y * outNormalSpeed + brushY * kickScale + 0.35,
    z: effPaddleVel.z + n.z * outNormalSpeed,
  };

  // Spin transferi: yukarı tarama => topspin (+), aşağı tarama => backspin (-), yana tarama => sidespin
  const incomingDecay = 0.22;
  const spinX = clamp(
    -ballSpinX * incomingDecay + (brushY * spinTransfer * gripScale + bias * 0.72) * (0.65 + friction * 0.55),
    -3.2,
    3.2,
  );
  const spinZ = clamp(
    -ballSpinZ * incomingDecay + brushX * spinTransfer * gripScale * (0.65 + friction * 0.55),
    -3.2,
    3.2,
  );

  const omega = spinPairToOmega(spinX, spinZ, velocity.z <= 0 ? -1 : 1);
  const impactStrength = clamp((normalImpulse + tanSpeed * 0.35) / 11.0, 0.15, 1.5);
  const spinMagnitude = Math.hypot(spinX, spinZ);

  return {
    velocity,
    spinZ,
    spinX,
    omega,
    frictionPhase,
    tangentialImpulse: tanSpeed * kickScale,
    normalImpulse,
    tangentialSpeed: tanSpeed,
    impactStrength,
    spinMagnitude,
  };
}

/**
 * File temasını z=0 kesişimindeki ara enterpolasyonlu yükseklik ile kontrol eder.
 * - block: top filenin altına/gövdesine takılır (geri seker)
 * - graze: top file bandına sürtüp geçebilir (gerçekçi yavaşlama ve yön sapması + LET tespiti)
 */
export function checkNetCollision(
  prevY: number,
  prevZ: number,
  pos: Vec3,
  vel: Vec3,
  prevX?: number,
  spinZ = 0,
): NetCollisionResult {
  if (prevZ * pos.z > 0) return { hit: false, grazed: false };
  const denom = prevZ - pos.z;
  const t = Math.abs(denom) > 1e-6 ? clamp(prevZ / denom, 0, 1) : 1;
  const crossX = prevX !== undefined ? prevX + (pos.x - prevX) * t : pos.x;
  if (Math.abs(crossX) >= TABLE_HALF_W + 0.12) return { hit: false, grazed: false };

  const crossY = prevY + (pos.y - prevY) * t;
  const netTop = TABLE_HEIGHT + NET_HEIGHT;
  const blockLimit = netTop - 0.014;
  const grazeLimit = netTop + BALL_RADIUS * 0.45;

  if (crossY >= grazeLimit) return { hit: false, grazed: false };

  if (crossY >= blockLimit) {
    // Üst banda sürtme: gerçekçi yavaşlama, hafif yükselme ve spin kaynaklı yön sapması
    vel.z *= 0.8;
    vel.x = vel.x * 0.88 + spinZ * 0.12;
    vel.y = Math.max(vel.y * 0.68, 0.38);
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
 * Sidespin (spinZ): yüzey sürtünmesiyle yana doğru yön sapması verir.
 */
export function bounceOnTable(
  prevY: number,
  pos: Vec3,
  vel: Vec3,
  spinZ: number,
  spinX = 0,
  ballRadius = BALL_RADIUS,
): TableBounceResult | null {
  const surfaceY = TABLE_HEIGHT + ballRadius;
  if (!(prevY >= surfaceY && pos.y < surfaceY && vel.y < 0)) return null;
  const side = getTableSideAt(pos.x, pos.z);
  if (!side) return null;
  const impact = Math.abs(vel.y);
  pos.y = surfaceY;

  const restitution = clamp(0.82 - spinX * 0.035, 0.66, 0.92);
  vel.y = impact * restitution;
  const inX = vel.x;
  const inZ = vel.z;
  vel.x = applySpinOnBounce(vel.x, spinZ);

  const dirZ = vel.z >= 0 ? 1 : -1;
  const speedZ = Math.abs(vel.z);
  if (spinX > 0) {
    // Topspin ileri ivmelenme
    vel.z = dirZ * (speedZ + spinX * 0.34);
  } else if (spinX < 0) {
    // Backspin frenleme
    vel.z = dirZ * Math.max(speedZ * 0.42, speedZ + spinX * 0.4);
  }

  // Spin kaynaklı teğetsel impuls Coulomb konisini aşamaz (alçak/sıyırma sekmelerde kayar)
  const dvx = vel.x - inX;
  const dvz = vel.z - inZ;
  const grip = coulombScale(Math.hypot(dvx, dvz), impact * (1 + restitution), TABLE_FRICTION_MU);
  if (grip < 1) {
    vel.x = inX + dvx * grip;
    vel.z = inZ + dvz * grip;
  }

  return { side, impact, spinZ: spinZ * 0.64, spinX: spinX * 0.62, frictionPhase: grip < 1 ? 'slip' : 'stick' };
}

/** Sabit adımlı akümülatör. step false dönerse kalan süre atılır. Dönüş: ara değerleme oranı (0..1). */
export class FixedStepper {
  private accumulator = 0;
  private readonly stepDt: number;

  constructor(stepDt = FIXED_STEP) {
    this.stepDt = stepDt;
  }

  advance(frameDt: number, step: (dt: number) => boolean): number {
    this.accumulator += Math.max(0, Math.min(frameDt, MAX_FRAME_DT));
    let count = 0;
    while (this.accumulator >= this.stepDt - 1e-9 && count < MAX_SUBSTEPS) {
      this.accumulator -= this.stepDt;
      count += 1;
      if (!step(this.stepDt)) {
        this.accumulator = 0;
        break;
      }
    }
    if (count >= MAX_SUBSTEPS) {
      this.accumulator = Math.min(this.accumulator, this.stepDt);
    }
    return Math.max(0, this.accumulator / this.stepDt);
  }

  reset(): void {
    this.accumulator = 0;
  }
}


/* ---------- Coulomb tutma/kayma ---------- */

export type FrictionPhase = 'stick' | 'slip';

/** Masa yüzeyi - top sürtünme katsayısı. */
export const TABLE_FRICTION_MU = 0.25;
/** İnce kabuk küre: kaymayı tamamen durduran teğetsel impuls = 0.4 * m * |u_t|. */
export const SHELL_STICK_FACTOR = 0.4;

/** İstenen teğetsel hız değişimini |J_t| <= mu * J_n konisine sığdıran ölçek (birim kütle). */
export function coulombScale(demandImpulse: number, normalImpulse: number, mu: number): number {
  const limit = Math.max(0, mu * normalImpulse);
  return demandImpulse <= limit || demandImpulse <= 1e-9 ? 1 : limit / demandImpulse;
}

/* ---------- Görsel dönüş (quaternion) ---------- */

export interface QuatLike {
  x: number;
  y: number;
  z: number;
  w: number;
}

/** Okunabilirlik için: 60 Hz'de kare başına ~36° üst sınırı. */
export const MAX_VISUAL_OMEGA = 38;
const VISUAL_OMEGA_PER_SPIN = 14;

/** spinPairToOmega ile aynı eksen/işaret kuralı, görsel hızda (rad/s). Yerinde yazar. */
export function visualOmega(spinX: number, spinZ: number, velZ: number, out: Vec3): Vec3 {
  const dir = velZ <= 0 ? 1 : -1;
  out.x = -spinX * dir * VISUAL_OMEGA_PER_SPIN;
  out.y = -spinZ * dir * VISUAL_OMEGA_PER_SPIN;
  out.z = 0;
  const len = Math.hypot(out.x, out.y);
  if (len > MAX_VISUAL_OMEGA) {
    out.x *= MAX_VISUAL_OMEGA / len;
    out.y *= MAX_VISUAL_OMEGA / len;
  }
  return out;
}

/** q <- exp(omega*dt/2) * q (dünya eksenli). Tahsis yapmaz. */
export function integrateOrientation(q: QuatLike, omega: Vec3, dt: number): void {
  const speed = Math.hypot(omega.x, omega.y, omega.z);
  if (speed * dt < 1e-7) return;
  const half = speed * dt * 0.5;
  const s = Math.sin(half) / speed;
  const ax = omega.x * s;
  const ay = omega.y * s;
  const az = omega.z * s;
  const aw = Math.cos(half);
  const { x, y, z, w } = q;
  const nx = aw * x + ax * w + ay * z - az * y;
  const ny = aw * y + ay * w + az * x - ax * z;
  const nz = aw * z + az * w + ax * y - ay * x;
  const nw = aw * w - ax * x - ay * y - az * z;
  const inv = 1 / Math.hypot(nx, ny, nz, nw);
  q.x = nx * inv;
  q.y = ny * inv;
  q.z = nz * inv;
  q.w = nw * inv;
}

/* ---------- Görsel squash & stretch ---------- */

export const SQUASH_DURATION = 0.032;
export const SQUASH_PEAK = 0.18;
export const SQUASH_MIN_KMH = 80;

/** + basılma, - esneme; süre bitince 0. İlk karede tepe değerdedir. */
export function squashEnvelope(elapsed: number): number {
  const p = elapsed / SQUASH_DURATION;
  if (!(p >= 0 && p < 1)) return 0;
  if (p < 0.6) return SQUASH_PEAK * Math.cos((p / 0.6) * Math.PI * 0.5);
  return -0.35 * SQUASH_PEAK * Math.sin(((p - 0.6) / 0.4) * Math.PI);
}

/**
 * Sütun düzenli 4x4 matrisin 3x3 kısmına dünya ekseni n boyunca hacim koruyan
 * ölçek uygular (n birim vektör). Konum sütununa dokunmaz.
 */
export function applySquashToMatrix(e: number[], n: Vec3, amount: number): void {
  if (amount === 0) return;
  const axial = 1 - amount;
  const perp = 1 / Math.sqrt(axial);
  for (let c = 0; c < 12; c += 4) {
    const along = (e[c] * n.x + e[c + 1] * n.y + e[c + 2] * n.z) * (axial - perp);
    e[c] = e[c] * perp + n.x * along;
    e[c + 1] = e[c + 1] * perp + n.y * along;
    e[c + 2] = e[c + 2] * perp + n.z * along;
  }
}
