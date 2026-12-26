import * as THREE from 'three';
import { drawFaceCanvas, drawShirtPatternCanvas } from './characterTextures';
import type { ProceduralTexturePack } from './textures';
import type { CharacterData, OpponentProfile } from './types';
import {
  applySeatedGestureOverlay,
  computeHandJointTargets,
  createEmptySeatedPoseSpec,
  dampValue,
  evaluateSeatedIdlePose,
  lerpValue,
  type HandJointTargets,
  type SeatedGestureInput,
  type SeatedPoseSpec,
} from './seatedGesture';
import { createFacialAnimator, type FacialExpressionState } from './facialAnimator';
import type { FootworkTargets } from './footworkAnimator';
import {
  extractBladeWorldTransform,
  type ArmIKPose,
  type BladeWorldTransform,
} from './armIKSolver';

export interface ArticulatedCharacter {
  root: THREE.Group; // named 'characterRoot', y = 0, rotation.x === 0 ALWAYS
  hips: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  torso: THREE.Group; // alias to spine for compatibility
  headPivot: THREE.Group; // alias to head for compatibility
  shoulderL: THREE.Group;
  upperArmL: THREE.Group;
  elbowL: THREE.Group;
  forearmL: THREE.Group;
  wristL: THREE.Group;
  handL: THREE.Group;
  shoulderR: THREE.Group;
  upperArmR: THREE.Group;
  elbowR: THREE.Group;
  forearmR: THREE.Group;
  wristR: THREE.Group;
  handR: THREE.Group;
  racketSocket: THREE.Group;
  hipL: THREE.Group;
  thighL: THREE.Group;
  kneeL: THREE.Group;
  shinL: THREE.Group;
  footL: THREE.Group;
  hipR: THREE.Group;
  thighR: THREE.Group;
  kneeR: THREE.Group;
  shinR: THREE.Group;
  footR: THREE.Group;
  racketGroup: THREE.Group;
  shadowDisc: THREE.Mesh;
  applyAppearance: (data: CharacterData) => void;
  setPoseIdle: (time: number, readyStance?: boolean) => void;
  setPoseWalk: (phase: number, speedRatio: number) => void;
  setPoseBendPickup: (amount: number, reachY: number) => void;
  setPoseSwing: (swingAmount: number, forehand: boolean) => void;
  setPoseSeated: (
    time: number,
    variant?: number,
    gesture?: boolean | SeatedGestureInput,
  ) => void;
  setPoseStandUp: (progress: number) => void;
  setPoseReach: (progress: number, time?: number) => void;
  setRacketVisible: (visible: boolean) => void;
  setLookTarget: (worldX: number, worldY: number, worldZ: number, blend: number) => void;
  setTalking: (talking: boolean, time: number) => void;
  setExpression?: (mood: FacialExpressionState, durationSec?: number) => void;
  updateFace?: (params: {
    dt: number;
    time: number;
    speaking: boolean;
    mood?: FacialExpressionState;
    voiceEnergy?: number;
  }) => void;
  resetFaceSpeech?: () => void;
  setIdleProp?: (prop: 'none' | 'towel' | 'tea', progress?: number) => void;
  applyFootwork?: (ft: FootworkTargets) => void;
  applyArmIK?: (ik: ArmIKPose) => void;
  getBladeWorldTransform?: (out: BladeWorldTransform) => boolean;
  dispose: () => void;
}

// Anatomical leg segment lengths (meters) used for analytical 2-bone foot grounding
const HIP_OFFSET_Y = 0.04;
const THIGH_LEN = 0.42;
const SHIN_LEN = 0.43;
const SOLE_BOTTOM = 0.036;

/**
 * Builds a smooth elliptical organic limb/torso geometry via LatheGeometry,
 * eliminating flat CylinderGeometry and BoxGeometry blockiness.
 */
function makeEllipticLathe(
  profile: Array<[number, number]>,
  segments: number,
  scaleX: number,
  scaleZ: number,
  sculptFn?: (x: number, y: number, z: number) => [number, number, number],
): THREE.BufferGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
  const geo = new THREE.LatheGeometry(pts, segments);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i) * scaleX;
    let y = pos.getY(i);
    let z = pos.getZ(i) * scaleZ;
    if (sculptFn) {
      [x, y, z] = sculptFn(x, y, z);
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a realistic vertex-sculpted human skull with tapered jaw, chin, cheekbones,
 * slight brow ridge, and flat temples. Uses phiStart = -Math.PI/2 so u = 0.5 aligns +Z.
 */
function makeSculptedHeadGeometry(
  widthScale = 1.0,
  jawSharpness = 0.0,
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.105, 40, 32, -Math.PI / 2, Math.PI * 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const ny = y / 0.105; // -1 (chin) .. +1 (crown)
    const nz = z / 0.105; // -1 (back) .. +1 (front)
    const absX = Math.abs(x) / 0.105;

    // Natural head height & width proportions (~7.5 head ratio at ~1.78m tall)
    x *= 0.85 * widthScale;
    y *= 1.14;
    z *= 0.96;

    // Back of cranium depth
    if (nz < 0 && ny > -0.25) {
      z -= 0.014 * Math.sin(Math.max(0, (ny + 0.25) / 1.25) * Math.PI) * (-nz);
    }

    // Taper lower jaw & sculpt athletic chin
    if (ny < -0.1) {
      const k = Math.min(1, (-ny - 0.1) / 0.9);
      const jawTaper = 1.0 - k * (0.31 + jawSharpness * 0.08);
      x *= jawTaper;
      if (nz > 0.25) {
        const chinBell = Math.exp(-Math.pow((ny + 0.72) * 3.2, 2)) * Math.max(0, nz - 0.2);
        z += chinBell * (0.018 + jawSharpness * 0.005);
        y -= chinBell * 0.008;
      }
      if (ny < -0.3 && ny > -0.68 && absX > 0.45 && nz > -0.15) {
        x += Math.sign(x) * (0.006 + jawSharpness * 0.004) * (1 - Math.abs(ny + 0.48) * 2.5);
      }
    }

    // Cheekbone subtle contour
    if (nz > 0.25 && ny > -0.2 && ny < 0.18) {
      const cheek =
        Math.exp(-Math.pow((absX - 0.56) * 3.8, 2)) * Math.exp(-Math.pow((ny + 0.02) * 4.5, 2));
      z += cheek * 0.007;
      x += Math.sign(x) * cheek * 0.005;
    }

    // Subtle brow ridge & eye socket hollowing
    if (nz > 0.55) {
      const eyeSocket =
        Math.exp(-Math.pow((absX - 0.34) * 5.2, 2)) * Math.exp(-Math.pow((ny - 0.12) * 6.0, 2));
      z -= eyeSocket * 0.0075;

      const brow = Math.exp(-Math.pow((ny - 0.29) * 7.0, 2)) * Math.exp(-Math.pow(absX * 1.9, 2));
      z += brow * 0.005;
    }

    // Flatten temples slightly
    if (ny > 0.1 && ny < 0.55 && absX > 0.65 && nz > 0.05) {
      x *= 0.96;
    }

    // Slight forehead slope
    if (ny > 0.42 && nz > 0.2) {
      z -= (ny - 0.42) * 0.015 * nz;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sculpted ear via ExtrudeGeometry.
 */
function makeEarGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, -0.022);
  s.bezierCurveTo(-0.012, -0.02, -0.014, 0.018, 0.0, 0.028);
  s.bezierCurveTo(0.012, 0.032, 0.019, 0.016, 0.014, -0.004);
  s.bezierCurveTo(0.011, -0.018, 0.006, -0.024, 0, -0.022);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.008,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.0025,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.center();
  return geo;
}

/**
 * Builds a detailed table tennis racket with walnut wood-grain flared LatheGeometry handle,
 * beveled plywood blade core, and textured pimple rubber faces.
 * Local origin (0, 0, 0) sits right in the middle of the handle grip!
 */
export function buildRacketAssembly(
  tex: ProceduralTexturePack,
  styleIndex: number = 0,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'racketAssembly';

  const bladeShape = new THREE.Shape();
  bladeShape.absellipse(0, 0.088, 0.075, 0.082, 0, Math.PI * 2, false, 0);

  const bladeGeo = trackGeo(
    new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.0095,
      bevelEnabled: true,
      bevelThickness: 0.0018,
      bevelSize: 0.0018,
      bevelSegments: 3,
      curveSegments: 32,
    }),
  );
  bladeGeo.center();

  const edgeColor = styleIndex === 2 ? 0x1e3a8a : 0x251d17;
  const frontColor = styleIndex === 2 ? 0x2563eb : 0xffffff;
  const handleTint = styleIndex === 1 ? 0xd9a87a : 0xffffff;

  const frontMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: frontColor,
      map: styleIndex === 2 ? undefined : tex.rubberRedMap,
      bumpMap: tex.rubberBump,
      bumpScale: 0.0032,
      roughness: 0.4,
      metalness: 0,
      clearcoat: 0.22,
      clearcoatRoughness: 0.52,
    }),
  );
  const backMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: styleIndex === 2 ? 0xc23530 : 0xffffff,
      map: styleIndex === 2 ? tex.rubberRedMap : tex.rubberBlackMap,
      bumpMap: tex.rubberBump,
      bumpScale: 0.0032,
      roughness: 0.42,
      metalness: 0,
      clearcoat: 0.14,
      clearcoatRoughness: 0.55,
    }),
  );
  const edgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: edgeColor,
      roughness: 0.5,
      metalness: 0.14,
    }),
  );
  const woodEdgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex.walnutWoodMap,
      color: 0xdab990,
      roughness: 0.74,
      metalness: 0,
    }),
  );
  const handleMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex.walnutWoodMap,
      color: handleTint,
      roughness: 0.68,
      metalness: 0,
    }),
  );

  // Blade wood core + protective edge tape
  const bladeCore = new THREE.Mesh(bladeGeo, edgeMat);
  bladeCore.name = 'racketBlade';
  bladeCore.position.set(0, 0.125, 0);
  bladeCore.castShadow = true;
  bladeCore.receiveShadow = true;
  g.add(bladeCore);

  // Rubber sheet faces
  const rubberShape = new THREE.Shape();
  rubberShape.absellipse(0, 0.088, 0.0725, 0.079, 0, Math.PI * 2, false, 0);
  const rubberGeo = trackGeo(
    new THREE.ExtrudeGeometry(rubberShape, {
      depth: 0.0024,
      bevelEnabled: true,
      bevelThickness: 0.0006,
      bevelSize: 0.0005,
      bevelSegments: 2,
      curveSegments: 32,
    }),
  );
  rubberGeo.center();

  const frontRubber = new THREE.Mesh(rubberGeo, frontMat);
  frontRubber.name = 'racketFrontRubber';
  frontRubber.position.set(0, 0.125, 0.0074);
  frontRubber.castShadow = true;
  frontRubber.receiveShadow = true;
  g.add(frontRubber);

  const backRubber = new THREE.Mesh(rubberGeo, backMat);
  backRubber.name = 'racketBackRubber';
  backRubber.position.set(0, 0.125, -0.0074);
  backRubber.castShadow = true;
  backRubber.receiveShadow = true;
  g.add(backRubber);

  // Ergonomic flared walnut handle centered around local y = 0 for clean socket gripping
  const handleGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.002, -0.068],
        [0.0195, -0.064],
        [0.0185, -0.05],
        [0.0155, -0.026],
        [0.014, 0.005],
        [0.0155, 0.035],
        [0.022, 0.054],
        [0.002, 0.056],
      ],
      20,
      1.18,
      0.76,
    ),
  );
  const handle = new THREE.Mesh(handleGeo, handleMat);
  handle.name = 'racketHandle';
  handle.castShadow = true;
  handle.receiveShadow = true;
  g.add(handle);

  // Light plywood wing shoulders at blade throat
  const throatGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.016, 0.0],
        [0.026, 0.016],
        [0.022, 0.03],
      ],
      16,
      1.1,
      0.42,
    ),
  );
  const throat = new THREE.Mesh(throatGeo, woodEdgeMat);
  throat.position.set(0, 0.034, 0);
  throat.castShadow = true;
  throat.receiveShadow = true;
  g.add(throat);

  return g;
}

interface ArticulatedHandRig {
  wrist: THREE.Group;
  hand: THREE.Group;
  applyJoints: (
    curl: number,
    spread: number,
    thumbCurl: number,
    gripFactor: number,
    dt: number,
  ) => void;
}

/**
 * Builds an articulated hand (`wristPivot -> palm -> thumb(proximal+distal) + 4x(proximal+distal)`)
 * with smooth tapered 2-joint phalanges, rounded wrist-palm bridge, natural relaxed resting curl,
 * and smooth transition into racket grip when `gripFactor = 1`.
 */
