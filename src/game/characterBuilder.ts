import * as THREE from 'three';
import { drawFaceCanvas } from './characterTextures';
import type { ProceduralTexturePack } from './textures';
import type { CharacterData, OpponentProfile } from './types';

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
  handL: THREE.Group;
  shoulderR: THREE.Group;
  upperArmR: THREE.Group;
  elbowR: THREE.Group;
  forearmR: THREE.Group;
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
  setPoseSeated: (time: number, variant?: number, gesture?: boolean) => void;
  setPoseStandUp: (progress: number) => void;
  setPoseReach: (progress: number, time?: number) => void;
  setRacketVisible: (visible: boolean) => void;
  setLookTarget: (worldX: number, worldY: number, worldZ: number, blend: number) => void;
  setTalking: (talking: boolean, time: number) => void;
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

/**
 * Builds an articulated hand (sculpted palm + 4 curled fingers + opposing thumb)
 * that visibly wraps around a racket handle when `isRacketGrip = true`.
 */
function buildHandGroup(
  skinMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  isRacketGrip: boolean,
  isLeft: boolean,
): THREE.Group {
  const hg = new THREE.Group();
  hg.name = isLeft ? 'handL' : 'handR';
  const s = isLeft ? -1 : 1;

  // Sculpted palm (LatheGeometry, flattened laterally)
  const palmGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.004, -0.008],
        [0.024, 0.0],
        [0.035, 0.025],
        [0.034, 0.054],
        [0.024, 0.07],
        [0.004, 0.074],
      ],
      14,
      1.08,
      0.56,
    ),
  );
  const palm = new THREE.Mesh(palmGeo, skinMat);
  palm.castShadow = true;
  palm.receiveShadow = true;
  hg.add(palm);

  // 4 organic tapered fingers (wrap tightly around racket handle along X-axis)
  const fGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.003, 0],
        [0.0086, 0.005],
        [0.0078, 0.028],
        [0.0066, 0.05],
        [0.0042, 0.064],
      ],
      10,
      1.0,
      0.92,
    ),
  );
  const fingerLengths = [0.86, 1.02, 0.96, 0.74];
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(fGeo, skinMat);
    const fx = (i - 1.5) * 0.0172 * (isLeft ? -1 : 1);
    f.position.set(fx, isRacketGrip ? 0.062 : 0.063, isRacketGrip ? 0.009 : 0.005);
    f.scale.set(0.95, fingerLengths[i], 0.95);
    if (isRacketGrip) {
      // Curled right over the walnut handle at (0, 0.052, 0.022)
      f.rotation.x = 1.48 + i * 0.06;
      f.rotation.z = s * (0.04 - i * 0.03);
    } else {
      f.rotation.x = 0.25 + i * 0.05;
      f.rotation.z = s * (0.06 - i * 0.04);
    }
    f.castShadow = true;
    f.receiveShadow = true;
    hg.add(f);
  }

  // Opposing thumb bracing against the racket throat / blade edge
  const thumb = new THREE.Mesh(fGeo, skinMat);
  if (isRacketGrip) {
    thumb.position.set(-s * 0.028, 0.032, 0.022);
    thumb.scale.set(1.18, 0.86, 1.1);
    thumb.rotation.set(0.75, -s * 0.35, s * 0.55);
  } else {
    thumb.position.set(-s * 0.031, 0.028, 0.012);
    thumb.scale.set(1.18, 0.78, 1.1);
    thumb.rotation.set(0.28, -s * 0.3, -s * 0.52);
  }
  thumb.castShadow = true;
  thumb.receiveShadow = true;
  hg.add(thumb);

  return hg;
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
  // Placed at y = -0.14 relative to chest so waist sits seamlessly on hips
  const torsoMesh = new THREE.Mesh(torsoGeo, shirtMat);
  torsoMesh.position.y = -0.14;
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  chest.add(torsoMesh);

  // Red athletic chest yoke panel (curved sporty raglan chest for Kerem's black-red jersey)
  const chestYokeGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.168, 0.31],
        [0.189, 0.4],
        [0.201, 0.47],
        [0.183, 0.527],
        [0.122, 0.56],
        [0.072, 0.58],
      ],
      32,
      1.126,
      0.734,
      (x, y, z) => {
        if (z > 0 && y > 0.31 && y < 0.5) {
          const c = Math.sin(((y - 0.31) / 0.19) * Math.PI);
          const side = Math.exp(-Math.pow((Math.abs(x) - 0.065) * 14, 2));
          z += c * side * 0.026 + 0.002;
        } else if (z < 0) {
          z *= 0.9;
        }
        // Taper outer lower edges upward into an athletic raglan chevron curve
        const absX = Math.min(1, Math.abs(x) / 0.19);
        if (y < 0.46) {
          const k = 1 - Math.max(0, (y - 0.31) / 0.15);
          y += absX * absX * 0.072 * k;
          // Gentle V dip at center chest
          y -= (1 - absX) * 0.018 * k;
        }
        if (y > 0.12) {
          z += (y - 0.12) * 0.018;
        }
        return [x, y, z];
      },
    ),
  );
  const chestYoke = new THREE.Mesh(chestYokeGeo, shirtAccentMat);
  chestYoke.position.y = -0.14;
  chestYoke.castShadow = true;
  chestYoke.receiveShadow = true;
  chestYoke.visible = false;
  chest.add(chestYoke);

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

  // Mouth talk animation glint
  const mouthAnim = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.028, 0.009)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: '#2d1412',
        transparent: true,
        opacity: 0,
      }),
    ),
  );
  mouthAnim.position.set(0, 0.056, 0.091);
  head.add(mouthAnim);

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
  // ARMS: shoulder -> upperArm -> elbow -> forearm -> hand (-> racketSocket on R)
  // =========================================================================
  const sleeveGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.052, -0.142],
        [0.056, -0.088],
        [0.061, -0.03],
        [0.058, 0.014],
        [0.045, 0.044],
        [0.014, 0.06],
      ],
      24,
      0.98,
      1.04,
    ),
  );
  const upperArmGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.036, -0.278],
        [0.039, -0.24],
        [0.048, -0.17],
        [0.052, -0.1],
        [0.058, -0.02],
        [0.04, 0.02],
      ],
      20,
      0.96,
      1.06,
    ),
  );
  const forearmGeo = trackGeo(
    makeEllipticLathe(
      [
        [0.024, -0.252],
        [0.027, -0.21],
        [0.034, -0.13],
        [0.041, -0.055],
        [0.038, 0.005],
        [0.03, 0.022],
      ],
      20,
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

    const shoulder = new THREE.Group();
    shoulder.name = `shoulder${tag}`;
    shoulder.position.set(side * 0.188, 0.352, 0.006);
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

    const hand = buildHandGroup(skinMat, trackGeo, !isLeft, isLeft);
    hand.position.set(0, -0.248, 0.004);
    hand.rotation.set(Math.PI, isLeft ? Math.PI * 0.45 : -Math.PI * 0.5, 0);
    forearm.add(hand);

    return { shoulder, upperArm, elbow, forearm, hand, wristband };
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

  // =========================================================================
  // LEGS: hip -> thigh -> knee -> shin -> foot (analytical flat ground lock!)
  // =========================================================================
  const shortsLegGeo = trackGeo(
    makeEllipticLathe(
      [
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
        [0.05, -0.43],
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
        [0.036, -0.385],
        [0.042, -0.285],
        [0.056, -0.165],
        [0.052, -0.055],
        [0.048, 0.018],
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
        [0.037, -0.408],
        [0.039, -0.335],
        [0.042, -0.275],
      ],
      18,
      0.98,
      1.04,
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
    chestYoke.visible = Boolean(data.gogus_yaka_paneli);
    waistBand.visible = data.kiyafet_stili === 2 && !data.gogus_yaka_paneli;

    if (data.yaka_aksan_rengi) {
      shirtAccentMat.color.set(data.yaka_aksan_rengi);
    } else if (data.kiyafet_stili === 2) {
      shirtAccentMat.color.set('#b2292d');
    } else {
      shirtAccentMat.color.set(data.kiyafet_rengi === '#e7eaf0' ? '#22385f' : '#e6eaef');
    }

    glassesGroup.visible = data.aksesuar_stili === 1;
    const gScale = 0.88 + (data.gozluk_stili / 100) * 0.22;
    glassesGroup.scale.set(gScale, gScale, 1);
    headband.visible = data.aksesuar_stili === 2;
    leftArm.wristband.visible = data.aksesuar_stili === 3;
    rightArm.wristband.visible = data.aksesuar_stili === 3;

    if (data.raket_stili !== currentRacketStyle) {
      currentRacketStyle = data.raket_stili;
      racketSocket.remove(racketGroup);
      disposeCurrentRacket();
      racketGroup = buildTrackedRacket(currentRacketStyle);
      racketGroup.rotation.y = Math.PI * 0.36;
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

  const resetLimbs = () => {
    root.position.y = 0;
    root.rotation.x = 0;
    root.rotation.z = 0;

    spine.rotation.set(0, 0, 0);
    chest.rotation.set(0, 0, 0);
    neck.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0);

    leftArm.shoulder.rotation.set(0, 0, -0.14);
    leftArm.elbow.rotation.set(-0.18, 0, 0);
    rightArm.shoulder.rotation.set(0, 0, 0.14);
    rightArm.elbow.rotation.set(-0.22, 0, 0);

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

  const setLookTarget = (worldX: number, worldY: number, worldZ: number, blend: number) => {
    const headWorldX = root.position.x;
    const headWorldY = root.position.y + 1.66;
    const headWorldZ = root.position.z;
    const dx = worldX - headWorldX;
    const dy = worldY - headWorldY;
    const dz = Math.max(0.25, worldZ - headWorldZ);
    const targetYaw = THREE.MathUtils.clamp(Math.atan2(dx, dz), -0.45, 0.45);
    const targetPitch = THREE.MathUtils.clamp(-Math.atan2(dy, dz) * 0.65, -0.22, 0.28);
    lookYaw = THREE.MathUtils.lerp(lookYaw, targetYaw, blend);
    lookPitch = THREE.MathUtils.lerp(lookPitch, targetPitch, blend);
  };

  const setTalking = (talking: boolean, time: number) => {
    const mat = mouthAnim.material as THREE.MeshBasicMaterial;
    if (talking) {
      const pulse = Math.abs(Math.sin(time * 13.5)) * 0.55 + Math.abs(Math.sin(time * 7.2)) * 0.45;
      mat.opacity = 0.3 + pulse * 0.48;
      mouthAnim.scale.y = 0.45 + pulse * 0.95;
      head.rotation.x += Math.sin(time * 4.6) * 0.04;
      head.rotation.z += Math.sin(time * 3.1) * 0.022;
    } else {
      mat.opacity = 0;
      mouthAnim.scale.y = 0.5;
    }
  };

  const setPoseSeated = (time: number, variant = 0, gesture = false) => {
    resetLimbs();
    const breath = Math.sin(time * 1.9 + variant * 1.3);
    const sway = Math.sin(time * 0.65 + variant * 2.1);

    // Doğal oturma: kalça koltuk/sandalye minderine (y ≈ 0.45) oturur, dizler 90° bükülü, ayaklar yerde
    hips.position.set(0, 0.50 + breath * 0.004, 0);
    leftLeg.hip.rotation.set(-1.52, 0.08 + variant * 0.02, 0.06);
    leftLeg.knee.rotation.set(1.54, 0, 0);
    rightLeg.hip.rotation.set(-1.52, -0.08 - variant * 0.02, -0.06);
    rightLeg.knee.rotation.set(1.54, 0, 0);

    spine.rotation.set(-0.08 + breath * 0.015, sway * 0.035, 0);
    chest.rotation.set(-0.04, sway * 0.025, 0);
    neck.rotation.set(0.06, 0, 0);
    head.rotation.set(0.03 + lookPitch * 0.65 + Math.sin(time * 1.1 + variant) * 0.03, lookYaw * 0.8 + sway * 0.05, 0);

    if (gesture) {
      const gWave = Math.sin(time * 3.8);
      leftArm.shoulder.rotation.set(-0.62 + gWave * 0.14, 0.18, -0.2);
      leftArm.elbow.rotation.set(-0.98 + gWave * 0.18, 0, 0);
      rightArm.shoulder.rotation.set(-0.56 - gWave * 0.1, -0.15, 0.24);
      rightArm.elbow.rotation.set(-1.12, 0.12, 0);
    } else {
      leftArm.shoulder.rotation.set(-0.34, 0.06, -0.18);
      leftArm.elbow.rotation.set(-0.88, 0, 0);
      rightArm.shoulder.rotation.set(-0.32, -0.06, 0.18);
      rightArm.elbow.rotation.set(-0.92, 0, 0);
    }
  };

  const setPoseStandUp = (progress: number) => {
    const p = THREE.MathUtils.clamp(progress, 0, 1);
    const s = THREE.MathUtils.smoothstep(p, 0, 1);
    resetLimbs();
    const hX = THREE.MathUtils.lerp(-1.52, -0.08, s);
    const kX = THREE.MathUtils.lerp(1.54, 0.12, s);
    hips.position.set(0, THREE.MathUtils.lerp(0.5, 0.9, s), THREE.MathUtils.lerp(0, 0.06, Math.sin(s * Math.PI)));
    leftLeg.hip.rotation.set(hX, 0.06, 0.05);
    leftLeg.knee.rotation.set(kX, 0, 0);
    rightLeg.hip.rotation.set(hX, -0.06, -0.05);
    rightLeg.knee.rotation.set(kX, 0, 0);
    const lean = Math.sin(s * Math.PI) * 0.34;
    spine.rotation.set(lean, 0, 0);
    chest.rotation.set(lean * 0.5, 0, 0);
    neck.rotation.set(-lean * 0.5, 0, 0);
    leftArm.shoulder.rotation.set(-0.42 + s * 0.3, 0, -0.18);
    leftArm.elbow.rotation.set(-0.7 + s * 0.4, 0, 0);
    rightArm.shoulder.rotation.set(-0.42 + s * 0.3, 0, 0.18);
    rightArm.elbow.rotation.set(-0.7 + s * 0.4, 0, 0);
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
    handL: leftArm.hand,
    shoulderR: rightArm.shoulder,
    upperArmR: rightArm.upperArm,
    elbowR: rightArm.elbow,
    forearmR: rightArm.forearm,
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
    dispose: () => {
      faceTexture.dispose();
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
    // Mavi defansif lastik kırmızı dokuyla karışmasın diye rengi temiz şekilde yansıt
    if (frontRubber.material.userData._origMap === undefined) {
      frontRubber.material.userData._origMap = frontRubber.material.map;
    }
    const isBlueish = (rubberHex & 0xff) > ((rubberHex >> 16) & 0xff);
    frontRubber.material.map = isBlueish ? null : (frontRubber.material.userData._origMap ?? null);
    frontRubber.material.color.setHex(rubberHex);
    frontRubber.material.needsUpdate = true;
  }
}

