import * as THREE from 'three';
import type { CharacterData, OpponentProfile } from './types';
import type { ProceduralTexturePack } from './textures';

export interface ArticulatedCharacter {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  headPivot: THREE.Group;
  leftShoulder: THREE.Group;
  rightShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  rightHip: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  racketGroup: THREE.Group;
  shadowDisc: THREE.Mesh;
  applyAppearance: (data: CharacterData) => void;
  setPoseIdle: (time: number, readyStance?: boolean) => void;
  setPoseWalk: (phase: number, speedRatio: number) => void;
  setPoseBendPickup: (amount: number, reachY: number) => void;
  setPoseSwing: (swingAmount: number, forehand: boolean) => void;
  dispose: () => void;
}

export function buildRacketAssembly(
  tex: ProceduralTexturePack,
  styleIndex: number = 0,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const g = new THREE.Group();

  // Blade shape via ExtrudeGeometry with soft bevel
  const bladeShape = new THREE.Shape();
  bladeShape.absellipse(0, 0.088, 0.074, 0.081, 0, Math.PI * 2, false, 0);

  const bladeGeo = trackGeo(
    new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.009,
      bevelEnabled: true,
      bevelThickness: 0.0018,
      bevelSize: 0.0018,
      bevelSegments: 2,
      curveSegments: 24,
    }),
  );
  bladeGeo.center();

  const edgeColor = styleIndex === 2 ? 0x1e3a8a : 0x201a16;
  const frontColor = styleIndex === 2 ? 0x2563eb : 0xffffff;
  const handleColor = styleIndex === 1 ? 0x8d623b : 0x4f321e;

  const frontMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: frontColor,
      map: styleIndex === 2 ? undefined : tex.rubberRedMap,
      bumpMap: tex.rubberBump,
      bumpScale: 0.0025,
      roughness: 0.56,
      metalness: 0.04,
    }),
  );
  const backMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: styleIndex === 2 ? 0xbf3833 : 0xffffff,
      map: styleIndex === 2 ? tex.rubberRedMap : tex.rubberBlackMap,
      bumpMap: tex.rubberBump,
      bumpScale: 0.0025,
      roughness: 0.62,
      metalness: 0.05,
    }),
  );
  const edgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: edgeColor,
      roughness: 0.55,
      metalness: 0.14,
    }),
  );

  // Blade wood core
  const bladeCore = new THREE.Mesh(bladeGeo, edgeMat);
  bladeCore.position.set(0, 0.095, 0);
  bladeCore.castShadow = true;
  g.add(bladeCore);

  // Rubber faces
  const faceGeo = trackGeo(new THREE.CylinderGeometry(0.072, 0.072, 0.0032, 24));
  const frontRubber = new THREE.Mesh(faceGeo, frontMat);
  frontRubber.rotation.x = Math.PI / 2;
  frontRubber.scale.set(1, 1, 1.09);
  frontRubber.position.set(0, 0.095, 0.0068);
  g.add(frontRubber);

  const backRubber = new THREE.Mesh(faceGeo, backMat);
  backRubber.rotation.x = Math.PI / 2;
  backRubber.scale.set(1, 1, 1.09);
  backRubber.position.set(0, 0.095, -0.0068);
  g.add(backRubber);

  // Flared walnut handle
  const handleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: handleColor,
      roughness: 0.68,
      metalness: 0.02,
    }),
  );
  const handle = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0135, 0.019, 0.115, 12)),
    handleMat,
  );
  handle.scale.set(1.16, 1, 0.72);
  handle.position.set(0, -0.036, 0);
  handle.castShadow = true;
  g.add(handle);

  // Light wood throat shoulder between blade & handle
  const throatMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc29a6c,
      roughness: 0.66,
      metalness: 0.02,
    }),
  );
  const throat = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.048, 0.028, 0.013)),
    throatMat,
  );
  throat.position.set(0, 0.02, 0);
  g.add(throat);

  return g;
}