function buildHandGroup(
  skinMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  isRacketGrip: boolean,
  isLeft: boolean,
): ArticulatedHandRig {
  const s = isLeft ? -1 : 1;
  const wrist = new THREE.Group();
  wrist.name = isLeft ? 'wristL' : 'wristR';

  // Smooth anatomical wrist-to-forearm joint bridge (eliminates spherical/detached look)
  const wristBridgeGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.006, -0.016],
        [0.0235, -0.008],
        [0.0245, 0.005],
        [0.0225, 0.016],
        [0.006, 0.021],
      ],
      14,
      1.04,
      0.74,
    ),
  );
  const wristBridge = new THREE.Mesh(wristBridgeGeo, skinMat);
  wristBridge.castShadow = true;
  wristBridge.receiveShadow = true;
  wrist.add(wristBridge);

  const hg = new THREE.Group();
  hg.name = isLeft ? 'handL' : 'handR';
  wrist.add(hg);

  // Flattened, gently rounded anatomical palm with sculpted thenar arch
  const palmGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.005, -0.004],
        [0.024, 0.004],
        [0.034, 0.024],
        [0.0355, 0.048],
        [0.028, 0.064],
        [0.008, 0.068],
      ],
      16,
      1.12,
      0.48,
      (x, y, z) => {
        // Subtle natural palmar cup toward the front (+Z) and slight thumb-pad fullness
        if (y > 0.01 && y < 0.058 && z > 0) {
          const hollow = Math.exp(-Math.pow((x / 0.024), 2)) * Math.sin(((y - 0.01) / 0.048) * Math.PI);
          z -= hollow * 0.0025;
        }
        return [x, y, z];
      },
    ),
  );
  const palm = new THREE.Mesh(palmGeo, skinMat);
  palm.castShadow = true;
  palm.receiveShadow = true;
  hg.add(palm);

  // Shared 2-segment tapered capsule-lathe geometries for proximal & distal phalanges
  const proxGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.003, -0.004],
        [0.0084, 0.003],
        [0.0079, 0.018],
        [0.0072, 0.033],
        [0.0035, 0.037],
      ],
      10,
      1.0,
      0.92,
    ),
  );
  const distGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.0025, -0.0035],
        [0.0068, 0.003],
        [0.0061, 0.015],
        [0.0046, 0.025],
        [0.002, 0.029],
      ],
      10,
      0.98,
      0.9,
    ),
  );

  const fingerProximals: THREE.Group[] = [];
  const fingerDistals: THREE.Group[] = [];
  const fingerWidthScales = [0.96, 1.0, 0.96, 0.84];
  const fingerLenScales = [0.88, 1.02, 0.95, 0.76];
  const knuckleY = [0.060, 0.063, 0.061, 0.056];

  for (let i = 0; i < 4; i++) {
    const proxPivot = new THREE.Group();
    proxPivot.name = `fingerProximal${isLeft ? 'L' : 'R'}_${i}`;
    const fx = (i - 1.5) * 0.0168 * (isLeft ? -1 : 1);
    proxPivot.position.set(fx, knuckleY[i], 0.003);

    const proxMesh = new THREE.Mesh(proxGeo, skinMat);
    proxMesh.scale.set(fingerWidthScales[i], fingerLenScales[i], fingerWidthScales[i]);
    proxMesh.castShadow = true;
    proxMesh.receiveShadow = true;
    proxPivot.add(proxMesh);

    const distPivot = new THREE.Group();
    distPivot.name = `fingerDistal${isLeft ? 'L' : 'R'}_${i}`;
    distPivot.position.set(0, 0.034 * fingerLenScales[i], 0);

    const distMesh = new THREE.Mesh(distGeo, skinMat);
    distMesh.scale.set(fingerWidthScales[i], fingerLenScales[i], fingerWidthScales[i]);
    distMesh.castShadow = true;
    distMesh.receiveShadow = true;
    distPivot.add(distMesh);

    proxPivot.add(distPivot);
    hg.add(proxPivot);
    fingerProximals.push(proxPivot);
    fingerDistals.push(distPivot);
  }

  // Articulated 2-segment opposing thumb
  const thumbProxPivot = new THREE.Group();
  thumbProxPivot.name = `thumbProximal${isLeft ? 'L' : 'R'}`;
  thumbProxPivot.position.set(-s * 0.029, 0.025, 0.009);
  const thumbProxMesh = new THREE.Mesh(proxGeo, skinMat);
  thumbProxMesh.scale.set(1.18, 0.78, 1.12);
  thumbProxMesh.castShadow = true;
  thumbProxMesh.receiveShadow = true;
  thumbProxPivot.add(thumbProxMesh);

  const thumbDistPivot = new THREE.Group();
  thumbDistPivot.name = `thumbDistal${isLeft ? 'L' : 'R'}`;
  thumbDistPivot.position.set(0, 0.027, 0);
  const thumbDistMesh = new THREE.Mesh(distGeo, skinMat);
  thumbDistMesh.scale.set(1.15, 0.82, 1.08);
  thumbDistMesh.castShadow = true;
  thumbDistMesh.receiveShadow = true;
  thumbDistPivot.add(thumbDistMesh);

  thumbProxPivot.add(thumbDistPivot);
  hg.add(thumbProxPivot);

  // Pre-allocated scratch target & state for zero-GC smoothing
  const jointScratch: HandJointTargets = {
    fingerProximalX: [0, 0, 0, 0],
    fingerDistalX: [0, 0, 0, 0],
    fingerSpreadZ: [0, 0, 0, 0],
    thumbProximal: { x: 0, y: 0, z: 0 },
    thumbDistalX: 0,
  };
  let initialized = false;

  const applyJoints = (
    curl: number,
    spread: number,
    thumbCurl: number,
    gripFactor: number,
    dt: number,
  ) => {
    computeHandJointTargets(curl, spread, thumbCurl, gripFactor, isLeft, jointScratch);
    const lambda = 13.0;
    if (!initialized || dt <= 0) {
      for (let i = 0; i < 4; i++) {
        fingerProximals[i].rotation.x = jointScratch.fingerProximalX[i];
        fingerProximals[i].rotation.z = jointScratch.fingerSpreadZ[i];
        fingerDistals[i].rotation.x = jointScratch.fingerDistalX[i];
      }
      thumbProxPivot.rotation.set(
        jointScratch.thumbProximal.x,
        jointScratch.thumbProximal.y,
        jointScratch.thumbProximal.z,
      );
      thumbDistPivot.rotation.x = jointScratch.thumbDistalX;
      initialized = true;
      return;
    }

    for (let i = 0; i < 4; i++) {
      fingerProximals[i].rotation.x = dampValue(
        fingerProximals[i].rotation.x,
        jointScratch.fingerProximalX[i],
        lambda,
        dt,
      );
      fingerProximals[i].rotation.z = dampValue(
        fingerProximals[i].rotation.z,
        jointScratch.fingerSpreadZ[i],
        lambda,
        dt,
      );
      fingerDistals[i].rotation.x = dampValue(
        fingerDistals[i].rotation.x,
        jointScratch.fingerDistalX[i],
        lambda,
        dt,
      );
    }
    thumbProxPivot.rotation.x = dampValue(
      thumbProxPivot.rotation.x,
      jointScratch.thumbProximal.x,
      lambda,
      dt,
    );
    thumbProxPivot.rotation.y = dampValue(
      thumbProxPivot.rotation.y,
      jointScratch.thumbProximal.y,
      lambda,
      dt,
    );
    thumbProxPivot.rotation.z = dampValue(
      thumbProxPivot.rotation.z,
      jointScratch.thumbProximal.z,
      lambda,
      dt,
    );
    thumbDistPivot.rotation.x = dampValue(
      thumbDistPivot.rotation.x,
      jointScratch.thumbDistalX,
      lambda,
      dt,
    );
  };

  // Initialize into natural relaxed curl or racket grip immediately
  applyJoints(0.48, 0.05, 0.36, isRacketGrip ? 1 : 0, 0);

  return { wrist, hand: hg, applyJoints };
}

