import * as THREE from 'three';

export type CatState =
  | 'SLEEP_SOFA'
  | 'WALK_TO_PIER'
  | 'SUNBATHE_PIER'
  | 'WALK_TO_SOFA'
  | 'CHASE_BALL'
  | 'BAT_BALL'
  | 'PET_REACT';

export interface CatSpot {
  x: number;
  y: number;
  z: number;
}

/** Top surface of the empty south sofa armrest (clear of seated Kerem at z = -3.82). */
export const CAT_SOFA_SPOT: CatSpot = { x: 2.34, y: 0.63, z: -3.53 };
/** Safe staging spot right in front of the south sofa edge when jumping down/up. */
export const CAT_SOFA_FLOOR_SPOT: CatSpot = { x: 1.56, y: 0, z: -3.35 };
/** Sliding glass door centerline (must be open to cross x = -4.2). */
export const CAT_DOOR_WAYPOINT: CatSpot = { x: -4.2, y: 0, z: 0.15 };
/** Sunny spot on the Bosphorus teak pier, clear of tea table and rails. */
export const CAT_PIER_SPOT: CatSpot = { x: -5.35, y: 0, z: -1.15 };

const DOOR_X = -4.2;
const DOOR_HALF_PASS_Z = 0.65;
const CAT_WALK_SPEED = 1.15;
const CAT_CHASE_SPEED = 1.75;

export interface CatBrainInput {
  dt: number;
  doorOpen: boolean;
  /** True during opening cutscene / title so cat stays curled peacefully on sofa. */
  cutsceneLocked: boolean;
  /** True when a stray ball is rolling/resting on the indoor floor (PICKUP/POINT_END). */
  ballOnFloor: boolean;
  ballX: number;
  ballZ: number;
}

export interface CatBrainSnapshot {
  state: CatState;
  x: number;
  y: number;
  z: number;
  yaw: number;
  isMoving: boolean;
  speed: number;
  curledAmount: number; // 0 standing, 1 curled asleep
  petTimer: number;
  batPulse: number; // 0..1 paw swat arc
}

export interface CatBrain {
  readonly snapshot: CatBrainSnapshot;
  update: (input: CatBrainInput) => { batImpulse?: { dx: number; dz: number } };
  triggerPet: () => boolean;
  resetToSofa: () => void;
  setDoorPolicySunbathe: (preferPier: boolean) => void;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

/**
 * Pure TypeScript finite-state machine & door-safe pathing for the yalı tabby cat.
 * Guarantees the cat never walks through the closed sliding glass door at x = -4.2.
 */
export function createCatBrain(): CatBrain {
  const snap: CatBrainSnapshot = {
    state: 'SLEEP_SOFA',
    x: CAT_SOFA_SPOT.x,
    y: CAT_SOFA_SPOT.y,
    z: CAT_SOFA_SPOT.z,
    yaw: -Math.PI * 0.55,
    isMoving: false,
    speed: 0,
    curledAmount: 1,
    petTimer: 0,
    batPulse: 0,
  };

  let stateTimer = 0;
  let preferPier = false;
  let nextMoodTimer = 14;
  let batTimer = 0;
  let batCooldown = 0;
  let prePetState: CatState = 'SLEEP_SOFA';

  const moveToward = (tx: number, tz: number, speed: number, dt: number, doorOpen: boolean): boolean => {
    const dx = tx - snap.x;
    const dz = tz - snap.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= 0.08) {
      snap.isMoving = false;
      snap.speed = 0;
      return true;
    }

    const step = Math.min(dist, speed * dt);
    const nx = snap.x + (dx / dist) * step;
    const nz = snap.z + (dz / dist) * step;

    // Strict glass-door barrier: never allow crossing x = -4.2 when closed or outside opening Z
    const crossingDoorX =
      (snap.x >= DOOR_X && nx < DOOR_X) || (snap.x < DOOR_X && nx >= DOOR_X);
    if (crossingDoorX && (!doorOpen || Math.abs(nz - CAT_DOOR_WAYPOINT.z) > DOOR_HALF_PASS_Z)) {
      snap.isMoving = false;
      snap.speed = 0;
      return false;
    }

    snap.x = nx;
    snap.z = nz;
    const targetYaw = Math.atan2(dx, dz);
    snap.yaw = lerpAngle(snap.yaw, targetYaw, 1 - Math.exp(-8 * dt));
    snap.isMoving = true;
    snap.speed = speed;
    return Math.hypot(tx - snap.x, tz - snap.z) <= 0.08;
  };

