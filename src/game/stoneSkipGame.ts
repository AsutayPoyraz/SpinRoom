import * as THREE from 'three';

export const STONE_WATER_Y = -1.52;
export const STONE_LAUNCH_POS = { x: -6.95, y: 0.92, z: -0.65 } as const;

export interface StoneSimResult {
  skips: number;
  distanceM: number;
  sank: boolean;
}

/**
 * Pure simulation for Bosphorus flat-stone skipping given power (0..1) and spin/angle quality (0..1).
 * Ideal sweet spot: power ~0.68..0.88 and flat skip angle (quality > 0.45).
 */
export function simulateStoneTrajectory(
  power01: number,
  angleQuality01: number,
): { skips: number; distanceM: number; bounceTimes: number[]; bounceXs: number[] } {
  const power = Math.max(0.15, Math.min(1, power01));
  const qual = Math.max(0, Math.min(1, angleQuality01));

  // Weak or poorly angled tosses splash and sink immediately
  if (power < 0.28 || qual < 0.22) {
    const dist = 4.2 + power * 4.0;
    return { skips: 0, distanceM: Number(dist.toFixed(1)), bounceTimes: [], bounceXs: [] };
  }

  const maxSkips = Math.min(
    11,
    Math.max(1, Math.round((power * 0.55 + qual * 0.65) * 9.5)),
  );
  const bounceTimes: number[] = [];
  const bounceXs: number[] = [];
  let t = 0.42;
  let x = STONE_LAUNCH_POS.x - (3.8 + power * 2.6);
  for (let i = 0; i < maxSkips; i += 1) {
    bounceTimes.push(t);
    bounceXs.push(x);
    const stepT = Math.max(0.14, 0.34 - i * 0.022);
    t += stepT;
    x -= Math.max(0.85, (1.95 * power + 0.5) * Math.pow(0.86, i));
  }
  const dist = Math.abs(x - STONE_LAUNCH_POS.x);
  return {
    skips: maxSkips,
    distanceM: Number(dist.toFixed(1)),
    bounceTimes,
    bounceXs,
  };
}