export function createArticulatedCharacter(
  tex: ProceduralTexturePack,
  initial: CharacterData,
): ArticulatedCharacter {
  // ── ROOT (characterRoot: y = 0 ALWAYS, rotation.x === 0 ALWAYS) ──
  const root = new THREE.Group();
  root.name = 'characterRoot';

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

  // Dedicated 1024x1024 Face CanvasTexture per character instance
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = 1024;
  faceCanvas.height = 1024;
  drawFaceCanvas(faceCanvas, {
    skinHex: initial.ten_rengi,
    hairHex: initial.sac_rengi,
    eyeHex: initial.goz_rengi,
    beardStyle: initial.sakal_stili,
    beardDensity: initial.sakal_yogunlugu,
    eyeScale: 0.85 + (initial.goz_buyuklugu / 100) * 0.3,
  });
  const faceTexture = new THREE.CanvasTexture(faceCanvas);
  faceTexture.colorSpace = THREE.SRGBColorSpace;
  faceTexture.generateMipmaps = true;
  faceTexture.minFilter = THREE.LinearMipmapLinearFilter;
  faceTexture.magFilter = THREE.LinearFilter;
  faceTexture.anisotropy = 8;

  // PBR Materials
  const faceMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: faceTexture,
      roughness: 0.76,
      metalness: 0,
    }),
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initial.ten_rengi,
      roughness: 0.74,
      metalness: 0,
    }),
  );
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initial.sac_rengi,
      bumpMap: tex.hairStrandBump,
      bumpScale: 0.008,
      roughness: 0.88,
      metalness: 0,
    }),
  );
  const shirtMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initial.kiyafet_rengi,
      bumpMap: tex.fabricBump,
      bumpScale: 0.0038,
      roughnessMap: tex.fabricRough,
      roughness: 0.88,
      metalness: 0.01,
    }),
  );

  // Dedicated procedural 1024x512 jersey CanvasTexture for single-mesh torso (eliminates multi-mesh Z-fighting)
  const shirtPatternCanvas = document.createElement('canvas');
  shirtPatternCanvas.width = 1024;
  shirtPatternCanvas.height = 512;
  drawShirtPatternCanvas(shirtPatternCanvas, {
    baseHex: initial.kiyafet_rengi,
    accentHex: initial.yaka_aksan_rengi ?? '#e6eaef',
    hasChestPanel: Boolean(initial.gogus_yaka_paneli),
  });
  const shirtPatternTexture = new THREE.CanvasTexture(shirtPatternCanvas);
  shirtPatternTexture.colorSpace = THREE.SRGBColorSpace;
  shirtPatternTexture.wrapS = THREE.RepeatWrapping;
  shirtPatternTexture.wrapT = THREE.ClampToEdgeWrapping;
  shirtPatternTexture.generateMipmaps = true;
  shirtPatternTexture.minFilter = THREE.LinearMipmapLinearFilter;
  shirtPatternTexture.magFilter = THREE.LinearFilter;
  shirtPatternTexture.anisotropy = 8;

  const torsoMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: shirtPatternTexture,
      bumpMap: tex.fabricBump,
      bumpScale: 0.0038,
      roughnessMap: tex.fabricRough,
      roughness: 0.88,
      metalness: 0.01,
    }),
  );

  const shirtAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initial.yaka_aksan_rengi ?? '#e6eaef',
      bumpMap: tex.fabricBump,
      bumpScale: 0.003,
      roughness: 0.86,
      metalness: 0.01,
    }),
  );
  const shortsMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initial.sort_rengi ?? '#191d23',
      bumpMap: tex.fabricBump,
      bumpScale: 0.0032,
      roughness: 0.9,
      metalness: 0.02,
    }),
  );
  const sockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initial.corap_rengi ?? '#eceef2',
      bumpMap: tex.fabricBump,
      bumpScale: 0.002,
      roughness: 0.92,
    }),
  );
  const shoeUpperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initial.ayakkabi_rengi ?? '#f0f2f5',
      bumpMap: tex.fabricBump,
      bumpScale: 0.0024,
      roughness: 0.56,
    }),
  );
  const shoeAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initial.ayakkabi_aksan_rengi ?? initial.kiyafet_rengi,
      roughness: 0.5,
    }),
  );
  const shoeSoleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#2c333c',
      roughness: 0.82,
    }),
  );
  const glassFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#15181c',
      roughness: 0.24,
      metalness: 0.78,
    }),
  );
  const accessoryMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1e4b86',
      bumpMap: tex.fabricBump,
      bumpScale: 0.003,
      roughness: 0.88,
    }),
  );

  // Soft Ground Contact Shadow
  const shadowDisc = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.06, 0.86)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: tex.shadowDisc,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      }),
    ),
  );
  shadowDisc.name = 'groundShadowDisc';
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.012;
  root.add(shadowDisc);

  // =========================================================================
  // HIPS (~0.92m standing)
  // =========================================================================
  const hips = new THREE.Group();
  hips.name = 'hips';
  hips.position.y = 0.926;
  root.add(hips);

  const pelvisGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.01, -0.095],
        [0.132, -0.075],
        [0.158, -0.02],
        [0.154, 0.045],
        [0.138, 0.095],
        [0.08, 0.105],
      ],
      28,
      1.06,
      0.78,
      (x, y, z) => {
        if (z < 0 && y < 0.03) {
          z -= Math.exp(-Math.pow((y + 0.04) * 14, 2)) * 0.024 * Math.cos((x / 0.16) * Math.PI * 0.4);
        }
        return [x, y, z];
      },
    ),
  );
  const pelvis = new THREE.Mesh(pelvisGeo, shortsMat);
  pelvis.castShadow = true;
  pelvis.receiveShadow = true;
  hips.add(pelvis);

  const waistBandGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.136, 0.08],
        [0.141, 0.105],
        [0.134, 0.122],
      ],
      26,
      1.06,
      0.78,
    ),
  );
  const waistBand = new THREE.Mesh(waistBandGeo, shirtAccentMat);
  waistBand.castShadow = true;
  waistBand.receiveShadow = true;
  waistBand.visible = false;
  hips.add(waistBand);

  // =========================================================================
  // SPINE -> CHEST -> NECK -> HEAD
  // =========================================================================
  const spine = new THREE.Group();
  spine.name = 'spine';
  spine.position.set(0, 0.075, 0);
  hips.add(spine);

  const chest = new THREE.Group();
  chest.name = 'chest';
  chest.position.set(0, 0.14, 0);
  spine.add(chest);

  const torsoGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.02, -0.02],
        [0.136, 0.0],
        [0.132, 0.09],
        [0.144, 0.19],
        [0.165, 0.3],
        [0.184, 0.4],
        [0.196, 0.47],
        [0.178, 0.525],
        [0.118, 0.558],
        [0.068, 0.578],
        [0.048, 0.585],
      ],
      32,
      1.12,
      0.72,
      (x, y, z) => {
        if (z > 0 && y > 0.31 && y < 0.5) {
          const c = Math.sin(((y - 0.31) / 0.19) * Math.PI);
          const side = Math.exp(-Math.pow((Math.abs(x) - 0.065) * 14, 2));
          z += c * side * 0.024;
        }
        if (z < 0 && y > 0.28 && y < 0.52) {
          const back = Math.sin(((y - 0.28) / 0.24) * Math.PI);
          z -= back * 0.015;
        }
        if (y > 0.12) {
          z += (y - 0.12) * 0.018;
        }
        return [x, y, z];
      },
    ),
  );
  // Placed at y = -0.14 relative to chest so waist sits seamlessly on hips (single clean mesh, no overlapping chest yoke)
  const torsoMesh = new THREE.Mesh(torsoGeo, torsoMat);
  torsoMesh.position.y = -0.14;
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  chest.add(torsoMesh);

  // Collar ring (polo / crew neck accent)
  const collarGroup = new THREE.Group();
  collarGroup.position.y = -0.14;
  const collarGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.068, 0.555],
        [0.078, 0.572],
        [0.072, 0.592],
        [0.06, 0.588],
      ],
      28,
      1.04,
      0.94,
    ),
  );
  const collar = new THREE.Mesh(collarGeo, shirtAccentMat);
  collar.position.set(0, -0.002, 0.008);
  collar.castShadow = true;
  collar.receiveShadow = true;
  collarGroup.add(collar);
  chest.add(collarGroup);

  // Neck joint
  const neck = new THREE.Group();
  neck.name = 'neck';
  neck.position.set(0, 0.415, 0.008);
  chest.add(neck);

  const neckGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.09, -0.02],
        [0.064, 0.007],
        [0.052, 0.043],
        [0.05, 0.077],
        [0.052, 0.103],
      ],
      24,
      0.96,
      0.98,
    ),
  );
  const neckMesh = new THREE.Mesh(neckGeo, skinMat);
  neckMesh.castShadow = true;
  neckMesh.receiveShadow = true;
  neck.add(neckMesh);

  // Head joint
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 0.08, 0.007);
  neck.add(head);

  let headGeo = makeSculptedHeadGeometry(1.0, 0.0);
  trackGeo(headGeo);
  const headMesh = new THREE.Mesh(headGeo, faceMat);
  headMesh.position.y = 0.105;
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  head.add(headMesh);

  // 3D sculpted nose bridge & tip
  const noseGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.003, -0.022],
        [0.012, -0.016],
        [0.01, -0.004],
        [0.007, 0.015],
        [0.005, 0.026],
      ],
      12,
      1.05,
      1.25,
    ),
  );
  const nose = new THREE.Mesh(noseGeo, skinMat);
  nose.position.set(0, 0.102, 0.097);
  nose.rotation.x = -0.22;
  nose.castShadow = true;
  nose.receiveShadow = true;
  head.add(nose);

  // Sculpted anatomical ears
  const earGeo = trackGeo(makeEarGeometry());
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.position.set(-0.087, 0.102, -0.008);
  earL.rotation.set(0, -Math.PI / 2 - 0.14, 0.08);
  earL.castShadow = true;
  earL.receiveShadow = true;
  const earR = new THREE.Mesh(earGeo, skinMat);
  earR.position.set(0.087, 0.102, -0.008);
  earR.rotation.set(0, Math.PI / 2 + 0.14, -0.08);
  earR.castShadow = true;
  earR.receiveShadow = true;
  head.add(earL, earR);

  // Mouth talk animation & expression overlay
  const mouthAnim = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.03, 0.011)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: '#2d1412',
        transparent: true,
        opacity: 0,
      }),
    ),
  );
  mouthAnim.name = 'mouthAnim';
  mouthAnim.position.set(0, 0.056, 0.091);
  head.add(mouthAnim);

  // Subtle curved smile/frown line overlay right over lips
  const mouthCurveGeo = trackGeo(new THREE.TorusGeometry(0.015, 0.0014, 6, 16, Math.PI * 0.72));
  const mouthCurveMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#4a1e1a',
      transparent: true,
      opacity: 0.42,
    }),
  );
  const mouthCurve = new THREE.Mesh(mouthCurveGeo, mouthCurveMat);
  mouthCurve.name = 'mouthCurve';
  mouthCurve.position.set(0, 0.057, 0.0915);
  mouthCurve.rotation.z = Math.PI * 1.14;
  head.add(mouthCurve);

  // Lightweight 3D eyelids, pupils (gaze tracking), and eyebrows (mood)
  // Positioned flush inside eye sockets and safely behind glasses (glasses z = 0.096)
  const browMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(initial.sac_rengi).multiplyScalar(0.85),
      roughness: 0.85,
      metalness: 0.0,
    }),
  );
  const browGeo = trackGeo(new THREE.BoxGeometry(0.025, 0.0042, 0.004));
  const leftBrow = new THREE.Mesh(browGeo, browMat);
  leftBrow.name = 'leftBrow';
  leftBrow.position.set(-0.033, 0.145, 0.086);
  leftBrow.rotation.y = -0.26;
  const rightBrow = new THREE.Mesh(browGeo, browMat);
  rightBrow.name = 'rightBrow';
  rightBrow.position.set(0.033, 0.145, 0.086);
  rightBrow.rotation.y = 0.26;
  head.add(leftBrow, rightBrow);

  const eyelidGeo = trackGeo(new THREE.BoxGeometry(0.026, 0.012, 0.0035));
  const leftEyelid = new THREE.Mesh(eyelidGeo, skinMat);
  leftEyelid.name = 'leftEyelid';
  leftEyelid.position.set(-0.0355, 0.132, 0.0858);
  leftEyelid.rotation.y = -0.28;
  leftEyelid.scale.y = 0.02;
  leftEyelid.visible = false;
  const rightEyelid = new THREE.Mesh(eyelidGeo, skinMat);
  rightEyelid.name = 'rightEyelid';
  rightEyelid.position.set(0.0355, 0.132, 0.0858);
  rightEyelid.rotation.y = 0.28;
  rightEyelid.scale.y = 0.02;
  rightEyelid.visible = false;
  head.add(leftEyelid, rightEyelid);

  // Glossy eye pupil/iris accents for damped gaze tracking within eye sockets
  const irisMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(initial.goz_rengi),
    }),
  );
  const pupilMat = trackMat(new THREE.MeshBasicMaterial({ color: '#0c0b0b' }));
  const catchlightMat = trackMat(new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  const irisGeo = trackGeo(new THREE.CircleGeometry(0.0052, 12));
  const pupilGeo = trackGeo(new THREE.CircleGeometry(0.0026, 10));
  const catchGeo = trackGeo(new THREE.CircleGeometry(0.0011, 8));

  const buildPupilCluster = (side: -1 | 1) => {
    const grp = new THREE.Group();
    grp.name = side < 0 ? 'leftPupil' : 'rightPupil';
    grp.position.set(side * 0.0355, 0.125, 0.0846);
    grp.rotation.y = side * 0.28;
    const iris = new THREE.Mesh(irisGeo, irisMat);
    const pup = new THREE.Mesh(pupilGeo, pupilMat);
    pup.position.z = 0.0002;
    const glint = new THREE.Mesh(catchGeo, catchlightMat);
    glint.position.set(-0.0014, 0.0014, 0.0004);
    grp.add(iris, pup, glint);
    head.add(grp);
    return grp;
  };
  const leftPupil = buildPupilCluster(-1);
  const rightPupil = buildPupilCluster(1);

  const facialAnimator = createFacialAnimator(
    initial.sac_rengi.charCodeAt(1) + initial.ten_rengi.charCodeAt(1) * 3,
  );
  let lastFaceMood: FacialExpressionState = 'neutral';
  let lastFaceTime = 0;

  const applyFacialTargets = (ft: ReturnType<typeof facialAnimator.update>) => {
    const lidClose = Math.max(ft.blinkAmount, ft.squintAmount * 0.55);
    const showLid = lidClose > 0.03;
    leftEyelid.visible = showLid;
    rightEyelid.visible = showLid;
    if (showLid) {
      leftEyelid.scale.y = 0.1 + lidClose * 1.15;
      rightEyelid.scale.y = 0.1 + lidClose * 1.15;
      const lidDropY = 0.132 - lidClose * 0.0068;
      leftEyelid.position.y = lidDropY;
      rightEyelid.position.y = lidDropY;
    }

    // Pupils track clamped to eye socket bounds
    const gx = ft.gazeX * 0.0042;
    const gy = ft.gazeY * 0.0022;
    const hidePupil = ft.blinkAmount > 0.65;
    leftPupil.visible = !hidePupil;
    rightPupil.visible = !hidePupil;
    leftPupil.position.set(-0.0355 + gx, 0.125 + gy, 0.0846);
    rightPupil.position.set(0.0355 + gx, 0.125 + gy, 0.0846);

    // Eyebrows express mood smoothly
    leftBrow.position.y = 0.145 + ft.browRaiseL * 0.0068;
    rightBrow.position.y = 0.145 + ft.browRaiseR * 0.0068;
    leftBrow.rotation.z = ft.browTiltL;
    rightBrow.rotation.z = ft.browTiltR;

    // Mouth lip-sync & smile/frown curve
    const mMat = mouthAnim.material as THREE.MeshBasicMaterial;
    if (ft.mouthOpen > 0.02) {
      mMat.opacity = Math.min(0.82, 0.18 + ft.mouthOpen * 0.64);
      mouthAnim.scale.set(ft.mouthWidth, 0.3 + ft.mouthOpen * 1.15, 1);
    } else {
      mMat.opacity = 0;
      mouthAnim.scale.set(ft.mouthWidth, 0.35, 1);
    }
    const curveAbs = Math.abs(ft.mouthSmile);
    mouthCurveMat.opacity = 0.18 + curveAbs * 0.42;
    if (ft.mouthSmile >= 0) {
      mouthCurve.rotation.z = Math.PI * 1.14;
      mouthCurve.position.y = 0.0595 - ft.mouthSmile * 0.0018;
      mouthCurve.scale.set(0.85 + ft.mouthSmile * 0.35, 0.35 + ft.mouthSmile * 0.72, 1);
    } else {
      mouthCurve.rotation.z = Math.PI * 0.14;
      mouthCurve.position.y = 0.051 + ft.mouthSmile * 0.0012;
      mouthCurve.scale.set(0.95, 0.42 + curveAbs * 0.55, 1);
    }
  };

  // Hair styles
  const hairGroup = new THREE.Group();
  head.add(hairGroup);

  const hairCrownGeo = trackGeo(
    new THREE.SphereGeometry(0.105, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.44),
  );
  const hairCrown = new THREE.Mesh(hairCrownGeo, hairMat);
  hairCrown.scale.set(0.89, 1.06, 0.99);
  hairCrown.position.set(0, 0.118, -0.01);
  hairCrown.rotation.x = -0.26;
  hairCrown.castShadow = true;
  hairCrown.receiveShadow = true;
  hairGroup.add(hairCrown);

  const backHairGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.064, 0.02],
        [0.082, 0.06],
        [0.085, 0.11],
        [0.068, 0.16],
      ],
      22,
      0.94,
      0.72,
    ),
  );
  const backHair = new THREE.Mesh(backHairGeo, hairMat);
  backHair.position.set(0, 0.045, -0.04);
  backHair.castShadow = true;
  backHair.receiveShadow = true;
  hairGroup.add(backHair);

  const sbGeo = trackGeo(new THREE.CapsuleGeometry(0.01, 0.036, 4, 8));
  const templeL = new THREE.Mesh(sbGeo, hairMat);
  templeL.position.set(-0.08, 0.132, 0.012);
  templeL.castShadow = true;
  const templeR = new THREE.Mesh(sbGeo, hairMat);
  templeR.position.set(0.08, 0.132, 0.012);
  templeR.castShadow = true;
  hairGroup.add(templeL, templeR);

  // Style 0 (Deniz): Natural low-profile side-parted dark brown hair
  const hairStyle0 = new THREE.Group();
  const s0Main = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.084, 24, 16)), hairMat);
  s0Main.scale.set(1.06, 0.46, 1.18);
  s0Main.position.set(0.006, 0.186, 0.004);
  s0Main.rotation.set(-0.14, 0.1, -0.08);
  s0Main.castShadow = true;
  const s0Wave = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.022, 0.082, 6, 12)), hairMat);
  s0Wave.rotation.set(0.1, 0.14, Math.PI / 2 - 0.12);
  s0Wave.scale.set(0.95, 1.0, 0.72);
  s0Wave.position.set(0.008, 0.188, 0.052);
  s0Wave.castShadow = true;
  hairStyle0.add(s0Main, s0Wave);
  hairGroup.add(hairStyle0);

  // Style 1 (Can): Light brown casual textured swept-side hair
  const hairStyle1 = new THREE.Group();
  const s1Main = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.086, 22, 16)), hairMat);
  s1Main.scale.set(1.04, 0.45, 1.14);
  s1Main.position.set(-0.006, 0.186, 0.004);
  s1Main.rotation.set(-0.1, -0.12, 0.1);
  s1Main.castShadow = true;
  const s1Crest = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.02, 0.072, 6, 10)), hairMat);
  s1Crest.rotation.z = Math.PI / 2 + 0.14;
  s1Crest.position.set(-0.008, 0.188, 0.048);
  s1Crest.castShadow = true;
  hairStyle1.add(s1Main, s1Crest);
  hairGroup.add(hairStyle1);

  // Style 2 (Kerem): Short curly dark hair + tapered athletic fade crown
  const hairStyle2 = new THREE.Group();
  const fadeTopGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.07, 0.0],
        [0.076, 0.02],
        [0.07, 0.042],
        [0.045, 0.058],
        [0.004, 0.062],
      ],
      24,
      0.98,
      1.04,
    ),
  );
  const fadeTop = new THREE.Mesh(fadeTopGeo, hairMat);
  fadeTop.position.set(0, 0.172, -0.002);
  fadeTop.rotation.x = -0.08;
  fadeTop.castShadow = true;
  fadeTop.receiveShadow = true;
  hairStyle2.add(fadeTop);

  // Tight organic curl clusters around top crown for Kerem
  const curlGeo = trackGeo(new THREE.IcosahedronGeometry(0.021, 1));
  const curlCoords: Array<[number, number, number, number]> = [
    [0.0, 0.222, 0.042, 1.0],
    [-0.032, 0.218, 0.035, 0.96],
    [0.032, 0.218, 0.035, 0.96],
    [-0.056, 0.206, 0.016, 0.9],
    [0.056, 0.206, 0.016, 0.9],
    [0.0, 0.23, 0.008, 1.08],
    [-0.034, 0.224, 0.002, 1.0],
    [0.034, 0.224, 0.002, 1.0],
    [0.0, 0.224, -0.028, 1.02],
    [-0.038, 0.215, -0.026, 0.95],
    [0.038, 0.215, -0.026, 0.95],
    [-0.055, 0.2, -0.016, 0.88],
    [0.055, 0.2, -0.016, 0.88],
    [-0.024, 0.208, 0.056, 0.84],
    [0.024, 0.208, 0.056, 0.84],
    [0.0, 0.211, 0.06, 0.88],
  ];
  for (const [cx, cy, cz, sc] of curlCoords) {
    const curl = new THREE.Mesh(curlGeo, hairMat);
    curl.position.set(cx, cy, cz);
    curl.scale.setScalar(sc);
    curl.castShadow = true;
    curl.receiveShadow = true;
    hairStyle2.add(curl);
  }
  hairGroup.add(hairStyle2);

  // Style 3: Slicked-back sculpted layered hair
  const hairStyle3 = new THREE.Group();
  const s3Main = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.082, 22, 16)), hairMat);
  s3Main.scale.set(0.98, 0.44, 1.24);
  s3Main.position.set(0, 0.2, -0.012);
  s3Main.rotation.x = 0.22;
  s3Main.castShadow = true;
  hairStyle3.add(s3Main);
  hairGroup.add(hairStyle3);

  // Matte black sport glasses centered squarely over painted eyes
  const glassesGroup = new THREE.Group();
  glassesGroup.position.set(0, 0.118, 0.096);
  const frameGeo = trackGeo(new THREE.TorusGeometry(0.021, 0.0036, 8, 24));
  const frameL = new THREE.Mesh(frameGeo, glassFrameMat);
  frameL.position.x = -0.036;
  frameL.scale.set(1.3, 0.84, 1);
  frameL.castShadow = true;
  const frameR = frameL.clone();
  frameR.position.x = 0.036;
  const bridge = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0024, 0.0024, 0.018, 8)),
    glassFrameMat,
  );
  bridge.rotation.z = Math.PI / 2;
  bridge.position.y = 0.004;
  const armGeo = trackGeo(new THREE.CylinderGeometry(0.002, 0.002, 0.095, 6));
  armGeo.rotateX(Math.PI / 2);
  const armL = new THREE.Mesh(armGeo, glassFrameMat);
  armL.position.set(-0.062, 0.004, -0.048);
  const armR = armL.clone();
  armR.position.x = 0.062;
  glassesGroup.add(frameL, frameR, bridge, armL, armR);
  head.add(glassesGroup);

  const headband = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.095, 0.011, 10, 28)),
    accessoryMat,
  );
  headband.rotation.x = Math.PI / 2 - 0.14;
  headband.scale.set(0.92, 1.02, 1.0);
  headband.position.set(0, 0.172, -0.004);
  headband.castShadow = true;
  head.add(headband);

  // =========================================================================
  // ARMS: shoulder -> upperArm -> elbow -> forearm -> wrist -> hand (-> racketSocket on R)
  // =========================================================================
  const shoulderCapGeo = trackGeo(new THREE.SphereGeometry(0.0485, 18, 14));
  const elbowCapGeo = trackGeo(new THREE.SphereGeometry(0.0355, 16, 12));
  const sleeveGeo = trackGeo(
    makeEllipticLathe(
      [
        // Kapalı iç kol ağzı katmanı -> üst kol derisiyle sıfır boşluk/delik sağlar
        [0.043, -0.108],
        [0.0435, -0.142],
        [0.052, -0.143],
        [0.0565, -0.088],
        [0.0595, -0.028],
        [0.055, 0.018],
        [0.044, 0.046],
        [0.015, 0.060],
      ],
      24,
      0.99,
      1.02,
    ),
  );
  const upperArmGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.018, -0.282],
        [0.035, -0.272],
        [0.039, -0.235],
        [0.0485, -0.165],
        [0.0525, -0.095],
        [0.0545, -0.015],
        [0.041, 0.032],
        [0.016, 0.045],
      ],
      22,
      0.96,
      1.02,
    ),
  );
  const forearmGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.012, -0.256],
        [0.0235, -0.246],
        [0.027, -0.208],
        [0.034, -0.13],
        [0.0405, -0.052],
        [0.037, 0.006],
        [0.029, 0.026],
        [0.014, 0.032],
      ],
      22,
      0.98,
      1.04,
    ),
  );
  const wristbandGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.028, -0.024],
        [0.031, 0.0],
        [0.029, 0.026],
      ],
      18,
      1.0,
      1.04,
    ),
  );

  const buildArm = (side: -1 | 1) => {
    const isLeft = side === -1;
    const tag = isLeft ? 'L' : 'R';

    // Göğüs/omuz yuvası kapağı (omuz çizgisini bozmadan koltuk altı/omuz boşluğunu kapatır)
    const shoulderCap = new THREE.Mesh(shoulderCapGeo, shirtMat);
    shoulderCap.name = `shoulderCap${tag}`;
    shoulderCap.position.set(side * 0.174, 0.342, 0.005);
    shoulderCap.scale.set(0.92, 0.90, 0.86);
    shoulderCap.castShadow = true;
    shoulderCap.receiveShadow = true;
    chest.add(shoulderCap);

    const shoulder = new THREE.Group();
    shoulder.name = `shoulder${tag}`;
    shoulder.position.set(side * 0.183, 0.348, 0.005);
    chest.add(shoulder);

    const upperArm = new THREE.Group();
    upperArm.name = `upperArm${tag}`;
    shoulder.add(upperArm);

    const sleeve = new THREE.Mesh(sleeveGeo, shirtMat);
    sleeve.castShadow = true;
    sleeve.receiveShadow = true;
    upperArm.add(sleeve);

    const upper = new THREE.Mesh(upperArmGeo, skinMat);
    upper.castShadow = true;
    upper.receiveShadow = true;
    upperArm.add(upper);

    const elbow = new THREE.Group();
    elbow.name = `elbow${tag}`;
    elbow.position.set(0, -0.268, 0);
    upperArm.add(elbow);

    // Pürüzsüz dirsek eklem küresi
    const elbowCap = new THREE.Mesh(elbowCapGeo, skinMat);
    elbowCap.scale.set(0.96, 1.02, 1.02);
    elbowCap.castShadow = true;
    elbowCap.receiveShadow = true;
    elbow.add(elbowCap);

    const forearm = new THREE.Group();
    forearm.name = `forearm${tag}`;
    elbow.add(forearm);

    const lower = new THREE.Mesh(forearmGeo, skinMat);
    lower.castShadow = true;
    lower.receiveShadow = true;
    forearm.add(lower);

    const wristband = new THREE.Mesh(wristbandGeo, accessoryMat);
    wristband.position.y = -0.215;
    wristband.castShadow = true;
    wristband.receiveShadow = true;
    forearm.add(wristband);

    const handRig = buildHandGroup(skinMat, trackGeo, !isLeft, isLeft);
    handRig.wrist.position.set(0, -0.246, 0.003);
    handRig.hand.rotation.set(Math.PI, isLeft ? Math.PI * 0.45 : -Math.PI * 0.5, 0);
    forearm.add(handRig.wrist);

    return {
      shoulder,
      shoulderCap,
      upperArm,
      elbow,
      forearm,
      wrist: handRig.wrist,
      hand: handRig.hand,
      applyHandJoints: handRig.applyJoints,
      wristband,
    };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // ── RACKET SOCKET locked DIRECTLY inside handR (fingers wrap handle!) ──
  const racketSocket = new THREE.Group();
  racketSocket.name = 'racketSocket';
  // Handle center sits precisely inside rightHand's curled fingers & thumb
  racketSocket.position.set(0.0, 0.052, 0.025);
  // Keep upright shakehand grip extending cleanly out from the thumb/index webbing
  racketSocket.rotation.set(0.24, 0.0, Math.PI * 0.5);
  rightArm.hand.add(racketSocket);

  let racketGeos: THREE.BufferGeometry[] = [];
  let racketMats: THREE.Material[] = [];
  const buildTrackedRacket = (style: number) => {
    const gList: THREE.BufferGeometry[] = [];
    const mList: THREE.Material[] = [];
    const grp = buildRacketAssembly(
      tex,
      style,
      (g) => {
        gList.push(g);
        return g;
      },
      (m) => {
        mList.push(m);
        return m;
      },
    );
    racketGeos = gList;
    racketMats = mList;
    return grp;
  };
  const disposeCurrentRacket = () => {
    racketGeos.forEach((g) => g.dispose());
    racketMats.forEach((m) => m.dispose());
    racketGeos = [];
    racketMats = [];
  };

  let racketGroup = buildTrackedRacket(initial.raket_stili);
  // Spin blade around handle axis so red rubber sheet faces naturally toward the player!
  racketGroup.rotation.y = Math.PI * 0.36;
  racketSocket.add(racketGroup);

  // ── Set-break / long idle props attached to left hand (hidden during play) ──
  const towelProp = new THREE.Group();
  towelProp.name = 'idleTowelProp';
  const towelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f2efe9',
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  const towelMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.085, 0.14, 0.022)), towelMat);
  const towelStripe = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.087, 0.016, 0.024)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#1d4f91', roughness: 0.9 })),
  );
  towelStripe.position.y = -0.04;
  towelProp.add(towelMesh, towelStripe);
  towelProp.position.set(0, 0.055, 0.032);
  towelProp.visible = false;
  leftArm.hand.add(towelProp);

  const teaProp = new THREE.Group();
  teaProp.name = 'idleTeaProp';
  const teaGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#e8f1f6',
      transparent: true,
      opacity: 0.52,
      roughness: 0.08,
      metalness: 0.0,
    }),
  );
  const teaLiquidMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#8e2812',
      roughness: 0.15,
      metalness: 0.05,
    }),
  );
  const teaGlass = new THREE.Mesh(
    trackGeo(
      makeEllipticLathe(
        [
          [0.022, 0],
          [0.027, 0.026],
          [0.019, 0.052],
          [0.026, 0.088],
        ],
        16,
        1.0,
        1.0,
      ),
    ),
    teaGlassMat,
  );
  const teaLiquid = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.02, 0.022, 0.054, 12)),
    teaLiquidMat,
  );
  teaLiquid.position.y = 0.034;
  const saucer = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.042, 0.026, 0.008, 16)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#f4f4f2', roughness: 0.25 })),
  );
  saucer.position.y = -0.002;
  teaProp.add(saucer, teaGlass, teaLiquid);
  teaProp.position.set(0, 0.04, 0.045);
  teaProp.rotation.x = Math.PI * 0.42;
  teaProp.visible = false;
  leftArm.hand.add(teaProp);
  let activeIdleProp: 'none' | 'towel' | 'tea' = 'none';

  // =========================================================================
  // LEGS: hip -> thigh -> knee -> shin -> foot (analytical flat ground lock!)
  // =========================================================================
  const kneeCapGeo = trackGeo(new THREE.SphereGeometry(0.0505, 16, 12));
  const shortsLegGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.055, -0.245],
        [0.074, -0.25],
        [0.082, -0.16],
        [0.085, -0.05],
        [0.078, 0.015],
        [0.056, 0.05],
      ],
      24,
      1.0,
      1.06,
    ),
  );
  const thighGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.022, -0.44],
        [0.049, -0.425],
        [0.056, -0.35],
        [0.066, -0.23],
        [0.068, -0.11],
        [0.062, 0.0],
      ],
      22,
      0.98,
      1.06,
    ),
  );
  const calfGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.016, -0.398],
        [0.029, -0.382],
        [0.035, -0.295],
        [0.0445, -0.252],
        [0.056, -0.165],
        [0.052, -0.055],
        [0.048, 0.018],
        [0.024, 0.034],
      ],
      22,
      0.96,
      1.08,
      (x, y, z) => {
        if (z < 0 && y < -0.06 && y > -0.26) {
          z -= Math.sin(((-y - 0.06) / 0.2) * Math.PI) * 0.014;
        }
        return [x, y, z];
      },
    ),
  );
  const sockGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.018, -0.432],
        [0.037, -0.422],
        [0.0405, -0.345],
        [0.044, -0.275],
        [0.0375, -0.273],
      ],
      20,
      0.96,
      1.08,
    ),
  );
  const shoeUpperGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.008, -0.08],
        [0.042, -0.068],
        [0.048, -0.01],
        [0.046, 0.06],
        [0.038, 0.11],
        [0.008, 0.126],
      ],
      20,
      1.05,
      0.66,
    ),
  );
  shoeUpperGeo.rotateX(Math.PI / 2);

  const buildLeg = (side: -1 | 1) => {
    const tag = side === -1 ? 'L' : 'R';

    const hip = new THREE.Group();
    hip.name = `hip${tag}`;
    hip.position.set(side * 0.098, -HIP_OFFSET_Y, 0);
    hips.add(hip);

    const thigh = new THREE.Group();
    thigh.name = `thigh${tag}`;
    hip.add(thigh);

    const shortLeg = new THREE.Mesh(shortsLegGeo, shortsMat);
    shortLeg.castShadow = true;
    shortLeg.receiveShadow = true;
    thigh.add(shortLeg);

    const thighMesh = new THREE.Mesh(thighGeo, skinMat);
    thighMesh.castShadow = true;
    thighMesh.receiveShadow = true;
    thigh.add(thighMesh);

    const knee = new THREE.Group();
    knee.name = `knee${tag}`;
    knee.position.set(0, -THIGH_LEN, 0);
    thigh.add(knee);

    // Otururken dizlerdeki keskin silindir geçişini yumuşatan eklem kapağı
    const kneeCap = new THREE.Mesh(kneeCapGeo, skinMat);
    kneeCap.scale.set(0.95, 1.0, 1.04);
    kneeCap.castShadow = true;
    kneeCap.receiveShadow = true;
    knee.add(kneeCap);

    const shin = new THREE.Group();
    shin.name = `shin${tag}`;
    knee.add(shin);

    const calf = new THREE.Mesh(calfGeo, skinMat);
    calf.castShadow = true;
    calf.receiveShadow = true;
    shin.add(calf);

    const sock = new THREE.Mesh(sockGeo, sockMat);
    sock.castShadow = true;
    sock.receiveShadow = true;
    shin.add(sock);

    const foot = new THREE.Group();
    foot.name = `foot${tag}`;
    foot.position.set(0, -SHIN_LEN, 0.038);
    shin.add(foot);

    const upper = new THREE.Mesh(shoeUpperGeo, shoeUpperMat);
    upper.position.set(0, 0.006, 0);
    upper.castShadow = true;
    upper.receiveShadow = true;
    foot.add(upper);

    const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.101, 0.014, 0.09)), shoeAccentMat);
    stripe.position.set(0, 0.008, 0.005);
    stripe.castShadow = true;
    stripe.receiveShadow = true;
    foot.add(stripe);

    const sole = new THREE.Mesh(shoeUpperGeo, shoeSoleMat);
    sole.scale.set(1.06, 0.55, 1.04);
    sole.position.set(0, -0.018, 0);
    sole.castShadow = true;
    sole.receiveShadow = true;
    foot.add(sole);

    return { hip, thigh, knee, shin, foot };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  let currentRacketStyle = initial.raket_stili;
  let currentFaceShape = initial.yuz_sekli;

  const applyAppearance = (data: CharacterData) => {
    skinMat.color.set(data.ten_rengi);
    hairMat.color.set(data.sac_rengi);
    shirtMat.color.set(data.kiyafet_rengi);

    shortsMat.color.set(data.sort_rengi ?? '#191d23');
    sockMat.color.set(data.corap_rengi ?? '#eceef2');
    shoeUpperMat.color.set(data.ayakkabi_rengi ?? '#f0f2f5');
    shoeAccentMat.color.set(data.ayakkabi_aksan_rengi ?? data.kiyafet_rengi);

    // Redraw 1024x1024 high-detail human face CanvasTexture live
    drawFaceCanvas(faceCanvas, {
      skinHex: data.ten_rengi,
      hairHex: data.sac_rengi,
      eyeHex: data.goz_rengi,
      beardStyle: data.sakal_stili,
      beardDensity: data.sakal_yogunlugu,
      eyeScale: 0.85 + (data.goz_buyuklugu / 100) * 0.3,
    });
    faceTexture.needsUpdate = true;
    browMat.color.set(data.sac_rengi).multiplyScalar(0.85);
    irisMat.color.set(data.goz_rengi);
    const eScale = 0.85 + (data.goz_buyuklugu / 100) * 0.3;
    leftPupil.scale.setScalar(eScale);
    rightPupil.scale.setScalar(eScale);

    if (data.yuz_sekli !== currentFaceShape) {
      currentFaceShape = data.yuz_sekli;
      const wScale = currentFaceShape === 1 ? 0.94 : currentFaceShape === 2 ? 1.06 : 1.0;
      const jawSharp = currentFaceShape === 1 ? 0.85 : currentFaceShape === 2 ? -0.35 : 0.15;
      const prevHeadGeo = headGeo;
      headGeo = makeSculptedHeadGeometry(wScale, jawSharp);
      trackGeo(headGeo);
      headMesh.geometry = headGeo;
      prevHeadGeo.dispose();
      const idx = geometries.indexOf(prevHeadGeo);
      if (idx !== -1) geometries.splice(idx, 1);
    }

    hairStyle0.visible = data.sac_stili === 0;
    hairStyle1.visible = data.sac_stili === 1;
    hairStyle2.visible = data.sac_stili === 2;
    hairStyle3.visible = data.sac_stili === 3;
    const lenScale = 0.86 + (data.sac_uzunlugu / 100) * 0.28;
    hairStyle0.scale.set(1, lenScale, lenScale);
    hairStyle1.scale.set(1, lenScale, lenScale);
    hairStyle2.scale.set(1, 0.9 + (data.sac_uzunlugu / 100) * 0.2, 1);
    hairStyle3.scale.set(1, lenScale, 1);

    collarGroup.visible = data.kiyafet_stili === 0 || data.kiyafet_stili === 2;
    waistBand.visible = data.kiyafet_stili === 2 && !data.gogus_yaka_paneli;

    const resolvedAccentHex =
      data.yaka_aksan_rengi ??
      (data.kiyafet_stili === 2
        ? '#b2292d'
        : data.kiyafet_rengi === '#e7eaf0'
          ? '#22385f'
          : '#e6eaef');
    shirtAccentMat.color.set(resolvedAccentHex);

    drawShirtPatternCanvas(shirtPatternCanvas, {
      baseHex: data.kiyafet_rengi,
      accentHex: resolvedAccentHex,
      hasChestPanel: Boolean(data.gogus_yaka_paneli),
    });
    shirtPatternTexture.needsUpdate = true;

    glassesGroup.visible = data.aksesuar_stili === 1;
    const gScale = 0.88 + (data.gozluk_stili / 100) * 0.22;
    glassesGroup.scale.set(gScale, gScale, 1);
    headband.visible = data.aksesuar_stili === 2;
    leftArm.wristband.visible = data.aksesuar_stili === 3;
    rightArm.wristband.visible = data.aksesuar_stili === 3;

    if (data.raket_stili !== currentRacketStyle) {
      const prevVisible = racketGroup.visible;
      currentRacketStyle = data.raket_stili;
      racketSocket.remove(racketGroup);
      disposeCurrentRacket();
      racketGroup = buildTrackedRacket(currentRacketStyle);
      racketGroup.rotation.y = Math.PI * 0.36;
      racketGroup.visible = prevVisible;
      racketSocket.add(racketGroup);
    }
  };

  applyAppearance(initial);

  // =========================================================================
  // ANALYTICAL 2-BONE GROUNDING & REALISTIC TABLE TENNIS POSES
  // (NEVER touches root.rotation.x!)
  // =========================================================================
  let lookYaw = 0;
  let lookPitch = 0;

  const groundHipsAndFeet = (
    hipLX: number,
    kneeLX: number,
    hipLZ: number,
    hipRX: number,
    kneeRX: number,
    hipRZ: number,
    hipOffsetBounce = 0,
  ) => {
    leftLeg.foot.rotation.set(-(hipLX + kneeLX), 0, -hipLZ);
    rightLeg.foot.rotation.set(-(hipRX + kneeRX), 0, -hipRZ);

    const dropL =
      Math.cos(hipLZ) * (Math.cos(hipLX) * THIGH_LEN + Math.cos(hipLX + kneeLX) * SHIN_LEN);
    const dropR =
      Math.cos(hipRZ) * (Math.cos(hipRX) * THIGH_LEN + Math.cos(hipRX + kneeRX) * SHIN_LEN);

    const maxDrop = Math.max(dropL, dropR);
    hips.position.y = Math.max(0.38, maxDrop + HIP_OFFSET_Y + SOLE_BOTTOM + hipOffsetBounce);
  };

  const seatedIdleBuf: SeatedPoseSpec = createEmptySeatedPoseSpec();
  const seatedTargetBuf: SeatedPoseSpec = createEmptySeatedPoseSpec();
  const seatedCurrBuf: SeatedPoseSpec = createEmptySeatedPoseSpec();
  const defaultSeatedGesture: SeatedGestureInput = {
    speaking: false,
    mood: 'neutral',
    lineProgress: 0,
    listenerAttention: 0,
    dt: 0,
  };
  let hasSeatedCurr = false;

  const dampArmSpec = (
    cur: SeatedPoseSpec['leftArm'],
    tgt: SeatedPoseSpec['leftArm'],
    armLambda: number,
    wristLambda: number,
    dt: number,
  ) => {
    cur.shoulder.x = dampValue(cur.shoulder.x, tgt.shoulder.x, armLambda, dt);
    cur.shoulder.y = dampValue(cur.shoulder.y, tgt.shoulder.y, armLambda, dt);
    cur.shoulder.z = dampValue(cur.shoulder.z, tgt.shoulder.z, armLambda, dt);
    cur.elbow.x = dampValue(cur.elbow.x, tgt.elbow.x, armLambda, dt);
    cur.elbow.y = dampValue(cur.elbow.y, tgt.elbow.y, armLambda, dt);
    cur.elbow.z = dampValue(cur.elbow.z, tgt.elbow.z, armLambda, dt);
    cur.wrist.x = dampValue(cur.wrist.x, tgt.wrist.x, wristLambda, dt);
    cur.wrist.y = dampValue(cur.wrist.y, tgt.wrist.y, wristLambda, dt);
    cur.wrist.z = dampValue(cur.wrist.z, tgt.wrist.z, wristLambda, dt);
    cur.fingerCurl = dampValue(cur.fingerCurl, tgt.fingerCurl, 10, dt);
    cur.fingerSpread = dampValue(cur.fingerSpread, tgt.fingerSpread, 10, dt);
    cur.thumbCurl = dampValue(cur.thumbCurl, tgt.thumbCurl, 10, dt);
  };

  const copySeatedSpec = (dst: SeatedPoseSpec, src: SeatedPoseSpec) => {
    dst.hipsY = src.hipsY;
    dst.spine.x = src.spine.x;
    dst.spine.y = src.spine.y;
    dst.spine.z = src.spine.z;
    dst.chest.x = src.chest.x;
    dst.chest.y = src.chest.y;
    dst.chest.z = src.chest.z;
    dst.neck.x = src.neck.x;
    dst.neck.y = src.neck.y;
    dst.neck.z = src.neck.z;
    dst.head.x = src.head.x;
    dst.head.y = src.head.y;
    dst.head.z = src.head.z;
    dst.hipL.x = src.hipL.x;
    dst.hipL.y = src.hipL.y;
    dst.hipL.z = src.hipL.z;
    dst.kneeL.x = src.kneeL.x;
    dst.kneeL.y = src.kneeL.y;
    dst.kneeL.z = src.kneeL.z;
    dst.hipR.x = src.hipR.x;
    dst.hipR.y = src.hipR.y;
    dst.hipR.z = src.hipR.z;
    dst.kneeR.x = src.kneeR.x;
    dst.kneeR.y = src.kneeR.y;
    dst.kneeR.z = src.kneeR.z;
    const copyArm = (d: SeatedPoseSpec['leftArm'], s: SeatedPoseSpec['leftArm']) => {
      d.shoulder.x = s.shoulder.x;
      d.shoulder.y = s.shoulder.y;
      d.shoulder.z = s.shoulder.z;
      d.elbow.x = s.elbow.x;
      d.elbow.y = s.elbow.y;
      d.elbow.z = s.elbow.z;
      d.wrist.x = s.wrist.x;
      d.wrist.y = s.wrist.y;
      d.wrist.z = s.wrist.z;
      d.fingerCurl = s.fingerCurl;
      d.fingerSpread = s.fingerSpread;
      d.thumbCurl = s.thumbCurl;
    };
    copyArm(dst.leftArm, src.leftArm);
    copyArm(dst.rightArm, src.rightArm);
  };

  const resetLimbs = () => {
    hasSeatedCurr = false;
    root.position.y = 0;
    root.rotation.x = 0;
    root.rotation.z = 0;

    spine.rotation.set(0, 0, 0);
    chest.rotation.set(0, 0, 0);
    neck.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0);

    leftArm.shoulder.rotation.set(0, 0, -0.14);
    leftArm.elbow.rotation.set(-0.18, 0, 0);
    leftArm.wrist.rotation.set(0, 0, 0);
    rightArm.shoulder.position.set(0.183, 0.348, 0.005);
    rightArm.shoulderCap.position.set(0.174, 0.342, 0.005);
    rightArm.shoulder.rotation.set(0, 0, 0.14);
    rightArm.elbow.rotation.set(-0.22, 0, 0);
    rightArm.wrist.rotation.set(0, 0, 0);

    leftArm.applyHandJoints(0.46, 0.05, 0.36, 0, 0);
    rightArm.applyHandJoints(0.46, 0.05, 0.36, racketGroup.visible ? 1 : 0, 0);

    leftLeg.hip.rotation.set(0, 0, 0.04);
    leftLeg.knee.rotation.set(0, 0, 0);
    leftLeg.foot.rotation.set(0, 0, -0.04);
    rightLeg.hip.rotation.set(0, 0, -0.04);
    rightLeg.knee.rotation.set(0, 0, 0);
    rightLeg.foot.rotation.set(0, 0, 0.04);
  };

  const setPoseIdle = (time: number, readyStance = false) => {
    resetLimbs();
    const breath = Math.sin(time * 2.2);
    const sway = Math.sin(time * 1.15);

    if (readyStance) {
      // Athletic table-tennis ready stance: knees bent, torso forward ~12°, racket held above table
      const hLX = -0.32;
      const kLX = 0.56;
      const hLZ = 0.15;
      const hRX = -0.28;
      const kRX = 0.52;
      const hRZ = -0.15;
      leftLeg.hip.rotation.set(hLX, 0.08, hLZ);
      leftLeg.knee.rotation.set(kLX, 0, 0);
      rightLeg.hip.rotation.set(hRX, -0.08, hRZ);
      rightLeg.knee.rotation.set(kRX, 0, 0);
      groundHipsAndFeet(hLX, kLX, hLZ, hRX, kRX, hRZ, breath * 0.004);

      spine.rotation.set(0.11 + breath * 0.01, sway * 0.03, sway * 0.012);
      chest.rotation.set(0.1 + breath * 0.008, sway * 0.025, 0);
      neck.rotation.set(-0.1, 0, 0);
      head.rotation.set(-0.08 + lookPitch, lookYaw, 0);

      // Right racket arm poised forward-right with red rubber clearly visible toward player
      rightArm.shoulder.rotation.set(-0.46 + breath * 0.018, -0.2, 0.36);
      rightArm.elbow.rotation.set(-1.18, 0.28, -0.08);

      // Left arm balanced forward
      leftArm.shoulder.rotation.set(-0.48 - breath * 0.014, 0.32, -0.28);
      leftArm.elbow.rotation.set(-1.02, -0.28, 0.08);
    } else {
      // Relaxed athletic editor turntable pose, feet flat at y = 0
      leftLeg.hip.rotation.set(0, 0, 0.05);
      leftLeg.knee.rotation.set(0.02, 0, 0);
      rightLeg.hip.rotation.set(0, 0, -0.05);
      rightLeg.knee.rotation.set(0.02, 0, 0);
      groundHipsAndFeet(0, 0.02, 0.05, 0, 0.02, -0.05, breath * 0.003);

      spine.rotation.set(0.02, Math.sin(time * 0.7) * 0.025, 0);
      chest.rotation.set(0.01, Math.sin(time * 0.7) * 0.02, 0);
      head.rotation.set(-0.02, Math.sin(time * 0.5) * 0.05, 0);

      leftArm.shoulder.rotation.set(0.04, 0, -0.16);
      leftArm.elbow.rotation.set(-0.18, 0, 0);
      rightArm.shoulder.rotation.set(-0.12, 0, 0.22);
      rightArm.elbow.rotation.set(-0.42, 0.14, 0);
    }
  };

  const setPoseWalk = (phase: number, speedRatio: number) => {
    resetLimbs();
    const k = Math.min(1, speedRatio);
    const s = Math.sin(phase) * k;

    const hLX = s * 0.42 - 0.14;
    const kLX = Math.max(0.1, -s * 0.48 + 0.22);
    const hRX = -s * 0.42 - 0.14;
    const kRX = Math.max(0.1, s * 0.48 + 0.22);

    leftLeg.hip.rotation.set(hLX, 0, 0.05);
    leftLeg.knee.rotation.set(kLX, 0, 0);
    rightLeg.hip.rotation.set(hRX, 0, -0.05);
    rightLeg.knee.rotation.set(kRX, 0, 0);
    groundHipsAndFeet(hLX, kLX, 0.05, hRX, kRX, -0.05, 0);

    spine.rotation.set(0.1, -s * 0.08, 0);
    chest.rotation.set(0.06, -s * 0.08, 0);
    neck.rotation.set(-0.06, 0, 0);
    head.rotation.set(-0.06 + lookPitch * 0.5, lookYaw * 0.5, 0);

    leftArm.shoulder.rotation.set(-s * 0.34 - 0.15, 0, -0.18);
    leftArm.elbow.rotation.x = -0.46;
    rightArm.shoulder.rotation.set(s * 0.24 - 0.38, 0, 0.26);
    rightArm.elbow.rotation.x = -0.78;
  };

  const setPoseBendPickup = (amount: number, reachY: number) => {
    // True articulated squat/crouch pickup — root.rotation.x REMAINS 0, feet stay FLAT on y = 0!
    resetLimbs();
    const a = THREE.MathUtils.clamp(amount, 0, 1);

    const hLX = THREE.MathUtils.lerp(-0.32, -1.04, a);
    const kLX = THREE.MathUtils.lerp(0.56, 1.56, a);
    const hLZ = THREE.MathUtils.lerp(0.15, 0.18, a);

    const hRX = THREE.MathUtils.lerp(-0.28, -0.82, a);
    const kRX = THREE.MathUtils.lerp(0.52, 1.32, a);
    const hRZ = THREE.MathUtils.lerp(-0.15, -0.18, a);

    leftLeg.hip.rotation.set(hLX, 0.12 * a, hLZ);
    leftLeg.knee.rotation.set(kLX, 0, 0);
    rightLeg.hip.rotation.set(hRX, -0.1 * a, hRZ);
    rightLeg.knee.rotation.set(kRX, 0, 0);
    groundHipsAndFeet(hLX, kLX, hLZ, hRX, kRX, hRZ, 0);

    spine.rotation.set(THREE.MathUtils.lerp(0.11, 0.42, a), 0.08 * a, 0);
    chest.rotation.set(THREE.MathUtils.lerp(0.1, 0.28, a), 0.06 * a, 0);
    neck.rotation.set(THREE.MathUtils.lerp(-0.1, -0.34, a), 0, 0);
    head.rotation.set(THREE.MathUtils.lerp(-0.08, -0.28, a) + lookPitch * 0.4, lookYaw * 0.6, 0);

    // Free left hand reaches smoothly toward floor ball
    leftArm.shoulder.rotation.set(THREE.MathUtils.lerp(-0.48, -1.16 - reachY * 0.12, a), 0.1, -0.14);
    leftArm.elbow.rotation.set(THREE.MathUtils.lerp(-1.02, -0.14, a), 0, 0);

    // Right arm holds racket safely elevated away from the floor
    rightArm.shoulder.rotation.set(THREE.MathUtils.lerp(-0.46, -0.52, a), -0.18, 0.36);
    rightArm.elbow.rotation.set(THREE.MathUtils.lerp(-1.18, -1.04, a), 0.2, 0);
  };

  const setPoseSwing = (swingAmount: number, forehand: boolean) => {
    const k = THREE.MathUtils.clamp(swingAmount, 0, 1);
    const wave = Math.sin(k * Math.PI);
    const dir = forehand ? 1 : -1;

    spine.rotation.set(0.12, dir * (wave * 0.2 - 0.05), 0);
    chest.rotation.set(0.14 - wave * 0.06, dir * (wave * 0.32 - 0.08), 0);
    neck.rotation.set(-0.1, -dir * wave * 0.12, 0);
    head.rotation.set(-0.06 + lookPitch, lookYaw - dir * wave * 0.18, 0);

    rightArm.shoulder.rotation.set(
      -0.66 - wave * 0.46,
      forehand ? -0.34 + wave * 0.92 : 0.32 - wave * 0.88,
      0.34,
    );
    rightArm.elbow.rotation.set(-1.04 + wave * 0.38, forehand ? 0.22 : -0.18, 0);
    leftArm.shoulder.rotation.set(-0.44 + wave * 0.14, 0.24, -0.28);
  };

  const applyFootwork = (ft: FootworkTargets) => {
    if (ft.blend <= 0.002) return;
    hips.rotation.y = THREE.MathUtils.clamp(ft.hipYawY, -0.22, 0.22);
    hips.rotation.z = THREE.MathUtils.clamp(ft.hipRollZ, -0.12, 0.12);
    spine.rotation.x += ft.torsoLeanX;

    leftLeg.hip.rotation.x += ft.hipLX;
    leftLeg.knee.rotation.x += ft.kneeLX;
    leftLeg.hip.rotation.z += ft.hipLZ;

    rightLeg.hip.rotation.x += ft.hipRX;
    rightLeg.knee.rotation.x += ft.kneeRX;
    rightLeg.hip.rotation.z += ft.hipRZ;

    // Keep feet strictly grounded (y >= 0) + split-step upward hop
    groundHipsAndFeet(
      leftLeg.hip.rotation.x,
      leftLeg.knee.rotation.x,
      leftLeg.hip.rotation.z,
      rightLeg.hip.rotation.x,
      rightLeg.knee.rotation.x,
      rightLeg.hip.rotation.z,
      Math.max(0, ft.hipOffsetY),
    );

    if (activeIdleProp === 'none') {
      leftArm.shoulder.rotation.x += ft.counterArmPitch;
      leftArm.shoulder.rotation.z += ft.counterArmRoll;
    }
  };

  const applyArmIK = (ik: ArmIKPose) => {
    if (!ik.active) return;
    spine.rotation.x = ik.spineX;
    spine.rotation.y = ik.spineY;
    chest.rotation.x = ik.chestX;
    chest.rotation.y = ik.chestY;
    rightArm.shoulder.position.z = 0.005 + ik.shoulderProtractZ;
    rightArm.shoulderCap.position.z = 0.005 + ik.shoulderProtractZ * 0.7;
    rightArm.shoulder.rotation.set(ik.shoulderX, ik.shoulderY, ik.shoulderZ);
    rightArm.elbow.rotation.set(ik.elbowX, ik.elbowY, 0);
    rightArm.wrist.rotation.set(ik.wristX, ik.wristY, ik.wristZ);
    if (activeIdleProp === 'none') {
      leftArm.shoulder.rotation.x = THREE.MathUtils.clamp(
        leftArm.shoulder.rotation.x + ik.leftArmPitch * 0.4,
        -0.95,
        0.2,
      );
      leftArm.shoulder.rotation.z = THREE.MathUtils.clamp(ik.leftArmRoll, -0.7, -0.08);
    }
  };

  const getBladeWorldTransform = (out: BladeWorldTransform) =>
    extractBladeWorldTransform(racketGroup, out);

  const setLookTarget = (worldX: number, worldY: number, worldZ: number, blend: number) => {
    const headWorldX = root.position.x;
    const headWorldY = root.position.y + 1.38;
    const headWorldZ = root.position.z;
    const dx = worldX - headWorldX;
    const dy = worldY - headWorldY;
    const dz = worldZ - headWorldZ;

    // Dünya koordinatlarını karakterin kendi bakış yönüne (root.rotation.y) çevir
    const cosY = Math.cos(root.rotation.y);
    const sinY = Math.sin(root.rotation.y);
    const localX = dx * cosY - dz * sinY;
    const localZ = Math.max(0.32, dx * sinY + dz * cosY);

    // Toplam bakış açısı ±45°; oturuşta gövde + baş birlikte bölüşür, baş gövdeye göre ±35°'yi geçmez
    const targetYaw = THREE.MathUtils.clamp(Math.atan2(localX, localZ), -0.78, 0.78);
    const targetPitch = THREE.MathUtils.clamp(-Math.atan2(dy, localZ) * 0.55, -0.22, 0.24);
    const safeBlend = THREE.MathUtils.clamp(blend, 0, 1);
    lookYaw = THREE.MathUtils.lerp(lookYaw, targetYaw, safeBlend);
    lookPitch = THREE.MathUtils.lerp(lookPitch, targetPitch, safeBlend);
  };

  const setTalking = (talking: boolean, time: number) => {
    const dt = lastFaceTime > 0 ? Math.min(0.06, Math.max(0.001, time - lastFaceTime)) : 0.016;
    lastFaceTime = time;
    const ft = facialAnimator.update({
      dt,
      time,
      mood: lastFaceMood,
      speaking: talking,
      gazeTargetX: THREE.MathUtils.clamp(lookYaw / 0.65, -1, 1),
      gazeTargetY: THREE.MathUtils.clamp(-lookPitch / 0.28, -1, 1),
    });
    applyFacialTargets(ft);
    if (talking) {
      head.rotation.x += Math.sin(time * 4.6) * 0.032;
      head.rotation.z += Math.sin(time * 3.1) * 0.018;
    }
  };

  const setExpression = (mood: FacialExpressionState, durationSec = 1.8) => {
    lastFaceMood = mood;
    facialAnimator.triggerReaction(mood, durationSec);
  };

  const updateFace: NonNullable<ArticulatedCharacter['updateFace']> = ({
    dt,
    time,
    speaking,
    mood,
    voiceEnergy,
  }) => {
    lastFaceTime = time;
    if (mood) lastFaceMood = mood;
    const ft = facialAnimator.update({
      dt,
      time,
      mood: lastFaceMood,
      speaking,
      gazeTargetX: THREE.MathUtils.clamp(lookYaw / 0.65, -1, 1),
      gazeTargetY: THREE.MathUtils.clamp(-lookPitch / 0.28, -1, 1),
      voiceEnergy,
    });
    applyFacialTargets(ft);
  };

  const resetFaceSpeech = () => {
    facialAnimator.resetSpeech();
    applyFacialTargets(facialAnimator.state);
  };

  const setIdleProp = (prop: 'none' | 'towel' | 'tea', progress = 0) => {
    activeIdleProp = prop;
    towelProp.visible = prop === 'towel';
    teaProp.visible = prop === 'tea';
    if (prop === 'none') return;
    const p = THREE.MathUtils.clamp(progress, 0, 1);
    const raise = Math.sin(p * Math.PI);
    if (prop === 'towel') {
      leftArm.shoulder.rotation.set(-0.55 - raise * 0.85, 0.25, -0.22);
      leftArm.elbow.rotation.set(-0.7 - raise * 1.1, -0.2, 0.08);
      leftArm.wrist.rotation.set(0.25 * raise, Math.sin(p * Math.PI * 3) * 0.16, 0);
    } else if (prop === 'tea') {
      leftArm.shoulder.rotation.set(-0.48 - raise * 0.68, 0.18, -0.18);
      leftArm.elbow.rotation.set(-0.78 - raise * 0.92, -0.14, 0.05);
      leftArm.wrist.rotation.set(0.32 * raise, 0, 0);
    }
  };

  const setPoseSeated = (
    time: number,
    variant = 0,
    gesture: boolean | SeatedGestureInput = false,
  ) => {
    root.position.y = 0;
    root.rotation.x = 0;
    root.rotation.z = 0;

    let gInput: SeatedGestureInput;
    if (typeof gesture === 'boolean') {
      defaultSeatedGesture.speaking = gesture;
      defaultSeatedGesture.mood = 'neutral';
      defaultSeatedGesture.lineProgress = gesture ? (Math.sin(time * 2.2) * 0.5 + 0.5) * 0.8 + 0.1 : 0;
      defaultSeatedGesture.listenerAttention = 0;
      defaultSeatedGesture.dt = 0.016;
      gInput = defaultSeatedGesture;
    } else {
      gInput = gesture;
    }

    evaluateSeatedIdlePose(variant, time, seatedIdleBuf);
    copySeatedSpec(seatedTargetBuf, seatedIdleBuf);
    applySeatedGestureOverlay(variant, time, gInput, seatedTargetBuf);

    const dt = gInput.dt > 0 ? Math.min(0.05, gInput.dt) : 0;
    if (!hasSeatedCurr || dt <= 0) {
      copySeatedSpec(seatedCurrBuf, seatedTargetBuf);
      hasSeatedCurr = true;
    } else {
      const bodyLambda = 7.5;
      const armLambda = 8.0;
      const wristLambda = 9.5;

      seatedCurrBuf.hipsY = dampValue(seatedCurrBuf.hipsY, seatedTargetBuf.hipsY, bodyLambda, dt);
      seatedCurrBuf.spine.x = dampValue(seatedCurrBuf.spine.x, seatedTargetBuf.spine.x, bodyLambda, dt);
      seatedCurrBuf.spine.y = dampValue(seatedCurrBuf.spine.y, seatedTargetBuf.spine.y, bodyLambda, dt);
      seatedCurrBuf.spine.z = dampValue(seatedCurrBuf.spine.z, seatedTargetBuf.spine.z, bodyLambda, dt);
      seatedCurrBuf.chest.x = dampValue(seatedCurrBuf.chest.x, seatedTargetBuf.chest.x, bodyLambda, dt);
      seatedCurrBuf.chest.y = dampValue(seatedCurrBuf.chest.y, seatedTargetBuf.chest.y, bodyLambda, dt);
      seatedCurrBuf.chest.z = dampValue(seatedCurrBuf.chest.z, seatedTargetBuf.chest.z, bodyLambda, dt);
      seatedCurrBuf.neck.x = dampValue(seatedCurrBuf.neck.x, seatedTargetBuf.neck.x, wristLambda, dt);
      seatedCurrBuf.neck.y = dampValue(seatedCurrBuf.neck.y, seatedTargetBuf.neck.y, wristLambda, dt);
      seatedCurrBuf.neck.z = dampValue(seatedCurrBuf.neck.z, seatedTargetBuf.neck.z, wristLambda, dt);
      seatedCurrBuf.head.x = dampValue(seatedCurrBuf.head.x, seatedTargetBuf.head.x, wristLambda, dt);
      seatedCurrBuf.head.y = dampValue(seatedCurrBuf.head.y, seatedTargetBuf.head.y, wristLambda, dt);
      seatedCurrBuf.head.z = dampValue(seatedCurrBuf.head.z, seatedTargetBuf.head.z, wristLambda, dt);

      seatedCurrBuf.hipL.x = dampValue(seatedCurrBuf.hipL.x, seatedTargetBuf.hipL.x, bodyLambda, dt);
      seatedCurrBuf.hipL.y = dampValue(seatedCurrBuf.hipL.y, seatedTargetBuf.hipL.y, bodyLambda, dt);
      seatedCurrBuf.hipL.z = dampValue(seatedCurrBuf.hipL.z, seatedTargetBuf.hipL.z, bodyLambda, dt);
      seatedCurrBuf.kneeL.x = dampValue(seatedCurrBuf.kneeL.x, seatedTargetBuf.kneeL.x, bodyLambda, dt);
      seatedCurrBuf.hipR.x = dampValue(seatedCurrBuf.hipR.x, seatedTargetBuf.hipR.x, bodyLambda, dt);
      seatedCurrBuf.hipR.y = dampValue(seatedCurrBuf.hipR.y, seatedTargetBuf.hipR.y, bodyLambda, dt);
      seatedCurrBuf.hipR.z = dampValue(seatedCurrBuf.hipR.z, seatedTargetBuf.hipR.z, bodyLambda, dt);
      seatedCurrBuf.kneeR.x = dampValue(seatedCurrBuf.kneeR.x, seatedTargetBuf.kneeR.x, bodyLambda, dt);

      dampArmSpec(seatedCurrBuf.leftArm, seatedTargetBuf.leftArm, armLambda, wristLambda, dt);
      dampArmSpec(seatedCurrBuf.rightArm, seatedTargetBuf.rightArm, armLambda, wristLambda, dt);
    }

    hips.position.set(0, seatedCurrBuf.hipsY, 0);
    leftLeg.hip.rotation.set(seatedCurrBuf.hipL.x, seatedCurrBuf.hipL.y, seatedCurrBuf.hipL.z);
    leftLeg.knee.rotation.set(seatedCurrBuf.kneeL.x, 0, 0);
    leftLeg.foot.rotation.set(-(seatedCurrBuf.hipL.x + seatedCurrBuf.kneeL.x), 0, -seatedCurrBuf.hipL.z);

    rightLeg.hip.rotation.set(seatedCurrBuf.hipR.x, seatedCurrBuf.hipR.y, seatedCurrBuf.hipR.z);
    rightLeg.knee.rotation.set(seatedCurrBuf.kneeR.x, 0, 0);
    rightLeg.foot.rotation.set(-(seatedCurrBuf.hipR.x + seatedCurrBuf.kneeR.x), 0, -seatedCurrBuf.hipR.z);

    // Gövde/omurga bakış yönüne ~10°-14° yumuşak eşlik eder; baş gövdeye göre doğal ±35° sınırında kalır
    const torsoFollow = THREE.MathUtils.clamp(lookYaw * 0.30, -0.24, 0.24);
    const neckHeadYaw = THREE.MathUtils.clamp(lookYaw - torsoFollow, -0.62, 0.62);

    spine.rotation.set(
      seatedCurrBuf.spine.x,
      seatedCurrBuf.spine.y + torsoFollow * 0.55,
      seatedCurrBuf.spine.z,
    );
    chest.rotation.set(
      seatedCurrBuf.chest.x,
      seatedCurrBuf.chest.y + torsoFollow * 0.45,
      seatedCurrBuf.chest.z,
    );
    neck.rotation.set(
      seatedCurrBuf.neck.x,
      seatedCurrBuf.neck.y + neckHeadYaw * 0.30,
      seatedCurrBuf.neck.z,
    );
    head.rotation.set(
      seatedCurrBuf.head.x + lookPitch * 0.60,
      THREE.MathUtils.clamp(seatedCurrBuf.head.y + neckHeadYaw * 0.70, -0.62, 0.62),
      seatedCurrBuf.head.z,
    );

    leftArm.shoulder.rotation.set(
      seatedCurrBuf.leftArm.shoulder.x,
      seatedCurrBuf.leftArm.shoulder.y,
      seatedCurrBuf.leftArm.shoulder.z,
    );
    leftArm.elbow.rotation.set(
      seatedCurrBuf.leftArm.elbow.x,
      seatedCurrBuf.leftArm.elbow.y,
      seatedCurrBuf.leftArm.elbow.z,
    );
    leftArm.wrist.rotation.set(
      seatedCurrBuf.leftArm.wrist.x,
      seatedCurrBuf.leftArm.wrist.y,
      seatedCurrBuf.leftArm.wrist.z,
    );

    rightArm.shoulder.rotation.set(
      seatedCurrBuf.rightArm.shoulder.x,
      seatedCurrBuf.rightArm.shoulder.y,
      seatedCurrBuf.rightArm.shoulder.z,
    );
    rightArm.elbow.rotation.set(
      seatedCurrBuf.rightArm.elbow.x,
      seatedCurrBuf.rightArm.elbow.y,
      seatedCurrBuf.rightArm.elbow.z,
    );
    rightArm.wrist.rotation.set(
      seatedCurrBuf.rightArm.wrist.x,
      seatedCurrBuf.rightArm.wrist.y,
      seatedCurrBuf.rightArm.wrist.z,
    );

    leftArm.applyHandJoints(
      seatedCurrBuf.leftArm.fingerCurl,
      seatedCurrBuf.leftArm.fingerSpread,
      seatedCurrBuf.leftArm.thumbCurl,
      0,
      dt,
    );
    rightArm.applyHandJoints(
      seatedCurrBuf.rightArm.fingerCurl,
      seatedCurrBuf.rightArm.fingerSpread,
      seatedCurrBuf.rightArm.thumbCurl,
      racketGroup.visible ? 1 : 0,
      dt,
    );
  };

  const setPoseStandUp = (progress: number) => {
    const p = THREE.MathUtils.clamp(progress, 0, 1);
    const s = THREE.MathUtils.smoothstep(p, 0, 1);
    // İlk %35 karede mevcut oturan omuz/dirsek/bilek açılarından yumuşakça kalkış pozuna geç (sıfır sıçrama)
    const armStandBlend = THREE.MathUtils.smoothstep(p, 0.0, 0.35);

    root.position.y = 0;
    root.rotation.x = 0;
    root.rotation.z = 0;

    const hX = THREE.MathUtils.lerp(-1.52, -0.08, s);
    const kX = THREE.MathUtils.lerp(1.54, 0.12, s);
    hips.position.set(0, THREE.MathUtils.lerp(0.5, 0.9, s), THREE.MathUtils.lerp(0, 0.06, Math.sin(s * Math.PI)));
    leftLeg.hip.rotation.set(hX, 0.06, 0.05);
    leftLeg.knee.rotation.set(kX, 0, 0);
    leftLeg.foot.rotation.set(-(hX + kX), 0, -0.05);
    rightLeg.hip.rotation.set(hX, -0.06, -0.05);
    rightLeg.knee.rotation.set(kX, 0, 0);
    rightLeg.foot.rotation.set(-(hX + kX), 0, 0.05);

    const lean = Math.sin(s * Math.PI) * 0.34;
    const fromSpineY = hasSeatedCurr ? seatedCurrBuf.spine.y : 0;
    const fromChestY = hasSeatedCurr ? seatedCurrBuf.chest.y : 0;
    const fromHeadY = hasSeatedCurr ? seatedCurrBuf.head.y + lookYaw * 0.55 : 0;

    spine.rotation.set(lean, lerpValue(fromSpineY, 0, armStandBlend), 0);
    chest.rotation.set(lean * 0.5, lerpValue(fromChestY, 0, armStandBlend), 0);
    neck.rotation.set(-lean * 0.5, 0, 0);
    head.rotation.set(0, lerpValue(fromHeadY, 0, armStandBlend), 0);

    if (p >= 0.35) {
      lookYaw = lerpValue(lookYaw, 0, 0.25);
      lookPitch = lerpValue(lookPitch, 0, 0.25);
    }

    const fromLShX = hasSeatedCurr ? seatedCurrBuf.leftArm.shoulder.x : -0.18;
    const fromLShY = hasSeatedCurr ? seatedCurrBuf.leftArm.shoulder.y : 0;
    const fromLShZ = hasSeatedCurr ? seatedCurrBuf.leftArm.shoulder.z : -0.18;
    const fromLElX = hasSeatedCurr ? seatedCurrBuf.leftArm.elbow.x : -0.86;
    const fromLElY = hasSeatedCurr ? seatedCurrBuf.leftArm.elbow.y : 0;
    const fromLElZ = hasSeatedCurr ? seatedCurrBuf.leftArm.elbow.z : 0;
    const fromLWrX = hasSeatedCurr ? seatedCurrBuf.leftArm.wrist.x : 0;
    const fromLWrY = hasSeatedCurr ? seatedCurrBuf.leftArm.wrist.y : 0;
    const fromLWrZ = hasSeatedCurr ? seatedCurrBuf.leftArm.wrist.z : 0;

    const fromRShX = hasSeatedCurr ? seatedCurrBuf.rightArm.shoulder.x : -0.18;
    const fromRShY = hasSeatedCurr ? seatedCurrBuf.rightArm.shoulder.y : 0;
    const fromRShZ = hasSeatedCurr ? seatedCurrBuf.rightArm.shoulder.z : 0.18;
    const fromRElX = hasSeatedCurr ? seatedCurrBuf.rightArm.elbow.x : -0.86;
    const fromRElY = hasSeatedCurr ? seatedCurrBuf.rightArm.elbow.y : 0;
    const fromRElZ = hasSeatedCurr ? seatedCurrBuf.rightArm.elbow.z : 0;
    const fromRWrX = hasSeatedCurr ? seatedCurrBuf.rightArm.wrist.x : 0;
    const fromRWrY = hasSeatedCurr ? seatedCurrBuf.rightArm.wrist.y : 0;
    const fromRWrZ = hasSeatedCurr ? seatedCurrBuf.rightArm.wrist.z : 0;

    leftArm.shoulder.rotation.set(
      lerpValue(fromLShX, -0.42 + s * 0.3, armStandBlend),
      lerpValue(fromLShY, 0, armStandBlend),
      lerpValue(fromLShZ, -0.18, armStandBlend),
    );
    leftArm.elbow.rotation.set(
      lerpValue(fromLElX, -0.7 + s * 0.4, armStandBlend),
      lerpValue(fromLElY, 0, armStandBlend),
      lerpValue(fromLElZ, 0, armStandBlend),
    );
    leftArm.wrist.rotation.set(
      lerpValue(fromLWrX, 0, armStandBlend),
      lerpValue(fromLWrY, 0, armStandBlend),
      lerpValue(fromLWrZ, 0, armStandBlend),
    );

    rightArm.shoulder.rotation.set(
      lerpValue(fromRShX, -0.42 + s * 0.3, armStandBlend),
      lerpValue(fromRShY, 0, armStandBlend),
      lerpValue(fromRShZ, 0.18, armStandBlend),
    );
    rightArm.elbow.rotation.set(
      lerpValue(fromRElX, -0.7 + s * 0.4, armStandBlend),
      lerpValue(fromRElY, 0, armStandBlend),
      lerpValue(fromRElZ, 0, armStandBlend),
    );
    rightArm.wrist.rotation.set(
      lerpValue(fromRWrX, 0, armStandBlend),
      lerpValue(fromRWrY, 0, armStandBlend),
      lerpValue(fromRWrZ, 0, armStandBlend),
    );

    leftArm.applyHandJoints(0.46, 0.05, 0.36, 0, 0);
    rightArm.applyHandJoints(0.46, 0.05, 0.36, racketGroup.visible ? 1 : 0, 0);

    if (p >= 0.99) hasSeatedCurr = false;
  };

  const setPoseReach = (progress: number, time = 0) => {
    const p = THREE.MathUtils.clamp(progress, 0, 1);
    const reach = Math.sin(p * Math.PI);
    resetLimbs();
    groundHipsAndFeet(-0.18, 0.32, 0.08, -0.16, 0.28, -0.08, Math.sin(time * 2) * 0.004);
    spine.rotation.set(0.18 * reach, 0, 0);
    chest.rotation.set(0.12 * reach, -0.14 * reach, 0);
    head.rotation.set(0.16 * reach + lookPitch * 0.4, lookYaw * 0.5, 0);
    rightArm.shoulder.rotation.set(-0.35 - 0.85 * reach, -0.12, 0.18);
    rightArm.elbow.rotation.set(-0.62 + 0.36 * reach, 0, 0);
    leftArm.shoulder.rotation.set(-0.24 - 0.52 * reach, 0.16, -0.2);
    leftArm.elbow.rotation.set(-0.58 + 0.2 * reach, 0, 0);
  };

  const setRacketVisible = (visible: boolean) => {
    racketGroup.visible = visible;
    rightArm.applyHandJoints(0.46, 0.05, 0.36, visible ? 1 : 0, 0);
  };

  // Initialize into grounded neutral stance immediately
  setPoseIdle(0, false);

  return {
    root,
    hips,
    spine,
    chest,
    neck,
    head,
    torso: spine,
    headPivot: head,
    shoulderL: leftArm.shoulder,
    upperArmL: leftArm.upperArm,
    elbowL: leftArm.elbow,
    forearmL: leftArm.forearm,
    wristL: leftArm.wrist,
    handL: leftArm.hand,
    shoulderR: rightArm.shoulder,
    upperArmR: rightArm.upperArm,
    elbowR: rightArm.elbow,
    forearmR: rightArm.forearm,
    wristR: rightArm.wrist,
    handR: rightArm.hand,
    racketSocket,
    hipL: leftLeg.hip,
    thighL: leftLeg.thigh,
    kneeL: leftLeg.knee,
    shinL: leftLeg.shin,
    footL: leftLeg.foot,
    hipR: rightLeg.hip,
    thighR: rightLeg.thigh,
    kneeR: rightLeg.knee,
    shinR: rightLeg.shin,
    footR: rightLeg.foot,
    racketGroup,
    shadowDisc,
    applyAppearance,
    setPoseIdle,
    setPoseWalk,
    setPoseBendPickup,
    setPoseSwing,
    setPoseSeated,
    setPoseStandUp,
    setPoseReach,
    setRacketVisible,
    setLookTarget,
    setTalking,
    setExpression,
    updateFace,
    resetFaceSpeech,
    setIdleProp,
    applyFootwork,
    applyArmIK,
    getBladeWorldTransform,
    dispose: () => {
      if (activeIdleProp !== 'none') {
        towelProp.visible = false;
        teaProp.visible = false;
      }
      faceTexture.dispose();
      shirtPatternTexture.dispose();
      disposeCurrentRacket();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

export function opponentToCharacterData(opp: OpponentProfile): CharacterData {
  return {
    sac_stili: opp.hairStyle,
    sac_rengi: opp.hairHex,
    sac_uzunlugu: opp.id === 'deniz' ? 54 : opp.id === 'can' ? 48 : 34,
    yuz_sekli: opp.id === 'kerem' ? 1 : 0,
    sakal_stili: opp.id === 'deniz' ? 1 : 0,
    sakal_yogunlugu: opp.id === 'deniz' ? 28 : opp.id === 'kerem' ? 18 : 0,
    ten_rengi: opp.skinHex,
    goz_rengi: opp.eyeHex,
    goz_buyuklugu: 50,
    kiyafet_stili: opp.id === 'kerem' ? 2 : 1,
    kiyafet_rengi: opp.shirtHex,
    sort_rengi: opp.shortsHex,
    corap_rengi: opp.sockHex,
    ayakkabi_rengi: opp.shoeUpperHex,
    ayakkabi_aksan_rengi: opp.shoeAccentHex,
    yaka_aksan_rengi: opp.shirtAccentHex,
    gogus_yaka_paneli: opp.id === 'kerem',
    aksesuar_stili: 0,
    gozluk_stili: 50,
    raket_stili: 0,
  };
}

/**
 * First-person sculpted player hand, wrist, forearm & realistic walnut/red-rubber racket.
 */
export function buildFirstPersonRacket(
  tex: ProceduralTexturePack,
  styleIndex: number = 0,
  skinHex: string = '#c89474',
  hasWristband: boolean = false,
): {
  group: THREE.Group;
  racket: THREE.Group;
  setStyle: (s: number, skin: string, showWristband?: boolean) => void;
  getBladeWorldTransform: (out: BladeWorldTransform) => boolean;
  dispose: () => void;
} {
  const group = new THREE.Group();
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

  let currentStyle = styleIndex;
  let racketGeos: THREE.BufferGeometry[] = [];
  let racketMats: THREE.Material[] = [];
  const buildTrackedRacket = (s: number) => {
    const gList: THREE.BufferGeometry[] = [];
    const mList: THREE.Material[] = [];
    const grp = buildRacketAssembly(
      tex,
      s,
      (g) => {
        gList.push(g);
        return g;
      },
      (m) => {
        mList.push(m);
        return m;
      },
    );
    racketGeos = gList;
    racketMats = mList;
    return grp;
  };
  const disposeCurrentRacket = () => {
    racketGeos.forEach((g) => g.dispose());
    racketMats.forEach((m) => m.dispose());
    racketGeos = [];
    racketMats = [];
  };

  let racket = buildTrackedRacket(styleIndex);
  racket.rotation.set(0.14, -0.2, 0.42);
  racket.scale.setScalar(1.38);
  group.add(racket);

  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(skinHex).multiplyScalar(0.84),
      roughness: 0.72,
      metalness: 0.01,
    }),
  );

  // Hand/wrist/forearm aligned naturally around the flared walnut handle
  const handGroup = new THREE.Group();
  handGroup.name = 'fpHand';
  handGroup.position.set(0.056, -0.072, 0.02);
  handGroup.rotation.set(0.16, -0.2, 0.42);

  const palmGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.012, -0.036],
        [0.038, -0.026],
        [0.046, 0.0],
        [0.042, 0.032],
        [0.024, 0.048],
      ],
      18,
      1.18,
      0.66,
    ),
  );
  const palm = new THREE.Mesh(palmGeo, skinMat);
  palm.position.set(0.02, 0.0, 0.008);
  palm.rotation.z = 0.25;
  palm.castShadow = true;
  handGroup.add(palm);

  const fGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.005, 0],
        [0.0105, 0.012],
        [0.0096, 0.042],
        [0.0078, 0.068],
        [0.004, 0.076],
      ],
      12,
      1.0,
      0.92,
    ),
  );
  const fScales = [0.88, 1.0, 0.94, 0.78];
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(fGeo, skinMat);
    f.rotation.set(0.28, -0.1, Math.PI / 2 - 0.14);
    f.position.set(0.018, 0.018 - i * 0.019, 0.028);
    f.scale.set(1.0, fScales[i], 0.95);
    handGroup.add(f);
  }

  const thumb = new THREE.Mesh(fGeo, skinMat);
  thumb.rotation.set(0.18, 0.15, 0.98);
  thumb.position.set(-0.004, 0.026, 0.024);
  thumb.scale.set(1.18, 0.92, 1.12);
  handGroup.add(thumb);

  const forearmGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.032, 0.0],
        [0.035, 0.06],
        [0.043, 0.22],
        [0.048, 0.34],
        [0.042, 0.44],
      ],
      20,
      1.02,
      0.86,
    ),
  );
  const forearm = new THREE.Mesh(forearmGeo, skinMat);
  forearm.rotation.z = -1.24;
  forearm.position.set(0.042, 0.006, 0.01);
  forearm.castShadow = true;

  // Athletic wristband worn when character accessory === 3
  const fpWristbandGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.0345, -0.026],
        [0.0375, 0.0],
        [0.0365, 0.028],
      ],
      18,
      1.03,
      0.88,
    ),
  );
  const fpWristbandMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1e4b86',
      bumpMap: tex.fabricBump,
      bumpScale: 0.003,
      roughness: 0.86,
    }),
  );
  const fpWristband = new THREE.Mesh(fpWristbandGeo, fpWristbandMat);
  fpWristband.position.y = 0.052;
  fpWristband.visible = hasWristband;
  forearm.add(fpWristband);

  handGroup.add(forearm);
  group.add(handGroup);

  const setStyle = (s: number, skin: string, showWristband?: boolean) => {
    skinMat.color.set(skin).multiplyScalar(0.84);
    if (typeof showWristband === 'boolean') {
      fpWristband.visible = showWristband;
    }
    if (s !== currentStyle) {
      currentStyle = s;
      group.remove(racket);
      disposeCurrentRacket();
      racket = buildTrackedRacket(s);
      racket.rotation.set(0.14, -0.2, 0.42);
      racket.scale.setScalar(1.38);
      group.add(racket);
    }
  };

  return {
    group,
    get racket() {
      return racket;
    },
    setStyle,
    getBladeWorldTransform: (out: BladeWorldTransform) =>
      extractBladeWorldTransform(racket, out),
    dispose: () => {
      disposeCurrentRacket();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

/** Kuşanılan tahta ve lastik renklerini mevcut 3D raket gövdesine güvenle uygular. */
export function applyRacketEquipmentColors(
  racket: THREE.Group,
  woodHex: number,
  handleHex: number,
  rubberHex: number,
): void {
  const blade = racket.getObjectByName('racketBlade') as THREE.Mesh | undefined;
  if (blade?.material instanceof THREE.MeshStandardMaterial) {
    blade.material.color.setHex(woodHex);
  }
  const handle = racket.getObjectByName('racketHandle') as THREE.Mesh | undefined;
  if (handle?.material instanceof THREE.MeshStandardMaterial) {
    handle.material.color.setHex(handleHex);
  }
  const frontRubber = racket.getObjectByName('racketFrontRubber') as THREE.Mesh | undefined;
  if (frontRubber?.material instanceof THREE.MeshPhysicalMaterial) {
    // Kırmızı dışındaki modern renkler (mavi, yeşil, mor, pembe, siyah) kırmızı dokuyla karışmasın
    if (frontRubber.material.userData._origMap === undefined) {
      frontRubber.material.userData._origMap = frontRubber.material.map;
    }
    const r = (rubberHex >> 16) & 0xff;
    const g = (rubberHex >> 8) & 0xff;
    const b = rubberHex & 0xff;
    const isReddish = r > g * 1.4 && r > b * 1.4 && r > 90;
    frontRubber.material.map = isReddish ? (frontRubber.material.userData._origMap ?? null) : null;
    frontRubber.material.color.setHex(rubberHex);
    frontRubber.material.needsUpdate = true;
  }
}

/**
 * Raket çevresine özel yazılı/renkli koruyucu kenar bandı (edge tape) uygular.
 * Önceki CanvasTexture bellek sızıntısı olmaması için her güncellemede dispose edilir.
 */
export function applyRacketEdgeTape(
  racket: THREE.Group,
  opts: { text: string; tapeColor: string; textColor: string },
): void {
  const existing = racket.getObjectByName('racketEdgeTape') as THREE.Mesh | undefined;
  let tapeMesh = existing;
  if (!tapeMesh) {
    // Parametric elliptical ribbon tightly wrapping the racket blade perimeter
    const segs = 48;
    const rx = 0.0756;
    const ry = 0.082;
    const halfH = 0.0068;
    const positions = new Float32Array((segs + 1) * 2 * 3);
    const uvs = new Float32Array((segs + 1) * 2 * 2);
    const indices: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const ang = t * Math.PI * 2;
      const x = Math.sin(ang) * rx;
      const y = Math.cos(ang) * ry;
      const vi = i * 2;
      positions[vi * 3] = x;
      positions[vi * 3 + 1] = y;
      positions[vi * 3 + 2] = -halfH;
      uvs[vi * 2] = t * 2;
      uvs[vi * 2 + 1] = 0;

      positions[(vi + 1) * 3] = x;
      positions[(vi + 1) * 3 + 1] = y;
      positions[(vi + 1) * 3 + 2] = halfH;
      uvs[(vi + 1) * 2] = t * 2;
      uvs[(vi + 1) * 2 + 1] = 1;

      if (i < segs) {
        const a = vi;
        const b = vi + 1;
        const c = vi + 2;
        const d = vi + 3;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.48,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    tapeMesh = new THREE.Mesh(geo, mat);
    tapeMesh.name = 'racketEdgeTape';
    tapeMesh.position.set(0, 0.125, 0);
    racket.add(tapeMesh);
  }

  const mat = tapeMesh.material as THREE.MeshStandardMaterial;
  const prevTex = mat.userData._tapeTex as THREE.CanvasTexture | undefined;
  if (prevTex) prevTex.dispose();

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = opts.tapeColor || '#182230';
  ctx.fillRect(0, 0, 512, 64);

  const label = (opts.text || '').trim().toUpperCase().slice(0, 14);
  if (label) {
    ctx.fillStyle = opts.textColor || '#f5d07a';
    ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 128, 33, 220);
    ctx.fillText(label, 384, 33, 220);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  mat.userData._tapeTex = tex;
  mat.map = tex;
  mat.needsUpdate = true;
}