  const resetToSofa = (): void => {
    snap.state = 'SLEEP_SOFA';
    snap.x = CAT_SOFA_SPOT.x;
    snap.y = CAT_SOFA_SPOT.y;
    snap.z = CAT_SOFA_SPOT.z;
    snap.yaw = -Math.PI * 0.55;
    snap.isMoving = false;
    snap.speed = 0;
    snap.curledAmount = 1;
    snap.petTimer = 0;
    snap.batPulse = 0;
    stateTimer = 0;
    batTimer = 0;
    preferPier = false;
    nextMoodTimer = 14;
  };

  const triggerPet = (): boolean => {
    if (snap.state !== 'PET_REACT') {
      prePetState =
        snap.state === 'SUNBATHE_PIER' || snap.x < DOOR_X
          ? 'SUNBATHE_PIER'
          : 'SLEEP_SOFA';
    }
    snap.state = 'PET_REACT';
    snap.petTimer = 2.8;
    snap.isMoving = false;
    snap.speed = 0;
    return true;
  };

  const update = (input: CatBrainInput): { batImpulse?: { dx: number; dz: number } } => {
    const dt = clamp(Number.isFinite(input.dt) ? input.dt : 0, 0, 0.08);
    if (dt === 0) return {};

    stateTimer += dt;
    if (batCooldown > 0) batCooldown = Math.max(0, batCooldown - dt);

    // During opening cutscene or title intro, keep cat peacefully asleep on sofa armrest
    if (input.cutsceneLocked && snap.state !== 'PET_REACT') {
      if (snap.state !== 'SLEEP_SOFA') {
        resetToSofa();
      }
      snap.curledAmount = snap.curledAmount + (1 - snap.curledAmount) * (1 - Math.exp(-5 * dt));
      snap.isMoving = false;
      snap.speed = 0;
      return {};
    }

    if (snap.state === 'PET_REACT') {
      snap.petTimer = Math.max(0, snap.petTimer - dt);
      const targetCurl = snap.y > 0.2 ? 0.5 : 0.1;
      snap.curledAmount += (targetCurl - snap.curledAmount) * (1 - Math.exp(-7 * dt));
      if (snap.petTimer <= 0) {
        snap.state = prePetState === 'SUNBATHE_PIER' && snap.x < DOOR_X ? 'SUNBATHE_PIER' : 'SLEEP_SOFA';
        stateTimer = 0;
      }
      return {};
    }

    const canChaseBall =
      input.ballOnFloor &&
      batCooldown <= 0 &&
      snap.x >= DOOR_X &&
      input.ballX > DOOR_X + 0.35 &&
      input.ballX < 3.85 &&
      input.ballZ > -4.2 &&
      input.ballZ < 4.5;

    if (
      canChaseBall &&
      (snap.state === 'SLEEP_SOFA' || snap.state === 'WALK_TO_SOFA' || snap.state === 'WALK_TO_PIER')
    ) {
      snap.state = 'CHASE_BALL';
      stateTimer = 0;
    }

    // Gentle autonomous preference between sofa nap and sunny pier when sliding door is open
    nextMoodTimer -= dt;
    if (nextMoodTimer <= 0) {
      nextMoodTimer = input.doorOpen ? 16 : 12;
      if (snap.state === 'SLEEP_SOFA' && input.doorOpen) {
        preferPier = true;
        snap.state = 'WALK_TO_PIER';
        stateTimer = 0;
      } else if (snap.state === 'SUNBATHE_PIER' && input.doorOpen) {
        preferPier = false;
        snap.state = 'WALK_TO_SOFA';
        stateTimer = 0;
      }
    }

    let result: { batImpulse?: { dx: number; dz: number } } = {};

    switch (snap.state) {
      case 'SLEEP_SOFA': {
        snap.x += (CAT_SOFA_SPOT.x - snap.x) * (1 - Math.exp(-6 * dt));
        snap.y += (CAT_SOFA_SPOT.y - snap.y) * (1 - Math.exp(-6 * dt));
        snap.z += (CAT_SOFA_SPOT.z - snap.z) * (1 - Math.exp(-6 * dt));
        snap.yaw = lerpAngle(snap.yaw, -Math.PI * 0.55, 1 - Math.exp(-4 * dt));
        snap.curledAmount += (1 - snap.curledAmount) * (1 - Math.exp(-5 * dt));
        snap.isMoving = false;
        snap.speed = 0;
        if (preferPier && input.doorOpen) {
          snap.state = 'WALK_TO_PIER';
          stateTimer = 0;
        }
        break;
      }

      case 'SUNBATHE_PIER': {
        snap.y += (0 - snap.y) * (1 - Math.exp(-7 * dt));
        snap.curledAmount += (0.85 - snap.curledAmount) * (1 - Math.exp(-4 * dt));
        snap.isMoving = false;
        snap.speed = 0;
        if (!preferPier && input.doorOpen && stateTimer > 12) {
          snap.state = 'WALK_TO_SOFA';
          stateTimer = 0;
        }
        break;
      }

      case 'WALK_TO_PIER': {
        snap.curledAmount += (0 - snap.curledAmount) * (1 - Math.exp(-8 * dt));
        // If door closed before crossing, safely turn back to sofa
        if (!input.doorOpen && snap.x >= DOOR_X) {
          preferPier = false;
          snap.state = 'WALK_TO_SOFA';
          stateTimer = 0;
          break;
        }
        // Step down cleanly from sofa armrest onto floor
        if (snap.y > 0.02) {
          snap.y = Math.max(0, snap.y - dt * 2.1);
          moveToward(CAT_SOFA_FLOOR_SPOT.x, CAT_SOFA_FLOOR_SPOT.z, CAT_WALK_SPEED * 0.9, dt, input.doorOpen);
          break;
        }
        snap.y = 0;
        if (snap.x > DOOR_X + 0.05) {
          moveToward(CAT_DOOR_WAYPOINT.x - 0.25, CAT_DOOR_WAYPOINT.z, CAT_WALK_SPEED, dt, input.doorOpen);
        } else {
          const arrived = moveToward(CAT_PIER_SPOT.x, CAT_PIER_SPOT.z, CAT_WALK_SPEED, dt, input.doorOpen);
          if (arrived) {
            snap.state = 'SUNBATHE_PIER';
            stateTimer = 0;
          }
        }
        break;
      }

      case 'WALK_TO_SOFA': {
        snap.curledAmount += (0 - snap.curledAmount) * (1 - Math.exp(-8 * dt));
        if (snap.x < DOOR_X) {
          if (!input.doorOpen) {
            // Stay safely on pier if door closed behind the cat
            snap.state = 'SUNBATHE_PIER';
            stateTimer = 0;
            snap.isMoving = false;
            snap.speed = 0;
            break;
          }
          moveToward(CAT_DOOR_WAYPOINT.x + 0.35, CAT_DOOR_WAYPOINT.z, CAT_WALK_SPEED, dt, input.doorOpen);
          break;
        }
        const distToFloorSpot = Math.hypot(
          CAT_SOFA_FLOOR_SPOT.x - snap.x,
          CAT_SOFA_FLOOR_SPOT.z - snap.z,
        );
        if (distToFloorSpot > 0.16 && snap.y < 0.15) {
          moveToward(CAT_SOFA_FLOOR_SPOT.x, CAT_SOFA_FLOOR_SPOT.z, CAT_WALK_SPEED, dt, input.doorOpen);
        } else {
          const arrived = moveToward(CAT_SOFA_SPOT.x, CAT_SOFA_SPOT.z, CAT_WALK_SPEED * 0.9, dt, input.doorOpen);
          snap.y = Math.min(CAT_SOFA_SPOT.y, snap.y + dt * 2.0);
          if (arrived && Math.abs(snap.y - CAT_SOFA_SPOT.y) < 0.04) {
            snap.y = CAT_SOFA_SPOT.y;
            snap.state = 'SLEEP_SOFA';
            stateTimer = 0;
          }
        }
        break;
      }

      case 'CHASE_BALL': {
        snap.curledAmount += (0 - snap.curledAmount) * (1 - Math.exp(-9 * dt));
        if (!input.ballOnFloor || stateTimer > 3.2) {
          snap.state = 'WALK_TO_SOFA';
          stateTimer = 0;
          break;
        }
        if (snap.y > 0.02) {
          snap.y = Math.max(0, snap.y - dt * 2.4);
          moveToward(CAT_SOFA_FLOOR_SPOT.x, CAT_SOFA_FLOOR_SPOT.z, CAT_CHASE_SPEED, dt, input.doorOpen);
          break;
        }
        snap.y = 0;
        const arrived = moveToward(input.ballX, input.ballZ, CAT_CHASE_SPEED, dt, input.doorOpen);
        if (arrived || Math.hypot(input.ballX - snap.x, input.ballZ - snap.z) < 0.42) {
          snap.state = 'BAT_BALL';
          batTimer = 0.55;
          snap.isMoving = false;
          snap.speed = 0;
          const bdx = input.ballX - snap.x;
          const bdz = input.ballZ - snap.z;
          const len = Math.max(0.01, Math.hypot(bdx, bdz));
          result = {
            batImpulse: { dx: (bdx / len) * 0.55, dz: (bdz / len) * 0.55 },
          };
        }
        break;
      }

      case 'BAT_BALL': {
        batTimer -= dt;
        snap.batPulse = Math.max(0, Math.sin((1 - clamp(batTimer / 0.55, 0, 1)) * Math.PI));
        if (batTimer <= 0) {
          snap.batPulse = 0;
          batCooldown = 9;
          snap.state = input.doorOpen && preferPier ? 'WALK_TO_PIER' : 'WALK_TO_SOFA';
          stateTimer = 0;
        }
        break;
      }
    }

    return result;
  };