export function createArticulatedCharacter(
  tex: ProceduralTexturePack,
  initial: CharacterData,
): ArticulatedCharacter {
  const root = new THREE.Group();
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

  // Dedicated character materials
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initial.ten_rengi,
      roughness: 0.68,
      metalness: 0.01,
    }),
  );
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initial.sac_rengi,
      roughness: 0.82,
      metalness: 0.04,
    }),
  );
  const beardMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initial.sac_rengi,
      roughness: 0.9,
      transparent: true,
      opacity: 0.18,
    }),
  );
  const shirtMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initial.kiyafet_rengi,
      roughness: 0.86,
      metalness: 0.02,
    }),
  );
  const shirtAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2e6ec,
      roughness: 0.86,
      metalness: 0.02,
    }),
  );
  const shortsMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x171a1f,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );
  const sockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe8eaee,
      roughness: 0.9,
    }),
  );
  const shoeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd0d4da,
      roughness: 0.56,
    }),
  );
  const shoeSoleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b434e,
      roughness: 0.8,
    }),
  );
  const eyeWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf4f5f7, roughness: 0.28 }),
  );
  const irisMat = trackMat(
    new THREE.MeshStandardMaterial({ color: initial.goz_rengi, roughness: 0.18 }),
  );
  const pupilMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.1 }),
  );
  const lipMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa66b5e, roughness: 0.68 }),
  );
  const glassFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x16181c,
      roughness: 0.28,
      metalness: 0.72,
    }),
  );
  const accessoryFabricMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1f4e8c,
      roughness: 0.85,
    }),
  );

  // Ground contact shadow disc
  const shadowDisc = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.95, 0.76)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: tex.shadowDisc,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      }),
    ),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  root.add(shadowDisc);

  // Hips / pelvis pivot
  const hips = new THREE.Group();
  hips.position.y = 0.92;
  root.add(hips);

  const pelvis = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.115, 0.11, 6, 14)),
    shortsMat,
  );
  pelvis.rotation.z = Math.PI / 2;
  pelvis.scale.set(0.84, 1, 0.88);
  pelvis.castShadow = true;
  hips.add(pelvis);

  // Torso pivot
  const torso = new THREE.Group();
  torso.position.y = 0.06;
  hips.add(torso);

  // Athletic rounded torso (smooth capsule core + tapered chest)
  const lowerTorso = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.16, 0.138, 0.28, 16)),
    shirtMat,
  );
  lowerTorso.scale.set(1.06, 1, 0.7);
  lowerTorso.position.y = 0.16;
  lowerTorso.castShadow = true;
  torso.add(lowerTorso);

  const upperChest = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.19, 0.16, 0.28, 16)),
    shirtMat,
  );
  upperChest.scale.set(1.1, 1, 0.72);
  upperChest.position.y = 0.4;
  upperChest.castShadow = true;
  torso.add(upperChest);

  // Smooth rounded shoulder trapezius bridge (eliminates boxy shoulder edge)
  const shoulderBridge = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.088, 0.29, 8, 14)),
    shirtMat,
  );
  shoulderBridge.rotation.z = Math.PI / 2;
  shoulderBridge.scale.set(0.85, 1, 1.05);
  shoulderBridge.position.y = 0.5;
  shoulderBridge.castShadow = true;
  torso.add(shoulderBridge);

  // Accent polo collar & subtle flank seam panels (flush to the sides, never sticking out in front)
  const shoulderStripeGroup = new THREE.Group();
  const flankGeo = trackGeo(new THREE.CylinderGeometry(0.048, 0.042, 0.42, 10));
  const flankL = new THREE.Mesh(flankGeo, shirtAccentMat);
  flankL.position.set(-0.158, 0.28, -0.01);
  flankL.scale.set(0.65, 1, 1.55);
  const flankR = flankL.clone();
  flankR.position.x = 0.158;
  shoulderStripeGroup.add(flankL, flankR);

  // Crisp polo collar ring + button placket
  const collar = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.072, 0.016, 8, 18)),
    shirtMat,
  );
  collar.rotation.x = Math.PI / 2 + 0.12;
  collar.position.set(0, 0.562, 0.008);
  shoulderStripeGroup.add(collar);

  const collarAccent = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.074, 0.007, 6, 18)),
    shirtAccentMat,
  );
  collarAccent.rotation.x = Math.PI / 2 + 0.12;
  collarAccent.position.set(0, 0.57, 0.01);
  shoulderStripeGroup.add(collarAccent);

  torso.add(shoulderStripeGroup);

  // Neck
  const neck = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.052, 0.06, 0.11, 12)),
    skinMat,
  );
  neck.position.y = 0.6;
  torso.add(neck);

  // Head pivot
  const headPivot = new THREE.Group();
  headPivot.position.y = 0.66;
  torso.add(headPivot);

  const headMesh = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.112, 22, 18)),
    skinMat,
  );
  headMesh.scale.set(0.86, 1.08, 0.94);
  headMesh.position.y = 0.098;
  headMesh.castShadow = true;
  headPivot.add(headMesh);

  // Ears
  const earGeo = trackGeo(new THREE.SphereGeometry(0.022, 8, 8));
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.scale.set(0.5, 1.0, 0.78);
  earL.position.set(-0.096, 0.092, -0.006);
  const earR = earL.clone();
  earR.position.x = 0.096;
  headPivot.add(earL, earR);

  // Nose
  const nose = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.01, 0.024, 4, 8)),
    skinMat,
  );
  nose.rotation.x = -0.25;
  nose.position.set(0, 0.088, 0.104);
  headPivot.add(nose);

  // Lips
  const mouth = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.0055, 0.028, 4, 8)),
    lipMat,
  );
  mouth.rotation.z = Math.PI / 2;
  mouth.position.set(0, 0.044, 0.094);
  headPivot.add(mouth);

  // Eyes (completely clear & unobstructed!)
  const buildEye = (ex: number) => {
    const eg = new THREE.Group();
    eg.position.set(ex, 0.112, 0.091);
    const white = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0145, 10, 10)), eyeWhiteMat);
    white.scale.set(1.18, 0.8, 0.58);
    eg.add(white);
    const iris = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.008, 8, 8)), irisMat);
    iris.position.set(0, 0, 0.0075);
    eg.add(iris);
    const pupil = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.004, 6, 6)), pupilMat);
    pupil.position.set(0, 0, 0.012);
    eg.add(pupil);
    return eg;
  };
  const eyeL = buildEye(-0.033);
  const eyeR = buildEye(0.033);
  headPivot.add(eyeL, eyeR);

  // Eyebrows
  const browGeo = trackGeo(new THREE.CapsuleGeometry(0.004, 0.026, 4, 6));
  const browL = new THREE.Mesh(browGeo, hairMat);
  browL.rotation.z = Math.PI / 2 + 0.08;
  browL.position.set(-0.033, 0.135, 0.093);
  const browR = browL.clone();
  browR.rotation.z = Math.PI / 2 - 0.08;
  browR.position.x = 0.033;
  headPivot.add(browL, browR);

  // Subtle Beard / Stubble strictly on jaw/chin below mouth
  const beardMesh = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.104, 16, 10, 0, Math.PI * 2, Math.PI * 0.64, Math.PI * 0.36)),
    beardMat,
  );
  beardMesh.scale.set(0.87, 0.98, 0.91);
  beardMesh.position.set(0, 0.094, 0.006);
  headPivot.add(beardMesh);

  // =========================================================================
  // HAIR (positioned strictly on top & back of skull — forehead & eyes 100% open!)
  // =========================================================================
  const hairGroup = new THREE.Group();
  headPivot.add(hairGroup);

  // Clean skull crown sitting ABOVE eyes/browline (tilted back slightly)
  const hairCrown = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.114, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.44)),
    hairMat,
  );
  hairCrown.scale.set(0.89, 0.94, 0.96);
  hairCrown.position.set(0, 0.116, -0.012);
  hairCrown.rotation.x = -0.22;
  hairGroup.add(hairCrown);

  // Back-of-head hair volume so character looks great from behind/side too
  const hairBack = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.102, 16, 12)),
    hairMat,
  );
  hairBack.scale.set(0.88, 0.88, 0.72);
  hairBack.position.set(0, 0.125, -0.042);
  hairGroup.add(hairBack);

  // Sideburn temples
  const sideGeo = trackGeo(new THREE.CapsuleGeometry(0.014, 0.045, 4, 6));
  const sideL = new THREE.Mesh(sideGeo, hairMat);
  sideL.position.set(-0.088, 0.128, 0.025);
  const sideR = sideL.clone();
  sideR.position.x = 0.088;
  hairGroup.add(sideL, sideR);

  // Style 0: Kısa Dalgalı (smooth swept rounded tuft, NO boxy block!)
  const hairStyle0 = new THREE.Group();
  const tuftMain = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.072, 14, 10)),
    hairMat,
  );
  tuftMain.scale.set(1.22, 0.56, 1.38);
  tuftMain.position.set(0.008, 0.212, 0.018);
  tuftMain.rotation.set(-0.14, 0.12, -0.1);
  const tuftFront = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.028, 0.072, 6, 10)),
    hairMat,
  );
  tuftFront.rotation.z = Math.PI / 2 - 0.18;
  tuftFront.position.set(0.012, 0.198, 0.068);
  hairStyle0.add(tuftMain, tuftFront);
  hairGroup.add(hairStyle0);

  // Style 1: Yandan Ayrık
  const hairStyle1 = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.084, 14, 10)),
    hairMat,
  );
  hairStyle1.scale.set(1.06, 0.48, 1.24);
  hairStyle1.position.set(-0.018, 0.206, 0.016);
  hairStyle1.rotation.z = 0.16;
  hairGroup.add(hairStyle1);

  // Style 2: Kısa Atletik (Kerem — neat rounded athletic taper)
  const hairStyle2 = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.088, 14, 10)),
    hairMat,
  );
  hairStyle2.scale.set(0.95, 0.58, 1.02);
  hairStyle2.position.set(0, 0.214, -0.004);
  hairGroup.add(hairStyle2);

  // Style 3: Geriye Taralı
  const hairStyle3 = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.082, 14, 10)),
    hairMat,
  );
  hairStyle3.scale.set(1.02, 0.46, 1.38);
  hairStyle3.position.set(0, 0.206, -0.018);
  hairStyle3.rotation.x = 0.24;
  hairGroup.add(hairStyle3);

  // Accessories: Sports glasses, headband, sweatbands
  const glassesGroup = new THREE.Group();
  glassesGroup.position.set(0, 0.112, 0.102);
  const lensFrameGeo = trackGeo(new THREE.TorusGeometry(0.023, 0.0038, 6, 16));
  const frameL = new THREE.Mesh(lensFrameGeo, glassFrameMat);
  frameL.position.x = -0.033;
  frameL.scale.set(1.2, 0.78, 1);
  const frameR = frameL.clone();
  frameR.position.x = 0.033;
  const bridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.018, 0.005, 0.005)), glassFrameMat);
  const armL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.005, 0.005, 0.095)), glassFrameMat);
  armL.position.set(-0.062, 0.004, -0.048);
  const armR = armL.clone();
  armR.position.x = 0.062;
  glassesGroup.add(frameL, frameR, bridge, armL, armR);
  headPivot.add(glassesGroup);

  const headband = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.104, 0.014, 8, 24)),
    accessoryFabricMat,
  );
  headband.rotation.x = Math.PI / 2 - 0.1;
  headband.scale.set(0.9, 1.0, 1.0);
  headband.position.set(0, 0.165, -0.005);
  headPivot.add(headband);

  // Arms (smooth rounded shoulder joints & forearms)
  const shoulderCapGeo = trackGeo(new THREE.SphereGeometry(0.062, 12, 10));
  const upperArmGeo = trackGeo(new THREE.CapsuleGeometry(0.042, 0.19, 6, 12));
  const forearmGeo = trackGeo(new THREE.CapsuleGeometry(0.034, 0.18, 6, 12));
  const handGeo = trackGeo(new THREE.SphereGeometry(0.034, 10, 8));
  const sleeveGeo = trackGeo(new THREE.CylinderGeometry(0.056, 0.05, 0.135, 12));

  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.215, 0.495, 0);
    torso.add(shoulder);

    const cap = new THREE.Mesh(shoulderCapGeo, shirtMat);
    cap.castShadow = true;
    shoulder.add(cap);

    const sleeve = new THREE.Mesh(sleeveGeo, shirtMat);
    sleeve.position.y = -0.055;
    sleeve.castShadow = true;
    shoulder.add(sleeve);

    const upper = new THREE.Mesh(upperArmGeo, skinMat);
    upper.position.y = -0.155;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.275;
    shoulder.add(elbow);

    const lower = new THREE.Mesh(forearmGeo, skinMat);
    lower.position.y = -0.125;
    lower.castShadow = true;
    elbow.add(lower);

    const wristband = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.034, 0.033, 0.05, 10)),
      accessoryFabricMat,
    );
    wristband.position.y = -0.21;
    elbow.add(wristband);

    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.y = -0.255;
    elbow.add(hand);

    return { shoulder, elbow, wristband, hand };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Attach racket to right hand
  let racketGroup = buildRacketAssembly(tex, initial.raket_stili, trackGeo, trackMat);
  racketGroup.position.set(0, -0.27, 0.05);
  racketGroup.rotation.set(-0.62, 0.25, -0.12);
  rightArm.elbow.add(racketGroup);

  // Legs
  const shortsLegGeo = trackGeo(new THREE.CylinderGeometry(0.088, 0.084, 0.25, 12));
  const thighGeo = trackGeo(new THREE.CapsuleGeometry(0.062, 0.24, 6, 12));
  const calfGeo = trackGeo(new THREE.CapsuleGeometry(0.046, 0.26, 6, 12));
  const sockGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.036, 0.14, 10));

  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.095, -0.04, 0);
    hips.add(hip);

    const shortLeg = new THREE.Mesh(shortsLegGeo, shortsMat);
    shortLeg.position.y = -0.1;
    shortLeg.castShadow = true;
    hip.add(shortLeg);

    const thigh = new THREE.Mesh(thighGeo, skinMat);
    thigh.position.y = -0.265;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.43;
    hip.add(knee);

    const calf = new THREE.Mesh(calfGeo, skinMat);
    calf.position.y = -0.18;
    calf.castShadow = true;
    knee.add(calf);

    const sock = new THREE.Mesh(sockGeo, sockMat);
    sock.position.y = -0.34;
    knee.add(sock);

    // Composite rounded sneaker
    const shoe = new THREE.Group();
    shoe.position.set(0, -0.425, 0.042);
    const upper = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.042, 0.125, 6, 10)),
      shoeMat,
    );
    upper.rotation.x = Math.PI / 2;
    upper.scale.set(1.05, 1, 0.78);
    upper.castShadow = true;
    const sole = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.094, 0.022, 0.22)),
      shoeSoleMat,
    );
    sole.position.y = -0.032;
    shoe.add(upper, sole);
    knee.add(shoe);

    return { hip, knee };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  let currentRacketStyle = initial.raket_stili;

  const applyAppearance = (data: CharacterData) => {
    skinMat.color.set(data.ten_rengi);
    hairMat.color.set(data.sac_rengi);
    beardMat.color.set(data.sac_rengi);
    beardMat.opacity = Math.max(0, Math.min(0.76, (data.sakal_yogunlugu / 100) * 0.72));
    beardMesh.visible = data.sakal_stili > 0 || data.sakal_yogunlugu > 18;

    irisMat.color.set(data.goz_rengi);
    const eyeScale = 0.8 + (data.goz_buyuklugu / 100) * 0.42;
    eyeL.scale.setScalar(eyeScale);
    eyeR.scale.setScalar(eyeScale);

    if (data.yuz_sekli === 0) headMesh.scale.set(0.86, 1.08, 0.94);
    else if (data.yuz_sekli === 1) headMesh.scale.set(0.82, 1.12, 0.94);
    else headMesh.scale.set(0.92, 1.03, 0.94);

    hairStyle0.visible = data.sac_stili === 0;
    hairStyle1.visible = data.sac_stili === 1;
    hairStyle2.visible = data.sac_stili === 2;
    hairStyle3.visible = data.sac_stili === 3;
    const lenScale = 0.82 + (data.sac_uzunlugu / 100) * 0.36;
    hairStyle0.scale.setScalar(lenScale);
    hairStyle1.scale.set(1.06 * lenScale, 0.48 * lenScale, 1.24);
    hairStyle2.scale.set(0.95, 0.58 * lenScale, 1.02);
    hairStyle3.scale.set(1.02, 0.46 * lenScale, 1.38);

    shirtMat.color.set(data.kiyafet_rengi);
    shoulderStripeGroup.visible = data.kiyafet_stili === 0 || data.kiyafet_stili === 2;
    if (data.kiyafet_stili === 2) {
      shirtAccentMat.color.set('#1f2329');
    } else {
      shirtAccentMat.color.set(data.kiyafet_rengi === '#e7eaf0' ? '#22385f' : '#e2e6ec');
    }

    glassesGroup.visible = data.aksesuar_stili === 1;
    const gScale = 0.88 + (data.gozluk_stili / 100) * 0.24;
    glassesGroup.scale.set(gScale, gScale, 1);
    headband.visible = data.aksesuar_stili === 2;
    leftArm.wristband.visible = data.aksesuar_stili === 3;
    rightArm.wristband.visible = data.aksesuar_stili === 3;

    if (data.raket_stili !== currentRacketStyle) {
      currentRacketStyle = data.raket_stili;
      rightArm.elbow.remove(racketGroup);
      racketGroup = buildRacketAssembly(tex, currentRacketStyle, trackGeo, trackMat);
      racketGroup.position.set(0, -0.27, 0.05);
      racketGroup.rotation.set(-0.62, 0.25, -0.12);
      rightArm.elbow.add(racketGroup);
    }
  };

  applyAppearance(initial);

  const resetLimbs = () => {
    hips.position.y = 0.92;
    torso.rotation.set(0, 0, 0);
    headPivot.rotation.set(0, 0, 0);
    leftArm.shoulder.rotation.set(0, 0, -0.14);
    leftArm.elbow.rotation.set(-0.18, 0, 0);
    rightArm.shoulder.rotation.set(0, 0, 0.14);
    rightArm.elbow.rotation.set(-0.22, 0, 0);
    leftLeg.hip.rotation.set(0, 0, 0.03);
    leftLeg.knee.rotation.set(0, 0, 0);
    rightLeg.hip.rotation.set(0, 0, -0.03);
    rightLeg.knee.rotation.set(0, 0, 0);
  };

  const setPoseIdle = (time: number, readyStance = false) => {
    resetLimbs();
    const breath = Math.sin(time * 2.1);
    if (readyStance) {
      hips.position.y = 0.88 + breath * 0.008;
      torso.rotation.x = 0.2;
      headPivot.rotation.x = -0.14;
      leftLeg.hip.rotation.set(-0.2, 0, 0.12);
      leftLeg.knee.rotation.set(0.3, 0, 0);
      rightLeg.hip.rotation.set(-0.2, 0, -0.12);
      rightLeg.knee.rotation.set(0.3, 0, 0);

      // Right arm out holding racket ready to strike (matches Reference 2!)
      rightArm.shoulder.rotation.set(-0.48, -0.18, 0.34);
      rightArm.elbow.rotation.set(-0.88, 0.15, 0);
      // Left arm poised naturally forward
      leftArm.shoulder.rotation.set(-0.42, 0.18, -0.22);
      leftArm.elbow.rotation.set(-0.92, -0.15, 0);
    } else {
      hips.position.y = 0.92 + breath * 0.005;
      torso.rotation.y = Math.sin(time * 0.65) * 0.025;
      // Natural relaxed A-pose stance (matches Reference 4!)
      leftArm.shoulder.rotation.set(0.03, 0, -0.18);
      leftArm.elbow.rotation.set(-0.16, 0, 0);
      rightArm.shoulder.rotation.set(-0.06, 0, 0.2);
      rightArm.elbow.rotation.set(-0.28, 0, 0);
    }
  };

  const setPoseWalk = (phase: number, speedRatio: number) => {
    resetLimbs();
    const s = Math.sin(phase) * Math.min(1, speedRatio);
    const c = Math.cos(phase) * Math.min(1, speedRatio);
    hips.position.y = 0.9 + Math.abs(c) * 0.022;
    torso.rotation.x = 0.12;
    torso.rotation.y = -s * 0.09;
    headPivot.rotation.x = -0.08;

    leftLeg.hip.rotation.x = s * 0.42;
    leftLeg.knee.rotation.x = Math.max(0, -s * 0.5);
    rightLeg.hip.rotation.x = -s * 0.42;
    rightLeg.knee.rotation.x = Math.max(0, s * 0.5);

    leftArm.shoulder.rotation.set(-s * 0.32, 0, -0.16);
    leftArm.elbow.rotation.x = -0.4;
    rightArm.shoulder.rotation.set(s * 0.22 - 0.28, 0, 0.22);
    rightArm.elbow.rotation.x = -0.55;
  };

  const setPoseBendPickup = (amount: number, reachY: number) => {
    resetLimbs();
    const a = THREE.MathUtils.clamp(amount, 0, 1);
    hips.position.y = THREE.MathUtils.lerp(0.88, 0.62, a);
    torso.rotation.x = THREE.MathUtils.lerp(0.2, 0.86, a);
    headPivot.rotation.x = THREE.MathUtils.lerp(-0.1, -0.66, a);

    leftLeg.hip.rotation.x = -0.52 * a;
    leftLeg.knee.rotation.x = 0.9 * a;
    rightLeg.hip.rotation.x = -0.4 * a;
    rightLeg.knee.rotation.x = 0.7 * a;

    leftArm.shoulder.rotation.set(-0.92 * a - reachY * 0.1, 0, -0.14);
    leftArm.elbow.rotation.set(-0.14 * a, 0, 0);

    rightArm.shoulder.rotation.set(-0.42 * a, 0, 0.25);
    rightArm.elbow.rotation.set(-0.92, 0, 0);
  };

  const setPoseSwing = (swingAmount: number, forehand: boolean) => {
    const k = THREE.MathUtils.clamp(swingAmount, 0, 1);
    const wave = Math.sin(k * Math.PI);
    torso.rotation.y = (forehand ? 1 : -1) * (wave * 0.36 - 0.1);
    rightArm.shoulder.rotation.set(-0.62 - wave * 0.42, forehand ? -0.3 + wave * 0.85 : 0.3 - wave * 0.85, 0.36);
    rightArm.elbow.rotation.set(-0.82 + wave * 0.32, 0, 0);
  };

  return {
    root,
    hips,
    torso,
    headPivot,
    leftShoulder: leftArm.shoulder,
    rightShoulder: rightArm.shoulder,
    leftElbow: leftArm.elbow,
    rightElbow: rightArm.elbow,
    leftHip: leftLeg.hip,
    rightHip: rightLeg.hip,
    leftKnee: leftLeg.knee,
    rightKnee: rightLeg.knee,
    racketGroup,
    shadowDisc,
    applyAppearance,
    setPoseIdle,
    setPoseWalk,
    setPoseBendPickup,
    setPoseSwing,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

export function opponentToCharacterData(opp: OpponentProfile): CharacterData {
  return {
    sac_stili: opp.hairStyle,
    sac_rengi: opp.hairHex,
    sac_uzunlugu: 42,
    yuz_sekli: opp.id === 'kerem' ? 1 : 0,
    sakal_stili: opp.id === 'deniz' ? 1 : 0,
    sakal_yogunlugu: opp.id === 'deniz' ? 20 : 0,
    ten_rengi: opp.skinHex,
    goz_rengi: opp.eyeHex,
    goz_buyuklugu: 50,
    kiyafet_stili: opp.id === 'kerem' ? 2 : 1,
    kiyafet_rengi: opp.shirtHex,
    aksesuar_stili: 0,
    gozluk_stili: 50,
    raket_stili: 0,
  };
}

/**
 * First-person foreground player racket + sculpted hand & forearm grip (matches References 2 & 3).
 */
export function buildFirstPersonRacket(
  tex: ProceduralTexturePack,
  styleIndex: number = 0,
  skinHex: string = '#c89474',
): { group: THREE.Group; racket: THREE.Group; setStyle: (s: number, skin: string) => void; dispose: () => void } {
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

  let racket = buildRacketAssembly(tex, styleIndex, trackGeo, trackMat);
  racket.rotation.set(0.16, -0.22, 0.44);
  racket.scale.setScalar(1.36);
  group.add(racket);

  // Warm slightly deeper skin tone under room lighting so foreground hand isn't pale
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: skinHex,
      roughness: 0.72,
      metalness: 0.01,
    }),
  );

  // Sculpted hand wrapping around walnut handle
  const handGroup = new THREE.Group();
  handGroup.position.set(0.05, -0.068, 0.022);
  handGroup.rotation.set(0.18, -0.2, 0.46);

  const palm = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.044, 14, 12)),
    skinMat,
  );
  palm.scale.set(1.15, 0.92, 0.72);
  palm.position.set(0.015, 0.002, 0.006);
  handGroup.add(palm);

  // Wrapped fingers along handle
  const fingerGeo = trackGeo(new THREE.CapsuleGeometry(0.0105, 0.044, 4, 8));
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(fingerGeo, skinMat);
    f.rotation.z = Math.PI / 2 - 0.12;
    f.position.set(-0.012, -0.016 * i + 0.008, 0.028);
    handGroup.add(f);
  }

  // Thumb resting along lower red rubber throat
  const thumb = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.012, 0.052, 5, 8)),
    skinMat,
  );
  thumb.rotation.z = 1.12;
  thumb.position.set(-0.026, 0.036, 0.026);
  handGroup.add(thumb);

  // Rounded wrist & forearm extending smoothly down-right off screen edge
  const forearm = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.036, 0.36, 8, 12)),
    skinMat,
  );
  forearm.rotation.z = -1.16;
  forearm.position.set(0.21, -0.072, 0.035);
  handGroup.add(forearm);

  group.add(handGroup);

  const setStyle = (s: number, skin: string) => {
    skinMat.color.set(skin);
    group.remove(racket);
    racket = buildRacketAssembly(tex, s, trackGeo, trackMat);
    racket.rotation.set(0.16, -0.22, 0.44);
    racket.scale.setScalar(1.36);
    group.add(racket);
  };

  return {
    group,
    racket,
    setStyle,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