export interface StoneSkipProp {
  group: THREE.Group;
  launchThrow: (power01: number, angleQuality01: number, onBounce: (x: number, y: number, z: number, skipIndex: number) => void, onFinish: (skips: number, distanceM: number) => void) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

export function buildStoneSkipProp(): StoneSkipProp {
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
  group.name = 'pierStoneSkipping';

  // Wicker-style stone bowl sitting beside the outer pier rail
  const bowlMat = trackMat(new THREE.MeshStandardMaterial({ color: '#7c5838', roughness: 0.78 }));
  const stoneMat = trackMat(new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.65 }));

  const bowl = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.15, 0.11, 0.09, 14)),
    bowlMat,
  );
  bowl.position.set(-6.75, 0.045, -0.65);
  bowl.castShadow = true;
  group.add(bowl);

  const pebbleGeo = trackGeo(new THREE.SphereGeometry(0.036, 10, 8));
  for (let i = 0; i < 4; i += 1) {
    const p = new THREE.Mesh(pebbleGeo, stoneMat);
    p.scale.set(1.2, 0.4, 1.0);
    p.position.set(
      -6.75 + (i % 2 === 0 ? -0.04 : 0.04),
      0.08 + i * 0.012,
      -0.65 + (i < 2 ? -0.035 : 0.035),
    );
    group.add(p);
  }

  // Active thrown pebble
  const activeStone = new THREE.Mesh(pebbleGeo, stoneMat);
  activeStone.scale.set(1.3, 0.38, 1.15);
  activeStone.visible = false;
  group.add(activeStone);

  // Expanding water ripple rings pool (zero per-frame alloc)
  const rippleGeo = trackGeo(new THREE.RingGeometry(0.08, 0.14, 24));
  const ripples: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; active: boolean; life: number }[] = [];
  for (let i = 0; i < 8; i += 1) {
    const mat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#e0f2fe',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const mesh = new THREE.Mesh(rippleGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    group.add(mesh);
    ripples.push({ mesh, mat, active: false, life: 0 });
  }
  let nextRipple = 0;

  const spawnRipple = (x: number, z: number): void => {
    const r = ripples[nextRipple % ripples.length];
    nextRipple += 1;
    r.active = true;
    r.life = 0;
    r.mesh.position.set(x, STONE_WATER_Y + 0.04, z);
    r.mesh.scale.setScalar(1);
    r.mesh.visible = true;
    r.mat.opacity = 0.72;
  };

  let simActive = false;
  let simElapsed = 0;
  let bounceTimes: number[] = [];
  let bounceXs: number[] = [];
  let nextBounceIdx = 0;
  let totalSkips = 0;
  let totalDist = 0;
  let zDrift = 0;
  let bounceCb: ((x: number, y: number, z: number, skipIndex: number) => void) | null = null;
  let finishCb: ((skips: number, distanceM: number) => void) | null = null;

  const launchThrow = (
    power01: number,
    angleQuality01: number,
    onBounce: (x: number, y: number, z: number, skipIndex: number) => void,
    onFinish: (skips: number, distanceM: number) => void,
  ): void => {
    const plan = simulateStoneTrajectory(power01, angleQuality01);
    bounceTimes = plan.bounceTimes;
    bounceXs = plan.bounceXs;
    totalSkips = plan.skips;
    totalDist = plan.distanceM;
    nextBounceIdx = 0;
    simElapsed = 0;
    zDrift = (Math.random() - 0.5) * 0.8;
    simActive = true;
    bounceCb = onBounce;
    finishCb = onFinish;
    activeStone.visible = true;
    activeStone.position.set(STONE_LAUNCH_POS.x, STONE_LAUNCH_POS.y, STONE_LAUNCH_POS.z);
  };

  const update = (dt: number): void => {
    for (const r of ripples) {
      if (!r.active) continue;
      r.life += dt;
      const p = r.life / 1.15;
      if (p >= 1) {
        r.active = false;
        r.mesh.visible = false;
      } else {
        r.mesh.scale.setScalar(1 + p * 7.5);
        r.mat.opacity = 0.72 * (1 - p);
      }
    }

    if (!simActive) return;
    simElapsed += dt;

    if (bounceTimes.length === 0) {
      // Single sink splash at 0.45s
      const p = Math.min(1, simElapsed / 0.45);
      const sx = THREE.MathUtils.lerp(STONE_LAUNCH_POS.x, STONE_LAUNCH_POS.x - totalDist, p);
      const sy = THREE.MathUtils.lerp(STONE_LAUNCH_POS.y, STONE_WATER_Y, p * p);
      activeStone.position.set(sx, sy, STONE_LAUNCH_POS.z + zDrift * p);
      activeStone.rotation.y += dt * 14;
      if (p >= 1) {
        simActive = false;
        activeStone.visible = false;
        spawnRipple(sx, STONE_LAUNCH_POS.z + zDrift);
        bounceCb?.(sx, STONE_WATER_Y, STONE_LAUNCH_POS.z + zDrift, 0);
        finishCb?.(0, totalDist);
      }
      return;
    }

    const lastT = bounceTimes[bounceTimes.length - 1] + 0.25;
    while (nextBounceIdx < bounceTimes.length && simElapsed >= bounceTimes[nextBounceIdx]) {
      const bx = bounceXs[nextBounceIdx];
      const bz = STONE_LAUNCH_POS.z + zDrift * ((nextBounceIdx + 1) / bounceTimes.length);
      spawnRipple(bx, bz);
      bounceCb?.(bx, STONE_WATER_Y, bz, nextBounceIdx + 1);
      nextBounceIdx += 1;
    }

    if (simElapsed >= lastT) {
      simActive = false;
      activeStone.visible = false;
      finishCb?.(totalSkips, totalDist);
      return;
    }

    // Smooth parabolic interpolation between key bounce times
    let prevT = 0;
    let prevX: number = STONE_LAUNCH_POS.x;
    let prevY: number = STONE_LAUNCH_POS.y;
    let nextT: number = bounceTimes[0];
    let nextX: number = bounceXs[0];
    let nextY: number = STONE_WATER_Y;
    let arcH = 0.08;

    for (let i = 0; i < bounceTimes.length; i += 1) {
      if (simElapsed < bounceTimes[i]) {
        if (i > 0) {
          prevT = bounceTimes[i - 1];
          prevX = bounceXs[i - 1];
          prevY = STONE_WATER_Y;
          arcH = Math.max(0.08, 0.34 - i * 0.025);
        } else {
          arcH = 0.14;
        }
        nextT = bounceTimes[i];
        nextX = bounceXs[i];
        nextY = STONE_WATER_Y;
        break;
      }
      if (i === bounceTimes.length - 1) {
        prevT = bounceTimes[i];
        prevX = bounceXs[i];
        prevY = STONE_WATER_Y;
        nextT = lastT;
        nextX = prevX - 1.1;
        nextY = STONE_WATER_Y - 0.18;
        arcH = 0.05;
      }
    }

    const span = Math.max(0.04, nextT - prevT);
    const u = Math.max(0, Math.min(1, (simElapsed - prevT) / span));
    const sx = THREE.MathUtils.lerp(prevX, nextX, u);
    const baseLineY = THREE.MathUtils.lerp(prevY, nextY, prevY > 0 ? u * u : u);
    const sy = baseLineY + Math.sin(u * Math.PI) * arcH;
    const sz = STONE_LAUNCH_POS.z + zDrift * Math.min(1, simElapsed / lastT);
    activeStone.position.set(sx, sy, sz);
    activeStone.rotation.y += dt * 26;
  };

  return {
    group,
    launchThrow,
    update,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