  return {
    snapshot: snap,
    update,
    triggerPet,
    resetToSofa,
    setDoorPolicySunbathe: (next: boolean) => {
      preferPier = next;
    },
  };
}

function createTabbyFurTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Warm ginger-ochre tabby base
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#c88042');
  grad.addColorStop(0.55, '#d69758');
  grad.addColorStop(1, '#f0ddc4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Soft curved mackerel tabby stripes
  ctx.fillStyle = 'rgba(72, 42, 22, 0.52)';
  for (let i = 0; i < 8; i += 1) {
    const x = 14 + i * 32;
    ctx.beginPath();
    ctx.ellipse(x, 76 + (i % 2) * 18, 9, 64, 0.16, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle cream forehead/chest patch dots
  ctx.fillStyle = 'rgba(252, 240, 220, 0.35)';
  for (let i = 0; i < 90; i += 1) {
    const rx = (i * 47) % 256;
    const ry = 140 + ((i * 73) % 116);
    ctx.fillRect(rx, ry, 5, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface TabbyCatVisual {
  group: THREE.Group;
  updateVisual: (snap: CatBrainSnapshot, elapsed: number) => void;
  dispose: () => void;
}

export function buildTabbyCatMesh(): TabbyCatVisual {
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

  const furTex = createTabbyFurTexture();
  const furMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: furTex,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );
  const creamMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#f2e4ce', roughness: 0.92 }),
  );
  const pinkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#e5989b', roughness: 0.72 }),
  );
  const eyeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#d99a26',
      emissive: '#3d2404',
      emissiveIntensity: 0.3,
      roughness: 0.18,
    }),
  );
  const pupilMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#14110f', roughness: 0.2 }),
  );

  const group = new THREE.Group();
  group.name = 'yaliTabbyCat';

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.15;
  group.add(bodyPivot);

  // Soft capsule torso
  const torso = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.088, 0.22, 8, 14)), furMat);
  torso.rotation.x = Math.PI / 2;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  // Cream belly chest puff
  const chest = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.072, 12, 10)), creamMat);
  chest.position.set(0, -0.02, 0.11);
  chest.scale.set(0.88, 0.85, 0.95);
  bodyPivot.add(chest);

  // Articulated Head
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.085, 0.175);
  bodyPivot.add(headPivot);

  const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.082, 14, 12)), furMat);
  head.scale.set(1.06, 0.94, 0.98);
  head.castShadow = true;
  headPivot.add(head);

  const muzzle = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.036, 10, 8)), creamMat);
  muzzle.position.set(0, -0.018, 0.068);
  muzzle.scale.set(1.2, 0.8, 0.85);
  headPivot.add(muzzle);

  const nose = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.012, 8, 6)), pinkMat);
  nose.position.set(0, -0.008, 0.095);
  headPivot.add(nose);

  // Triangular ears with inner pink cone
  const earGeo = trackGeo(new THREE.ConeGeometry(0.028, 0.06, 4));
  const innerEarGeo = trackGeo(new THREE.ConeGeometry(0.015, 0.038, 4));
  const leftEar = new THREE.Group();
  leftEar.position.set(-0.048, 0.068, 0.005);
  leftEar.rotation.z = 0.24;
  leftEar.add(new THREE.Mesh(earGeo, furMat));
  const leftInner = new THREE.Mesh(innerEarGeo, pinkMat);
  leftInner.position.set(0, -0.004, 0.012);
  leftEar.add(leftInner);
  headPivot.add(leftEar);

  const rightEar = new THREE.Group();
  rightEar.position.set(0.048, 0.068, 0.005);
  rightEar.rotation.z = -0.24;
  rightEar.add(new THREE.Mesh(earGeo, furMat));
  const rightInner = new THREE.Mesh(innerEarGeo, pinkMat);
  rightInner.position.set(0, -0.004, 0.012);
  rightEar.add(rightInner);
  headPivot.add(rightEar);

  // Amber eyes + simple eyelid blink scale
  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.015, 8, 8));
  const pupilGeo = trackGeo(new THREE.SphereGeometry(0.008, 6, 6));
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.032, 0.014, 0.066);
  const leftPupil = new THREE.Mesh(pupilGeo, pupilMat);
  leftPupil.position.set(0, 0, 0.011);
  leftEye.add(leftPupil);
  headPivot.add(leftEye);

  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.032, 0.014, 0.066);
  const rightPupil = new THREE.Mesh(pupilGeo, pupilMat);
  rightPupil.position.set(0, 0, 0.011);
  rightEye.add(rightPupil);
  headPivot.add(rightEye);

  // Articulated tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.02, -0.155);
  bodyPivot.add(tailPivot);
  const tailBase = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.022, 0.16, 6, 8)), furMat);
  tailBase.position.set(0, 0.06, -0.06);
  tailBase.rotation.x = -0.68;
  tailBase.castShadow = true;
  tailPivot.add(tailBase);
  const tailTip = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.024, 8, 6)), creamMat);
  tailTip.position.set(0, 0.125, -0.12);
  tailPivot.add(tailTip);

  // 4 stubby legs
  const legGeo = trackGeo(new THREE.CapsuleGeometry(0.024, 0.085, 6, 8));
  const makeLeg = (lx: number, lz: number): THREE.Group => {
    const p = new THREE.Group();
    p.position.set(lx, -0.045, lz);
    const m = new THREE.Mesh(legGeo, furMat);
    m.position.y = -0.045;
    m.castShadow = true;
    p.add(m);
    const paw = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.024, 8, 6)), creamMat);
    paw.position.set(0, -0.095, 0.008);
    paw.scale.set(1, 0.65, 1.15);
    p.add(paw);
    bodyPivot.add(p);
    return p;
  };
  const flLeg = makeLeg(-0.052, 0.1);
  const frLeg = makeLeg(0.052, 0.1);
  const blLeg = makeLeg(-0.055, -0.1);
  const brLeg = makeLeg(0.055, -0.1);

  const updateVisual = (snap: CatBrainSnapshot, elapsed: number): void => {
    group.position.set(snap.x, snap.y, snap.z);
    group.rotation.y = snap.yaw;

    const curl = snap.curledAmount;
    const breathFreq = curl > 0.6 ? 2.1 : 3.2;
    const breath = Math.sin(elapsed * breathFreq);

    // Lower body neatly when curled on sofa armrest or sunbathing on pier
    bodyPivot.position.y = 0.15 - curl * 0.055 + breath * 0.005;
    torso.scale.set(1 + curl * 0.16 + breath * 0.025, 1 - curl * 0.08, 1 + curl * 0.14);

    // Occasional ear twitch
    const twitchWindow = Math.sin(elapsed * 0.9);
    const earTwitch = twitchWindow > 0.96 ? Math.sin(elapsed * 32) * 0.22 : 0;
    leftEar.rotation.z = 0.24 + earTwitch;
    rightEar.rotation.z = -0.24 - (snap.state === 'PET_REACT' ? 0.12 : 0);

    // Eyelids blink or squint happily when asleep/petted
    const periodicBlink = Math.sin(elapsed * 1.15) > 0.975 ? 0.18 : 1;
    const eyeScaleY =
      curl > 0.65 ? 0.18 : snap.state === 'PET_REACT' ? 0.28 + Math.sin(elapsed * 5) * 0.08 : periodicBlink;
    leftEye.scale.y = eyeScaleY;
    rightEye.scale.y = eyeScaleY;

    // Head tuck & happy rub animation
    if (snap.state === 'PET_REACT') {
      headPivot.rotation.set(-0.22 + Math.sin(elapsed * 6) * 0.1, Math.sin(elapsed * 4.5) * 0.28, 0.08);
      tailPivot.rotation.set(0.35, Math.sin(elapsed * 8) * 0.45, 0);
    } else if (curl > 0.6) {
      headPivot.rotation.set(0.24 + breath * 0.02, 0.45 * curl, 0.12);
      tailPivot.rotation.set(-0.65, 0.85 * curl + Math.sin(elapsed * 1.3) * 0.14, 0);
    } else {
      headPivot.rotation.set(0, Math.sin(elapsed * 0.8) * 0.12, 0);
      tailPivot.rotation.set(0.18, Math.sin(elapsed * (snap.isMoving ? 6 : 2.2)) * 0.28, 0);
    }

    // Leg walk cycle vs tucked paws vs bat swat
    if (snap.isMoving) {
      const p = elapsed * (snap.speed * 8.5);
      const swing = Math.sin(p) * 0.48;
      flLeg.rotation.x = swing;
      brLeg.rotation.x = swing;
      frLeg.rotation.x = -swing;
      blLeg.rotation.x = -swing;
    } else if (snap.state === 'BAT_BALL') {
      flLeg.rotation.x = 0;
      blLeg.rotation.x = 0;
      brLeg.rotation.x = 0;
      frLeg.rotation.x = -snap.batPulse * 1.25;
    } else {
      const tuck = curl * 1.05;
      flLeg.rotation.x = -tuck;
      frLeg.rotation.x = -tuck;
      blLeg.rotation.x = tuck * 0.8;
      brLeg.rotation.x = tuck * 0.8;
    }
  };

  return {
    group,
    updateVisual,
    dispose: () => {
      furTex.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
