import * as THREE from 'three';
import {
  NET_HEIGHT,
  TABLE_HEIGHT,
  TABLE_LENGTH,
  TABLE_THICKNESS,
  TABLE_WIDTH,
} from './rules';
import type { ProceduralTexturePack } from './textures';

import type { GraphicsQuality, RoomLightingTheme } from './types';
import { ROOM_LIGHTING_THEMES } from './data';
import { getBladeConfig, getRubberConfig, type BladeId, type RubberId } from './equipmentConfig';
import type { DecorationStorageState, RugStyle } from './decorations';
import { buildBosphorusView, type BosphorusMood } from './bosphorusView';
import { buildBosphorusPier } from './bosphorusPier';
import {
  buildTabbyCatMesh,
  createCatBrain,
  type CatBrainInput,
} from './catController';
import { buildMemoryWallGallery } from './memoryWall3D';
import { buildDartboardProp } from './dartGame';
import { buildStoneSkipProp } from './stoneSkipGame';
import type { AtmospherePresetId, AtmosphereState } from './atmosphere';
import { createLightShaftsSystem } from './lightShafts';
import { createGlassRainLayer } from './exteriorAtmosphere';

export interface RoomBuildResult {
  group: THREE.Group;
  tableGroup: THREE.Group;
  netMesh: THREE.Mesh;
  turntableGroup: THREE.Group;
  turntableRingMesh: THREE.Mesh;
  lightShaftsGroup: THREE.Group;
  dustPoints: THREE.Points;
  shadowPlane: THREE.Mesh;
  drawerGroup?: THREE.Group;
  accentChairGroup?: THREE.Group;
  setDrawerOpen?: (amount: number) => void;
  setDrawerRacketsVisible?: (playerVis: boolean, oppVis: boolean) => void;
  setDrawerPlayerRacketStyle?: (styleIndex: number) => void;
  setDrawerEquipment?: (ownedBlades: BladeId[], equippedBlade: BladeId, equippedRubber: RubberId) => void;
  setSlidingDoorOpen?: (open: boolean) => void;
  getSlidingDoorOpenAmount?: () => number;
  getFerryWorldState?: () => { x: number; y: number; z: number; progress: number; visibleFromPier: boolean };
  triggerPierTeaSip?: () => void;
  updateCat?: (input: CatBrainInput, elapsed: number) => { batImpulse?: { dx: number; dz: number } };
  triggerCatPet?: () => { x: number; y: number; z: number } | null;
  getCatPosition?: () => { x: number; y: number; z: number };
  setMemoryWallPhoto?: (slot: number, dataUrl: string | null) => void;
  dartboard?: {
    throwAnimatedDart: (nx: number, ny: number) => void;
    clearPinnedDarts: () => void;
    setAimVisible: (visible: boolean, nx?: number, ny?: number) => void;
  };
  stoneSkip?: {
    launchThrow: (
      power01: number,
      angleQuality01: number,
      onBounce: (x: number, y: number, z: number, skipIndex: number) => void,
      onFinish: (skips: number, distanceM: number) => void,
    ) => void;
  };
  applyTableCustomDesign?: (opts: {
    rimColor: string;
    monogram: string;
    emblem: 'none' | 'anchor' | 'star' | 'crown';
  }) => void;
  applyDecorations?: (state: DecorationStorageState) => void;
  updateWallClock?: (date: Date) => void;
  update?: (
    dt: number,
    elapsed: number,
    opts?: {
      mood?: BosphorusMood;
      raining?: boolean;
      cityLightOverride?: number;
      morningMist?: number;
      cityReflection?: number;
      sunShimmer?: number;
      moonFactor?: number;
      lightningFlash?: number;
    },
  ) => void;
  updateLightShafts?: (
    atm: AtmosphereState,
    presetId: AtmospherePresetId | undefined,
    elapsed: number,
    dustOffsetY: number,
    dustCount: number,
  ) => void;
  setQuality?: (quality: GraphicsQuality, isSoftwareGl: boolean) => void;
  lightingRefs?: {
    downlightMat: THREE.MeshStandardMaterial;
    lampShadeMat: THREE.MeshStandardMaterial;
    sideboardLampShadeMat: THREE.MeshStandardMaterial;
    windowGlassMat: THREE.MeshStandardMaterial;
    shaftMat?: THREE.MeshBasicMaterial;
    dustMat: THREE.PointsMaterial;
  };
  applyTheme: (theme: RoomLightingTheme) => void;
  dispose: () => void;
}

export const MAX_DUST = 68;

/** Freeze transform matrix for static architecture/decor for lower CPU overhead */
function freezeStatic(obj: THREE.Object3D): void {
  obj.updateMatrix();
  obj.matrixAutoUpdate = false;
}

export function buildModernRoom(
  tex: ProceduralTexturePack,
  dustCount: number = 44,
  showLightShafts: boolean = true,
): RoomBuildResult {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const extraTextures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    extraTextures.push(t);
    return t;
  };

  // Shared high-detail PBR materials (Modern Istanbul Yali palette)
  const parquetMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.parquetMap,
      bumpMap: tex.parquetBump,
      bumpScale: 0.022,
      roughnessMap: tex.parquetRough,
      roughness: 0.48,
      metalness: 0.03,
      envMapIntensity: 0.92,
    }),
  );

  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.plasterMap,
      bumpMap: tex.plasterBump,
      bumpScale: 0.007,
      roughnessMap: tex.plasterRough,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );

  const ceilingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6dfd3,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );

  const trimWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xebe5db,
      roughness: 0.42,
      metalness: 0.0,
    }),
  );

  const woodSlatMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.woodSlatMap,
      bumpMap: tex.woodSlatBump,
      bumpScale: 0.01,
      roughness: 0.5,
      metalness: 0.03,
    }),
  );

  const walnutMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.walnutWoodMap,
      bumpMap: tex.woodSlatBump,
      bumpScale: 0.008,
      roughness: 0.44,
      metalness: 0.04,
      envMapIntensity: 0.84,
    }),
  );

  const darkWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c3b22,
      map: tex.walnutWoodMap,
      bumpMap: tex.woodSlatBump,
      bumpScale: 0.008,
      roughness: 0.46,
      metalness: 0.04,
    }),
  );

  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x16191e,
      roughness: 0.28,
      metalness: 0.84,
      envMapIntensity: 1.15,
    }),
  );

  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd8b15e,
      roughness: 0.24,
      metalness: 0.88,
      envMapIntensity: 1.35,
    }),
  );

  const windowGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xddecf8,
      transparent: true,
      opacity: 0.068,
      roughness: 0.055,
      metalness: 0.08,
      reflectivity: 0.85,
      clearcoat: 0.65,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.55,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const rugMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      bumpMap: tex.fabricBump,
      bumpScale: 0.006,
      roughness: 0.98,
      metalness: 0.0,
      envMapIntensity: 0.22,
    }),
  );

  const plantPotMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc2b9aa,
      bumpMap: tex.plasterBump,
      bumpScale: 0.005,
      roughness: 0.84,
      metalness: 0.0,
    }),
  );

  const stemMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5b4834,
      roughness: 0.86,
      metalness: 0.0,
    }),
  );

  const contactShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: tex.shadowDisc,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
  );

  const addContactShadow = (
    parent: THREE.Object3D,
    x: number,
    z: number,
    sx: number,
    sz: number,
    y = 0.009,
  ) => {
    const s = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(sx, sz)), contactShadowMat);
    s.rotation.x = -Math.PI / 2;
    s.position.set(x, y, z);
    freezeStatic(s);
    parent.add(s);
  };

  // Room dimensions
  const roomW = 8.4; // -4.2 to +4.2
  const roomD = 12.0; // -5.8 to +6.2
  const roomH = 3.15;
  const centerZ = 0.2;

  // Floor (y = 0)
  const floorGeo = trackGeo(new THREE.PlaneGeometry(roomW, roomD));
  const floorMesh = new THREE.Mesh(floorGeo, parquetMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(0, 0, centerZ);
  floorMesh.receiveShadow = true;
  freezeStatic(floorMesh);
  group.add(floorMesh);

  // Ceiling (y = roomH)
  const ceilMesh = new THREE.Mesh(floorGeo, ceilingMat);
  ceilMesh.rotation.x = Math.PI / 2;
  ceilMesh.position.set(0, roomH, centerZ);
  freezeStatic(ceilMesh);
  group.add(ceilMesh);

  // Crown molding (kartonpiyer) around ceiling perimeter
  const crownGeoBack = trackGeo(new THREE.BoxGeometry(roomW, 0.075, 0.075));
  const crownBack = new THREE.Mesh(crownGeoBack, trimWhiteMat);
  crownBack.position.set(0, roomH - 0.038, -5.77);
  freezeStatic(crownBack);
  group.add(crownBack);

  const crownSideGeo = trackGeo(new THREE.BoxGeometry(0.075, 0.075, roomD));
  for (const sx of [-4.17, 4.17]) {
    const cs = new THREE.Mesh(crownSideGeo, trimWhiteMat);
    cs.position.set(sx, roomH - 0.038, centerZ);
    freezeStatic(cs);
    group.add(cs);
  }

  // Recessed ceiling downlights (2-part architectural bezel + warm emissive lens)
  const downlightBezelGeo = trackGeo(new THREE.RingGeometry(0.056, 0.082, 20));
  const downlightGeo = trackGeo(new THREE.CylinderGeometry(0.056, 0.056, 0.014, 18));
  const downlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff8eb,
      emissive: 0xffe0ad,
      emissiveIntensity: 1.05,
      roughness: 0.25,
    }),
  );
  for (const [lx, lz] of [
    [-1.55, -1.6],
    [1.55, -1.6],
    [-1.55, 1.3],
    [1.55, 1.3],
    [0, -4.0],
    [2.35, -3.95],
  ]) {
    const bezel = new THREE.Mesh(downlightBezelGeo, trimWhiteMat);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(lx, roomH - 0.004, lz);
    freezeStatic(bezel);
    group.add(bezel);

    const dl = new THREE.Mesh(downlightGeo, downlightMat);
    dl.position.set(lx, roomH - 0.008, lz);
    freezeStatic(dl);
    group.add(dl);
  }

  // Front wall behind player (clears editor camera at z = 5.48)
  const frontWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(roomW, roomH, 0.16)),
    wallMat,
  );
  frontWall.position.set(0, roomH / 2, 6.28);
  freezeStatic(frontWall);
  group.add(frontWall);

  // Anı Duvarı: 4 framed gallery slots mounted on front wall facing -Z
  const memoryWall = buildMemoryWallGallery();
  group.add(memoryWall.group);

  // 301 Dartboard mounted on right-front bare wall (between wardrobe z=4.62 and front wall z=6.28)
  const dartboard = buildDartboardProp();
  group.add(dartboard.group);

  // Bosphorus flat-stone skipping bowl & water ripple pool on outer pier edge
  const stoneSkip = buildStoneSkipProp();
  group.add(stoneSkip.group);

  // =========================================================================
  // PANORAMIC FLOOR-TO-CEILING BLACK ALUMINUM CURTAIN WALLS (LEFT + BACK)
  // =========================================================================
  const leftX = -4.2;
  const backZ = -5.8;
  const glassSplitZ = 4.4; // solid wall return behind front-left corner from z=4.4..6.2
  const winBottom = 0.08;
  const winTop = roomH - 0.09;
  const winH = winTop - winBottom;
  const transomY = 2.18;

  // Solid front-left wall return (z = 4.4..6.2)
  const leftFrontReturn = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, roomH, 1.88)),
    wallMat,
  );
  leftFrontReturn.position.set(leftX - 0.12, roomH / 2, 5.34);
  leftFrontReturn.receiveShadow = true;
  freezeStatic(leftFrontReturn);
  group.add(leftFrontReturn);

  const leftFrontBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.032, 0.12, 1.88)),
    trimWhiteMat,
  );
  leftFrontBase.position.set(leftX + 0.016, 0.06, 5.34);
  freezeStatic(leftFrontBase);
  group.add(leftFrontBase);

  // Left panoramic curtain wall (z = -5.8 .. +4.4)
  const leftSpan = glassSplitZ - backZ; // 10.2m
  const leftMidZ = (glassSplitZ + backZ) / 2;

  const leftSillTrack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.085, winBottom, leftSpan)),
    darkMetalMat,
  );
  leftSillTrack.position.set(leftX - 0.03, winBottom / 2, leftMidZ);
  leftSillTrack.receiveShadow = true;
  freezeStatic(leftSillTrack);
  group.add(leftSillTrack);

  const leftTopTrack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.09, roomH - winTop, leftSpan)),
    darkMetalMat,
  );
  leftTopTrack.position.set(leftX - 0.03, winTop + (roomH - winTop) / 2, leftMidZ);
  freezeStatic(leftTopTrack);
  group.add(leftTopTrack);

  // Left panoramic curtain wall split around Bay 3 (z = -0.7 .. +1.0) for the sliding pier door
  const doorMinZ = -0.7;
  const doorMaxZ = 1.0;
  const doorWidth = doorMaxZ - doorMinZ; // 1.7m
  const northLen = doorMinZ - backZ; // 5.1m
  const southLen = glassSplitZ - doorMaxZ; // 3.4m
  const northMidZ = (backZ + doorMinZ) / 2;
  const southMidZ = (doorMaxZ + glassSplitZ) / 2;

  const leftHorizTransomNorth = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.075, 0.048, northLen)),
    darkMetalMat,
  );
  leftHorizTransomNorth.position.set(leftX - 0.03, transomY, northMidZ);
  leftHorizTransomNorth.castShadow = true;
  freezeStatic(leftHorizTransomNorth);
  group.add(leftHorizTransomNorth);

  const leftHorizTransomSouth = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.075, 0.048, southLen)),
    darkMetalMat,
  );
  leftHorizTransomSouth.position.set(leftX - 0.03, transomY, southMidZ);
  leftHorizTransomSouth.castShadow = true;
  freezeStatic(leftHorizTransomSouth);
  group.add(leftHorizTransomSouth);

  const leftMullionGeo = trackGeo(new THREE.BoxGeometry(0.078, winH, 0.056));
  for (let i = 0; i <= 6; i++) {
    const mz = THREE.MathUtils.lerp(backZ + 0.03, glassSplitZ - 0.03, i / 6);
    const mullion = new THREE.Mesh(leftMullionGeo, darkMetalMat);
    mullion.position.set(leftX - 0.03, winBottom + winH / 2, mz);
    mullion.castShadow = true;
    freezeStatic(mullion);
    group.add(mullion);
  }

  const leftGlassNorth = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(northLen, winH)),
    windowGlassMat,
  );
  leftGlassNorth.rotation.y = Math.PI / 2;
  leftGlassNorth.position.set(leftX - 0.03, winBottom + winH / 2, northMidZ);
  leftGlassNorth.renderOrder = 2;
  freezeStatic(leftGlassNorth);
  group.add(leftGlassNorth);

  const leftGlassSouth = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(southLen, winH)),
    windowGlassMat,
  );
  leftGlassSouth.rotation.y = Math.PI / 2;
  leftGlassSouth.position.set(leftX - 0.03, winBottom + winH / 2, southMidZ);
  leftGlassSouth.renderOrder = 2;
  freezeStatic(leftGlassSouth);
  group.add(leftGlassSouth);

  // Sliding glass door panel in Bay 3 (slides north along z toward Bay 2)
  const slidingDoorGroup = new THREE.Group();
  slidingDoorGroup.name = 'slidingGlassDoor';
  const doorClosedZ = (doorMinZ + doorMaxZ) / 2; // 0.15
  const doorOpenZ = doorClosedZ - 1.56;
  slidingDoorGroup.position.set(leftX + 0.02, winBottom + winH / 2, doorClosedZ);

  const dFrameVGeo = trackGeo(new THREE.BoxGeometry(0.055, winH, 0.068));
  const dFrameHGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.068, doorWidth));
  const dLeftStile = new THREE.Mesh(dFrameVGeo, darkMetalMat);
  dLeftStile.position.set(0, 0, -doorWidth / 2 + 0.034);
  const dRightStile = new THREE.Mesh(dFrameVGeo, darkMetalMat);
  dRightStile.position.set(0, 0, doorWidth / 2 - 0.034);
  const dTopRail = new THREE.Mesh(dFrameHGeo, darkMetalMat);
  dTopRail.position.set(0, winH / 2 - 0.034, 0);
  const dBotRail = new THREE.Mesh(dFrameHGeo, darkMetalMat);
  dBotRail.position.set(0, -winH / 2 + 0.034, 0);

  const dPane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(doorWidth - 0.1, winH - 0.1)),
    windowGlassMat,
  );
  dPane.rotation.y = Math.PI / 2;
  dPane.renderOrder = 3;

  const doorHandleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#c4cdd6', roughness: 0.25, metalness: 0.88 }),
  );
  const handleGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.42, 10));
  const handleIn = new THREE.Mesh(handleGeo, doorHandleMat);
  handleIn.position.set(0.052, -0.22, doorWidth / 2 - 0.14);
  const handleOut = new THREE.Mesh(handleGeo, doorHandleMat);
  handleOut.position.set(-0.052, -0.22, doorWidth / 2 - 0.14);

  const glassRain = createGlassRainLayer(doorWidth - 0.1, winH - 0.1);
  glassRain.mesh.position.set(-0.008, 0, 0);
  glassRain.mesh.rotation.y = Math.PI / 2;
  slidingDoorGroup.add(dLeftStile, dRightStile, dTopRail, dBotRail, dPane, glassRain.mesh, handleIn, handleOut);
  group.add(slidingDoorGroup);

  let slidingDoorTarget = 0; // 0 = closed, 1 = open
  let slidingDoorCurrent = 0;

  // Exterior walkable Bosphorus yalı pier outside Bay 3
  const bosphorusPier = buildBosphorusPier();
  group.add(bosphorusPier.group);

  // Cute low-poly tabby cat mascot (living room only)
  const catBrain = createCatBrain();
  const catVisual = buildTabbyCatMesh();
  catVisual.updateVisual(catBrain.snapshot, 0);
  group.add(catVisual.group);

  // Compact racket & table customization workbench right corner beside sideboard
  const workbench = new THREE.Group();
  workbench.name = 'customizationWorkbench';
  workbench.position.set(3.72, 0, -0.15);
  const wbMat = trackMat(new THREE.MeshStandardMaterial({ color: '#5c3c24', roughness: 0.52 }));
  const wbTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.045, 0.88)), wbMat);
  wbTop.position.y = 0.84;
  wbTop.castShadow = true;
  wbTop.receiveShadow = true;
  const wbLegGeo = trackGeo(new THREE.BoxGeometry(0.04, 0.82, 0.04));
  for (const [lx, lz] of [[-0.22, -0.36], [0.22, -0.36], [-0.22, 0.36], [0.22, 0.36]]) {
    const leg = new THREE.Mesh(wbLegGeo, darkMetalMat);
    leg.position.set(lx, 0.41, lz);
    workbench.add(leg);
  }
  const wbCuttingMat = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.4, 0.008, 0.62)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#1b5d5c', roughness: 0.86 })),
  );
  wbCuttingMat.position.y = 0.866;
  const wbRoll = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.14, 14)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.6 })),
  );
  wbRoll.rotation.x = Math.PI / 2;
  wbRoll.position.set(-0.08, 0.9, -0.16);
  const wbSwatchGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.012, 0.08));
  ['#2563eb', '#16a34a', '#9333ea', '#ec4899'].forEach((hex, idx) => {
    const sw = new THREE.Mesh(
      wbSwatchGeo,
      trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.45 })),
    );
    sw.position.set(0.11, 0.874, -0.18 + idx * 0.11);
    workbench.add(sw);
  });
  workbench.add(wbTop, wbCuttingMat, wbRoll);
  group.add(workbench);

  // Back panoramic curtain wall (x = -4.2 .. +4.2)
  const backSillTrack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(roomW, winBottom, 0.085)),
    darkMetalMat,
  );
  backSillTrack.position.set(0, winBottom / 2, backZ - 0.03);
  backSillTrack.receiveShadow = true;
  freezeStatic(backSillTrack);
  group.add(backSillTrack);

  const backTopTrack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(roomW, roomH - winTop, 0.09)),
    darkMetalMat,
  );
  backTopTrack.position.set(0, winTop + (roomH - winTop) / 2, backZ - 0.03);
  freezeStatic(backTopTrack);
  group.add(backTopTrack);

  const backHorizTransom = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(roomW, 0.048, 0.075)),
    darkMetalMat,
  );
  backHorizTransom.position.set(0, transomY, backZ - 0.03);
  backHorizTransom.castShadow = true;
  freezeStatic(backHorizTransom);
  group.add(backHorizTransom);

  const backMullionGeo = trackGeo(new THREE.BoxGeometry(0.056, winH, 0.078));
  for (const mx of [-4.17, -2.5, -0.84, 0.84, 2.5, 4.17]) {
    const mullion = new THREE.Mesh(backMullionGeo, darkMetalMat);
    mullion.position.set(mx, winBottom + winH / 2, backZ - 0.03);
    mullion.castShadow = true;
    freezeStatic(mullion);
    group.add(mullion);
  }

  const backGlassPane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(roomW, winH)),
    windowGlassMat,
  );
  backGlassPane.position.set(0, winBottom + winH / 2, backZ - 0.03);
  backGlassPane.renderOrder = 2;
  freezeStatic(backGlassPane);
  group.add(backGlassPane);

  // Exterior Istanbul Bosphorus Vista (Sky Dome, Water, Bridge, Hills, City Lights, Ferry)
  const bosphorus = buildBosphorusView();
  group.add(bosphorus.group);

  // Volumetric sliding-glass God Rays & overhead table lamp cone (ShaderMaterial, zero-GC)
  const lightShafts = createLightShaftsSystem();
  const lightShaftsGroup = lightShafts.group;
  if (!showLightShafts) {
    lightShafts.setQuality('Düşük', false);
  }
  group.add(lightShaftsGroup);

  // Right wall (x = +4.2) with recessed hallway doorway
  const rightX = 4.2;
  const rightBack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, roomH, 5.6)),
    wallMat,
  );
  rightBack.position.set(rightX + 0.12, roomH / 2, -3.0);
  rightBack.receiveShadow = true;
  freezeStatic(rightBack);
  group.add(rightBack);

  const rightFront = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, roomH, 3.6)),
    wallMat,
  );
  rightFront.position.set(rightX + 0.12, roomH / 2, 3.0);
  freezeStatic(rightFront);
  group.add(rightFront);

  const doorHeader = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, 0.85, 1.4)),
    wallMat,
  );
  doorHeader.position.set(rightX + 0.12, roomH - 0.425, 0.5);
  freezeStatic(doorHeader);
  group.add(doorHeader);

  const hallBack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.14, roomH, 2.2)),
    wallMat,
  );
  hallBack.position.set(rightX + 1.35, roomH / 2, 0.5);
  freezeStatic(hallBack);
  group.add(hallBack);

  const doorLeaf = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.055, 2.22, 0.94)),
    trimWhiteMat,
  );
  doorLeaf.position.set(rightX + 1.24, 1.11, 0.5);
  freezeStatic(doorLeaf);
  group.add(doorLeaf);

  const hallFloor = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.4, 2.2)),
    parquetMat,
  );
  hallFloor.rotation.x = -Math.PI / 2;
  hallFloor.position.set(rightX + 0.65, 0.002, 0.5);
  freezeStatic(hallFloor);
  group.add(hallFloor);

  const rBaseBack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.032, 0.12, 5.6)),
    trimWhiteMat,
  );
  rBaseBack.position.set(rightX - 0.016, 0.06, -3.0);
  freezeStatic(rBaseBack);
  group.add(rBaseBack);

  const rBaseFront = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.032, 0.12, 3.6)),
    trimWhiteMat,
  );
  rBaseFront.position.set(rightX - 0.016, 0.06, 3.0);
  freezeStatic(rBaseFront);
  group.add(rBaseFront);

  // =========================================================================
  // INSTANCED VERTICAL OAK SLAT DIVIDER (1 draw call for all 13 slats!)
  // =========================================================================
  const slatCount = 13;
  const slatGeo = trackGeo(new THREE.BoxGeometry(0.048, roomH, 0.1));
  const slatInstanced = new THREE.InstancedMesh(slatGeo, woodSlatMat, slatCount);
  slatInstanced.castShadow = true;
  slatInstanced.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < slatCount; i++) {
    dummy.position.set(1.58 + i * 0.2, roomH / 2, -2.55);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    slatInstanced.setMatrixAt(i, dummy.matrix);
  }
  slatInstanced.instanceMatrix.needsUpdate = true;
  slatInstanced.computeBoundingSphere();
  freezeStatic(slatInstanced);
  group.add(slatInstanced);

  const slatTopRail = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.65, 0.08, 0.125)),
    woodSlatMat,
  );
  slatTopRail.position.set(2.76, roomH - 0.04, -2.55);
  freezeStatic(slatTopRail);
  group.add(slatTopRail);

  // =========================================================================
  // REAR LOUNGE FURNITURE (TV Console, Bookshelf with Instanced Books, Sofa, Lamp)
  // =========================================================================
  const rug = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.4, 0.016, 2.3)),
    rugMat,
  );
  rug.position.set(0.15, 0.008, -4.55);
  rug.receiveShadow = true;
  freezeStatic(rug);
  group.add(rug);

  const tvConsole = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.95, 0.44, 0.42)),
    walnutMat,
  );
  tvConsole.position.set(0, 0.35, -5.5);
  tvConsole.castShadow = true;
  tvConsole.receiveShadow = true;
  freezeStatic(tvConsole);
  group.add(tvConsole);
  addContactShadow(group, 0, -5.5, 2.25, 0.72);
  for (const lx of [-0.84, 0.84]) {
    for (const lz of [-0.15, 0.15]) {
      const leg = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.02, 0.014, 0.14, 8)),
        darkMetalMat,
      );
      leg.position.set(lx, 0.07, -5.5 + lz);
      freezeStatic(leg);
      group.add(leg);
    }
  }

  // Architectural metal mounting posts anchoring TV + Trophy Shelf in front of panoramic glass
  const mountPostGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.014, roomH - 0.56, 10));
  for (const px of [-0.74, 0.74]) {
    const mp = new THREE.Mesh(mountPostGeo, darkMetalMat);
    mp.position.set(px, 0.56 + (roomH - 0.56) / 2, -5.66);
    freezeStatic(mp);
    group.add(mp);
  }
  const tvPedestalNeck = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.14, 0.34, 0.05)),
    darkMetalMat,
  );
  tvPedestalNeck.position.set(0, 0.72, -5.6);
  freezeStatic(tvPedestalNeck);
  group.add(tvPedestalNeck);

  const tvFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.42, 0.8, 0.048)),
    trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x0b0e12,
        roughness: 0.14,
        metalness: 0.42,
        clearcoat: 0.68,
        clearcoatRoughness: 0.18,
      }),
    ),
  );
  tvFrame.position.set(0, 1.12, -5.63);
  freezeStatic(tvFrame);
  group.add(tvFrame);

  const tvScreenMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.33, 0.72)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: tex.tvScreenMap,
        toneMapped: false,
      }),
    ),
  );
  tvScreenMesh.position.set(0, 1.12, -5.603);
  freezeStatic(tvScreenMesh);
  group.add(tvScreenMesh);

  // Framed architectural wall art placed on solid right wall above sideboard + front-left solid return
  const rightArtFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.036, 0.92, 0.72)),
    walnutMat,
  );
  rightArtFrame.position.set(rightX - 0.018, 1.68, -1.45);
  freezeStatic(rightArtFrame);
  group.add(rightArtFrame);
  const rightArtPrint = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.62, 0.82)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.artFrameMap,
        color: 0xf6f0e8,
        roughness: 0.84,
      }),
    ),
  );
  rightArtPrint.rotation.y = -Math.PI / 2;
  rightArtPrint.position.set(rightX - 0.04, 1.68, -1.45);
  freezeStatic(rightArtPrint);
  group.add(rightArtPrint);

  const frontLeftArtFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.036, 0.96, 0.74)),
    walnutMat,
  );
  frontLeftArtFrame.position.set(leftX + 0.018, 1.65, 5.28);
  freezeStatic(frontLeftArtFrame);
  group.add(frontLeftArtFrame);
  const frontLeftArtPrint = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.64, 0.86)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.artFrameMap,
        color: 0xffffff,
        roughness: 0.84,
      }),
    ),
  );
  frontLeftArtPrint.rotation.y = Math.PI / 2;
  frontLeftArtPrint.position.set(leftX + 0.04, 1.65, 5.28);
  freezeStatic(frontLeftArtPrint);
  group.add(frontLeftArtPrint);

  // Bookshelf rear-left with InstancedMesh books (1 draw call for all books!)
  const shelfGroup = new THREE.Group();
  shelfGroup.position.set(-2.35, 0, -5.52);
  addContactShadow(group, -2.35, -5.52, 1.38, 0.56);
  for (const px of [-0.56, 0.56]) {
    for (const pz of [-0.16, 0.16]) {
      const post = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.032, 2.08, 0.032)),
        darkMetalMat,
      );
      post.position.set(px, 1.04, pz);
      freezeStatic(post);
      shelfGroup.add(post);
    }
  }
  for (let s = 0; s < 5; s++) {
    const sy = 0.28 + s * 0.41;
    const plank = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.14, 0.028, 0.34)),
      darkWoodMat,
    );
    plank.position.set(0, sy, 0);
    freezeStatic(plank);
    shelfGroup.add(plank);
  }
  const bookCount = 16;
  const bookGeo = trackGeo(new THREE.BoxGeometry(0.052, 0.21, 0.18));
  const bookMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84 }));
  const booksInstanced = new THREE.InstancedMesh(bookGeo, bookMat, bookCount);
  const bookColors = [0x8b6e52, 0x4b5d6c, 0xcabfae, 0x5c6f52, 0x9b5a4a, 0x3b424c];
  const colorObj = new THREE.Color();
  let bIdx = 0;
  for (let s = 1; s <= 3; s++) {
    const sy = 0.28 + s * 0.41;
    const countOnShelf = s === 2 ? 6 : 5;
    for (let b = 0; b < countOnShelf && bIdx < bookCount; b++) {
      const bh = 0.85 + ((s + b) % 3) * 0.16;
      const bw = 0.78 + ((s * 3 + b) % 3) * 0.24;
      dummy.position.set(-0.36 + b * 0.075 + (s === 3 ? 0.12 : 0), sy + 0.014 + (0.21 * bh) / 2, 0);
      dummy.rotation.set(0, 0, b === countOnShelf - 1 && s === 1 ? -0.14 : 0);
      dummy.scale.set(bw, bh, 1);
      dummy.updateMatrix();
      booksInstanced.setMatrixAt(bIdx, dummy.matrix);
      colorObj.setHex(bookColors[(s * 2 + b) % bookColors.length]);
      booksInstanced.setColorAt(bIdx, colorObj);
      bIdx++;
    }
  }
  booksInstanced.instanceMatrix.needsUpdate = true;
  if (booksInstanced.instanceColor) booksInstanced.instanceColor.needsUpdate = true;
  booksInstanced.computeBoundingSphere();
  freezeStatic(booksInstanced);
  shelfGroup.add(booksInstanced);
  freezeStatic(shelfGroup);
  group.add(shelfGroup);

  // Cream woven 3-seater sofa & walnut coffee table overlooking the Bosphorus
  const sofaFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.96, 0.16, 1.88)),
    walnutMat,
  );
  sofaFrame.position.set(2.35, 0.15, -4.4);
  sofaFrame.castShadow = true;
  freezeStatic(sofaFrame);
  group.add(sofaFrame);

  for (const sx of [1.94, 2.74]) {
    for (const sz of [-5.24, -3.56]) {
      const sLeg = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.018, 0.013, 0.12, 8)),
        walnutMat,
      );
      sLeg.position.set(sx, 0.06, sz);
      freezeStatic(sLeg);
      group.add(sLeg);
    }
  }

  const cushionMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe3dcd0,
      bumpMap: tex.fabricBump,
      bumpScale: 0.009,
      roughnessMap: tex.fabricRough,
      roughness: 0.88,
      metalness: 0.0,
      sheen: 0.44,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color(0xf4eee4),
    }),
  );
  const pillowMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xcabaa3,
      bumpMap: tex.fabricBump,
      bumpScale: 0.008,
      roughnessMap: tex.fabricRough,
      roughness: 0.9,
      sheen: 0.46,
      sheenRoughness: 0.7,
      sheenColor: new THREE.Color(0xe6dac7),
    }),
  );
  const pillowAccentMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x3b4d5e,
      bumpMap: tex.fabricBump,
      bumpScale: 0.008,
      roughnessMap: tex.fabricRough,
      roughness: 0.9,
      sheen: 0.56,
      sheenRoughness: 0.64,
      sheenColor: new THREE.Color(0x6f879d),
    }),
  );

  // Sculpted sofa armrests
  for (const armZ of [-5.27, -3.53]) {
    const arm = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.9, 0.44, 0.14)),
      cushionMat,
    );
    arm.position.set(2.34, 0.41, armZ);
    arm.castShadow = true;
    arm.receiveShadow = true;
    freezeStatic(arm);
    group.add(arm);
  }

  for (let i = 0; i < 3; i++) {
    const cz = -4.98 + i * 0.58;
    const seat = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.11, 0.6, 6, 14)),
      cushionMat,
    );
    seat.rotation.z = Math.PI / 2;
    seat.scale.set(0.92, 1, 2.32);
    seat.position.set(2.26, 0.34, cz);
    seat.castShadow = true;
    seat.receiveShadow = true;
    freezeStatic(seat);
    group.add(seat);

    const back = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.11, 0.42, 6, 12)),
      cushionMat,
    );
    back.scale.set(0.85, 1, 2.32);
    back.rotation.z = -0.14;
    back.position.set(2.7, 0.66, cz);
    back.castShadow = true;
    freezeStatic(back);
    group.add(back);
  }

  for (const [pz, mat, ry] of [
    [-4.96, pillowMat, 0.25],
    [-3.82, pillowAccentMat, -0.22],
  ] as const) {
    const pillow = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.17, 12, 10)), mat);
    pillow.scale.set(0.46, 0.92, 1.05);
    pillow.position.set(2.49, 0.55, pz);
    pillow.rotation.set(0.14, ry, -0.32);
    freezeStatic(pillow);
    group.add(pillow);
  }
  addContactShadow(group, 2.35, -4.4, 1.28, 2.08);

  const coffeeTable = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.92, 0.04, 0.56)),
    walnutMat,
  );
  coffeeTable.position.set(0.68, 0.36, -4.45);
  coffeeTable.castShadow = true;
  coffeeTable.receiveShadow = true;
  freezeStatic(coffeeTable);
  group.add(coffeeTable);
  for (const cx of [-0.36, 0.36]) {
    for (const cz of [-0.2, 0.2]) {
      const leg = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.016, 0.014, 0.36, 6)),
        darkMetalMat,
      );
      leg.position.set(0.68 + cx, 0.18, -4.45 + cz);
      freezeStatic(leg);
      group.add(leg);
    }
  }
  addContactShadow(group, 0.68, -4.45, 1.16, 0.78);

  // Pullable cream woven accent chair (used by Player during intro cutscene)
  const accentChairGroup = new THREE.Group();
  accentChairGroup.name = 'accentChair';
  accentChairGroup.position.set(1.02, 0, -3.42);
  accentChairGroup.rotation.y = Math.atan2(2.24 - 1.02, -4.35 - -3.42);
  const chairSeat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.5, 0.065, 0.48)), cushionMat);
  chairSeat.position.y = 0.44;
  chairSeat.castShadow = true;
  chairSeat.receiveShadow = true;
  accentChairGroup.add(chairSeat);
  const chairPad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 0.04, 0.42)), cushionMat);
  chairPad.position.y = 0.48;
  accentChairGroup.add(chairPad);
  const chairBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 0.36, 0.07)), cushionMat);
  chairBack.position.set(0, 0.67, -0.2);
  chairBack.rotation.x = -0.12;
  chairBack.castShadow = true;
  accentChairGroup.add(chairBack);
  for (const ax of [-0.22, 0.22]) {
    const cArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.18, 0.38)), cushionMat);
    cArm.position.set(ax, 0.55, -0.02);
    cArm.castShadow = true;
    accentChairGroup.add(cArm);
  }
  for (const lx of [-0.19, 0.19]) {
    for (const lz of [-0.18, 0.18]) {
      const cLeg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.019, 0.014, 0.42, 8)), walnutMat);
      cLeg.position.set(lx, 0.21, lz);
      cLeg.castShadow = true;
      accentChairGroup.add(cLeg);
    }
  }
  addContactShadow(accentChairGroup, 0, 0, 0.72, 0.72, 0.01);
  group.add(accentChairGroup);

  // Sideboard cabinet with animated sliding drawer (komodin) along right wall
  const sideboardGroup = new THREE.Group();
  sideboardGroup.name = 'racketSideboard';
  sideboardGroup.position.set(3.84, 0, -1.45);
  addContactShadow(group, 3.84, -1.45, 0.88, 1.18);

  const cabinetBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.72, 0.96)), walnutMat);
  cabinetBody.position.set(0, 0.42, 0);
  cabinetBody.castShadow = true;
  cabinetBody.receiveShadow = true;
  freezeStatic(cabinetBody);
  sideboardGroup.add(cabinetBody);
  const cabinetTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.6, 0.04, 1.02)), walnutMat);
  cabinetTop.position.set(0, 0.79, 0);
  cabinetTop.receiveShadow = true;
  freezeStatic(cabinetTop);
  sideboardGroup.add(cabinetTop);
  for (const lx of [-0.21, 0.21]) {
    for (const lz of [-0.4, 0.4]) {
      const sLeg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.02, 0.014, 0.08, 8)), walnutMat);
      sLeg.position.set(lx, 0.04, lz);
      freezeStatic(sLeg);
      sideboardGroup.add(sLeg);
    }
  }

  // Sliding drawer box + brass handle + 2 rackets resting inside
  const drawerGroup = new THREE.Group();
  drawerGroup.name = 'sideboardDrawer';
  drawerGroup.position.set(-0.02, 0.56, 0);
  const drawerBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.5, 0.025, 0.84)), darkWoodMat);
  drawerBase.position.y = -0.05;
  drawerGroup.add(drawerBase);
  const drawerFront = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.16, 0.88)), woodSlatMat);
  drawerFront.position.set(-0.27, 0.01, 0);
  drawerFront.castShadow = true;
  drawerGroup.add(drawerFront);
  const handleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd8b15e, roughness: 0.28, metalness: 0.85 }));
  const drawerHandle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.035, 0.022, 0.22)), handleMat);
  drawerHandle.position.set(-0.31, 0.01, 0);
  drawerGroup.add(drawerHandle);

  const makeDrawerRacket = (zPos: number, bladeColor: number, handleColor = 0x563922) => {
    const rg = new THREE.Group();
    rg.position.set(-0.06, -0.01, zPos);
    rg.rotation.set(0, Math.PI / 2, Math.PI / 2);
    const blade = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 16)),
      trackMat(new THREE.MeshStandardMaterial({ color: bladeColor, roughness: 0.42 })),
    );
    blade.position.y = 0.08;
    const hdl = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.026, 0.095, 0.018)),
      trackMat(new THREE.MeshStandardMaterial({ color: handleColor, roughness: 0.56 })),
    );
    hdl.position.y = -0.02;
    rg.add(blade, hdl);
    return rg;
  };
  const drawerPlayerRacket = makeDrawerRacket(-0.28, 0xb91c1c);
  const drawerOppRacket = makeDrawerRacket(0.28, 0x1d4ed8);
  const drawerExtraSlots = [
    makeDrawerRacket(-0.09, 0x334155, 0x0f172a),
    makeDrawerRacket(0.09, 0x854d27, 0x1e3a8a),
  ];
  drawerExtraSlots.forEach((r) => { r.visible = false; });
  drawerGroup.add(drawerPlayerRacket, drawerOppRacket, ...drawerExtraSlots);
  sideboardGroup.add(drawerGroup);
  group.add(sideboardGroup);

  const setDrawerOpen = (amount: number): void => {
    const k = THREE.MathUtils.clamp(amount, 0, 1);
    drawerGroup.position.x = -0.02 - k * 0.36;
  };
  const setDrawerRacketsVisible = (playerVis: boolean, oppVis: boolean): void => {
    drawerPlayerRacket.visible = playerVis;
    drawerOppRacket.visible = oppVis;
  };
  const setDrawerPlayerRacketStyle = (styleIndex: number): void => {
    const bladeMesh = drawerPlayerRacket.children[0] as THREE.Mesh | undefined;
    if (bladeMesh?.material instanceof THREE.MeshStandardMaterial) {
      bladeMesh.material.color.setHex(
        styleIndex === 2 ? 0x1d4ed8 : styleIndex === 1 ? 0x9a3412 : 0xb91c1c,
      );
    }
  };
  const setDrawerEquipment = (
    ownedBlades: BladeId[],
    equippedBlade: BladeId,
    equippedRubber: RubberId,
  ): void => {
    const eqRubber = getRubberConfig(equippedRubber);
    const eqBlade = getBladeConfig(equippedBlade);
    const pBladeMesh = drawerPlayerRacket.children[0] as THREE.Mesh | undefined;
    const pHdlMesh = drawerPlayerRacket.children[1] as THREE.Mesh | undefined;
    if (pBladeMesh?.material instanceof THREE.MeshStandardMaterial) {
      pBladeMesh.material.color.setHex(eqRubber.rubberHex);
    }
    if (pHdlMesh?.material instanceof THREE.MeshStandardMaterial) {
      pHdlMesh.material.color.setHex(eqBlade.handleHex);
    }
    const others = ownedBlades.filter((b) => b !== equippedBlade);
    drawerExtraSlots.forEach((slot, idx) => {
      const bId = others[idx];
      slot.visible = Boolean(bId);
      if (bId) {
        const cfg = getBladeConfig(bId);
        const bMesh = slot.children[0] as THREE.Mesh | undefined;
        const hMesh = slot.children[1] as THREE.Mesh | undefined;
        if (bMesh?.material instanceof THREE.MeshStandardMaterial) {
          bMesh.material.color.setHex(cfg.woodHex);
        }
        if (hMesh?.material instanceof THREE.MeshStandardMaterial) {
          hMesh.material.color.setHex(cfg.handleHex);
        }
      }
    });
  };

  // =========================================================================
  // EV DEKORASYONLARI (Minimal Duvar Saati, Komodin Lambası, Halı Desenleri)
  // =========================================================================
  const wallClockGroup = new THREE.Group();
  wallClockGroup.name = 'decoWallClock';
  wallClockGroup.position.set(4.11, 2.15, -3.95);
  wallClockGroup.visible = false;
  const clockRim = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 28)),
    darkMetalMat,
  );
  clockRim.rotation.z = Math.PI / 2;
  wallClockGroup.add(clockRim);
  const clockFace = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.21, 28)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 })),
  );
  clockFace.rotation.y = -Math.PI / 2;
  clockFace.position.x = -0.022;
  wallClockGroup.add(clockFace);
  const hourHandPivot = new THREE.Group();
  hourHandPivot.position.x = -0.028;
  const hourHand = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.01, 0.11, 0.014)),
    darkMetalMat,
  );
  hourHand.position.y = 0.045;
  hourHandPivot.add(hourHand);
  wallClockGroup.add(hourHandPivot);
  const minHandPivot = new THREE.Group();
  minHandPivot.position.x = -0.032;
  const minHand = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.008, 0.16, 0.009)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.4 })),
  );
  minHand.position.y = 0.07;
  minHandPivot.add(minHand);
  wallClockGroup.add(minHandPivot);
  group.add(wallClockGroup);

  const sideboardLampGroup = new THREE.Group();
  sideboardLampGroup.name = 'decoSideboardLamp';
  sideboardLampGroup.position.set(3.84, 0.81, -1.78);
  sideboardLampGroup.visible = false;
  const sbBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.07, 0.09, 0.04, 16)),
    darkMetalMat,
  );
  sbBase.position.y = 0.02;
  const sbStem = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.24, 12)),
    handleMat,
  );
  sbStem.position.y = 0.15;
  const sideboardLampShadeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.65,
      side: THREE.DoubleSide,
    }),
  );
  const sbShade = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.08, 0.13, 0.16, 18, 1, true)),
    sideboardLampShadeMat,
  );
  sbShade.position.y = 0.31;
  sideboardLampGroup.add(sbBase, sbStem, sbShade);
  group.add(sideboardLampGroup);

  let activeRugStyle: RugStyle = 'classic';
  let activeRugTex: THREE.CanvasTexture | null = null;

  const buildRugTexture = (style: RugStyle): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 384;
    const ctx = c.getContext('2d');
    if (ctx) {
      if (style === 'classic') {
        // Muted warm taupe/greige woven rug so it grounds furniture softly at night
        ctx.fillStyle = '#6f6457';
        ctx.fillRect(0, 0, 512, 384);
        ctx.fillStyle = 'rgba(255, 248, 236, 0.04)';
        for (let y = 0; y < 384; y += 6) {
          ctx.fillRect(0, y, 512, 2);
        }
        ctx.fillStyle = 'rgba(24, 18, 12, 0.07)';
        for (let x = 0; x < 512; x += 8) {
          ctx.fillRect(x, 0, 2, 384);
        }
        ctx.strokeStyle = '#53493e';
        ctx.lineWidth = 18;
        ctx.strokeRect(16, 16, 480, 352);
        ctx.strokeStyle = '#8b7d6c';
        ctx.lineWidth = 4;
        ctx.strokeRect(36, 36, 440, 312);
      } else if (style === 'geometric') {
        ctx.fillStyle = '#a89f92';
        ctx.fillRect(0, 0, 512, 384);
        ctx.strokeStyle = '#1e3a5f';
        ctx.lineWidth = 10;
        for (let x = -384; x < 640; x += 64) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x + 256, 384);
          ctx.stroke();
        }
        ctx.strokeStyle = '#8c6945';
        ctx.lineWidth = 14;
        ctx.strokeRect(18, 18, 476, 348);
      } else {
        ctx.fillStyle = '#0f4c45';
        ctx.fillRect(0, 0, 512, 384);
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 6;
        ctx.strokeRect(24, 24, 464, 336);
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 4;
        ctx.strokeRect(48, 48, 416, 288);
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  activeRugTex = buildRugTexture('classic');
  rugMat.map = activeRugTex;
  rugMat.needsUpdate = true;

  const applyDecorations = (state: DecorationStorageState): void => {
    wallClockGroup.visible = state.enabledIds.includes('wall_clock');
    sideboardLampGroup.visible = state.enabledIds.includes('sideboard_lamp');
    if (state.rugStyle !== activeRugStyle) {
      activeRugStyle = state.rugStyle;
      if (activeRugTex) {
        activeRugTex.dispose();
        activeRugTex = null;
      }
      activeRugTex = buildRugTexture(state.rugStyle);
      rugMat.map = activeRugTex;
      rugMat.color.setHex(0xffffff);
      rugMat.needsUpdate = true;
    }
  };

  const updateWallClock = (date: Date): void => {
    if (!wallClockGroup.visible) return;
    const mins = date.getMinutes() + date.getSeconds() / 60;
    const hrs = (date.getHours() % 12) + mins / 60;
    minHandPivot.rotation.x = -(mins / 60) * Math.PI * 2;
    hourHandPivot.rotation.x = -(hrs / 12) * Math.PI * 2;
  };

  // =========================================================================
  // GARDIROP & BOY AYNASI (Free Roam Karakter Editörü etkileşim noktası)
  // =========================================================================
  const wardrobeGroup = new THREE.Group();
  wardrobeGroup.name = 'wardrobeMirror';
  wardrobeGroup.position.set(3.82, 0, 3.95);

  const wBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.56, 2.08, 1.24)),
    darkWoodMat,
  );
  wBody.position.set(0, 1.08, 0);
  wBody.castShadow = true;
  wBody.receiveShadow = true;
  freezeStatic(wBody);
  wardrobeGroup.add(wBody);

  const wTopTrim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.62, 0.06, 1.3)),
    woodSlatMat,
  );
  wTopTrim.position.set(-0.01, 2.13, 0);
  freezeStatic(wTopTrim);
  wardrobeGroup.add(wTopTrim);

  // Sol & sağ kapak panelleri ve pirinç kulplar
  const wDoorGeo = trackGeo(new THREE.BoxGeometry(0.03, 1.94, 0.56));
  const wKnobGeo = trackGeo(new THREE.BoxGeometry(0.035, 0.24, 0.024));
  [-0.3, 0.3].forEach((dz) => {
    const door = new THREE.Mesh(wDoorGeo, woodSlatMat);
    door.position.set(-0.295, 1.08, dz);
    freezeStatic(door);
    wardrobeGroup.add(door);

    const knob = new THREE.Mesh(wKnobGeo, handleMat);
    knob.position.set(-0.325, 1.06, dz > 0 ? 0.08 : -0.08);
    freezeStatic(knob);
    wardrobeGroup.add(knob);
  });

  // Sağ kapak üstünde boy aynası paneli
  const mirrorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      roughness: 0.08,
      metalness: 0.92,
      emissive: 0x1e293b,
      emissiveIntensity: 0.16,
    }),
  );
  const mirrorPanel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.015, 1.56, 0.4)),
    mirrorMat,
  );
  mirrorPanel.position.set(-0.312, 1.12, 0.3);
  freezeStatic(mirrorPanel);
  wardrobeGroup.add(mirrorPanel);
  addContactShadow(group, 3.82, 3.95, 0.95, 1.55);
  group.add(wardrobeGroup);

  // =========================================================================
  // ORTAM PANOSU (Free Roam Arena Mağazası etkileşim noktası)
  // =========================================================================
  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 512;
  boardCanvas.height = 320;
  const bCtx = boardCanvas.getContext('2d');
  if (bCtx) {
    bCtx.fillStyle = '#1e293b';
    bCtx.fillRect(0, 0, 512, 320);
    bCtx.fillStyle = '#f8fafc';
    bCtx.font = 'bold 28px system-ui, sans-serif';
    bCtx.textAlign = 'center';
    bCtx.fillText('ORTAM PANOSU', 256, 46);
    const cards = [
      { label: 'Ev Salonu', color: '#b45309', x: 28, y: 74 },
      { label: 'Gece Çatı', color: '#1d4ed8', x: 266, y: 74 },
      { label: 'Neon Loft', color: '#9333ea', x: 28, y: 190 },
      { label: 'Güneşli Park', color: '#15803d', x: 266, y: 190 },
    ];
    cards.forEach((c) => {
      bCtx.fillStyle = c.color;
      bCtx.fillRect(c.x, c.y, 218, 98);
      bCtx.strokeStyle = 'rgba(255,255,255,0.45)';
      bCtx.lineWidth = 3;
      bCtx.strokeRect(c.x, c.y, 218, 98);
      bCtx.fillStyle = '#ffffff';
      bCtx.font = 'bold 22px system-ui, sans-serif';
      bCtx.fillText(c.label, c.x + 109, c.y + 56);
    });
  }
  const boardTex = trackTex(new THREE.CanvasTexture(boardCanvas));
  boardTex.colorSpace = THREE.SRGBColorSpace;

  const arenaBoardGroup = new THREE.Group();
  arenaBoardGroup.name = 'arenaBoard';
  arenaBoardGroup.position.set(4.12, 1.62, 2.15);

  const boardFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.055, 0.86, 1.3)),
    darkWoodMat,
  );
  freezeStatic(boardFrame);
  arenaBoardGroup.add(boardFrame);

  const boardFace = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.18, 0.74)),
    trackMat(new THREE.MeshBasicMaterial({ map: boardTex })),
  );
  boardFace.rotation.y = -Math.PI / 2;
  boardFace.position.set(-0.032, 0, 0);
  freezeStatic(boardFace);
  arenaBoardGroup.add(boardFace);
  group.add(arenaBoardGroup);

  // =========================================================================
  // REALISTIC INDOOR PLANTS (curved alpha-cutout leaf cards with veins!)
  // =========================================================================
  const leafCardGeo = trackGeo(new THREE.PlaneGeometry(0.24, 0.34, 4, 6));
  {
    const lp = leafCardGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < lp.count; i++) {
      const x = lp.getX(i);
      const y = Math.max(0, lp.getY(i) + 0.17); // anchor stem base at y=0
      const ny = y / 0.34;
      const archZ = -Math.pow(ny, 1.65) * 0.11 + Math.abs(x) * 0.14; // organic arched droop & V-fold
      lp.setXYZ(i, x, y, archZ);
    }
    leafCardGeo.computeVertexNormals();
  }
  const leafCardMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex.leafCardMap,
      color: 0x899a74,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.54,
      metalness: 0.02,
    }),
  );
  const leafCardWarmMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex.leafCardMap,
      color: 0xaab994,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.5,
      metalness: 0.02,
    }),
  );

  const addRealisticPlant = (px: number, pz: number, scale: number, seedOffset: number) => {
    const p = new THREE.Group();
    p.position.set(px, 0, pz);
    addContactShadow(group, px, pz, 0.72 * scale, 0.72 * scale);

    // Sculpted ceramic planter pot via LatheGeometry
    const potPts = [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.125 * scale, 0),
      new THREE.Vector2(0.155 * scale, 0.08 * scale),
      new THREE.Vector2(0.19 * scale, 0.24 * scale),
      new THREE.Vector2(0.188 * scale, 0.36 * scale),
      new THREE.Vector2(0.172 * scale, 0.385 * scale),
      new THREE.Vector2(0.155 * scale, 0.365 * scale),
    ];
    const pot = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(potPts, 24)), plantPotMat);
    pot.castShadow = true;
    pot.receiveShadow = true;
    freezeStatic(pot);
    p.add(pot);

    const soil = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.165 * scale, 0.165 * scale, 0.025 * scale, 16)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x35281e, roughness: 0.96 })),
    );
    soil.position.y = 0.355 * scale;
    freezeStatic(soil);
    p.add(soil);

    // Olive-tree style branching woody stems with airy foliage crown
    const stemCount = 4;
    for (let st = 0; st < stemCount; st++) {
      const angBase = (st / stemCount) * Math.PI * 2 + seedOffset;
      const topH = (0.78 + (st % 3) * 0.22) * scale;
      const spread = (0.11 + (st % 2) * 0.06) * scale;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(Math.cos(angBase) * 0.02 * scale, 0.35 * scale, Math.sin(angBase) * 0.02 * scale),
        new THREE.Vector3(Math.cos(angBase) * spread * 0.55, topH * 0.7, Math.sin(angBase) * spread * 0.55),
        new THREE.Vector3(Math.cos(angBase) * spread, topH, Math.sin(angBase) * spread),
      );
      const stem = new THREE.Mesh(
        trackGeo(new THREE.TubeGeometry(curve, 8, 0.01 * scale, 6, false)),
        stemMat,
      );
      stem.castShadow = true;
      freezeStatic(stem);
      p.add(stem);

      const leafPerStem = 8;
      for (let lf = 0; lf < leafPerStem; lf++) {
        const t = 0.38 + (lf / leafPerStem) * 0.62;
        const pt = curve.getPoint(t);
        const lAng = angBase + lf * 2.15;
        const leaf = new THREE.Mesh(leafCardGeo, (lf + st) % 2 === 0 ? leafCardMat : leafCardWarmMat);
        leaf.position.copy(pt);
        const lScale = (0.64 + (1 - t * 0.32) * 0.36) * scale;
        leaf.scale.setScalar(lScale);
        leaf.rotation.set(0.32 + (1 - t) * 0.36, lAng, (lf % 2 === 0 ? 1 : -1) * 0.14);
        leaf.castShadow = true;
        freezeStatic(leaf);
        p.add(leaf);
      }
    }
    freezeStatic(p);
    group.add(p);
  };
  addRealisticPlant(2.38, -2.18, 1.24, 0.4);
  addRealisticPlant(-3.45, -4.15, 0.96, 1.7);

  // Brushed-brass standing floor lamp beside lounge sofa
  const lampBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.14, 0.15, 0.028, 18)),
    brassMat,
  );
  lampBase.position.set(1.38, 0.014, -5.2);
  freezeStatic(lampBase);
  group.add(lampBase);
  addContactShadow(group, 1.38, -5.2, 0.46, 0.46);

  const lampStand = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.013, 0.016, 1.62, 10)),
    brassMat,
  );
  lampStand.position.set(1.38, 0.82, -5.2);
  lampStand.castShadow = true;
  freezeStatic(lampStand);
  group.add(lampStand);

  const lampArm = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.18, 8)),
    brassMat,
  );
  lampArm.position.set(1.44, 1.61, -5.16);
  lampArm.rotation.set(0.35, 0, -0.95);
  freezeStatic(lampArm);
  group.add(lampArm);

  const lampShadeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8f6132,
      emissive: 0xc97b24,
      emissiveIntensity: 0.34,
      roughness: 0.8,
      metalness: 0.14,
      envMapIntensity: 0.25,
      side: THREE.DoubleSide,
    }),
  );
  const lampShade = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.155, 0.22, 18, 1, true)),
    lampShadeMat,
  );
  lampShade.position.set(1.49, 1.56, -5.11);
  lampShade.rotation.z = 0.42;
  freezeStatic(lampShade);
  group.add(lampShade);

  // Subtle recessed warm inner bulb inside shade (reads like a real lamp, never flat white)
  const lampBulb = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.032, 12, 10)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf0ae56,
      }),
    ),
  );
  lampBulb.position.set(1.5, 1.54, -5.1);
  freezeStatic(lampBulb);
  group.add(lampBulb);

  // =========================================================================
  // REGULATION TABLE TENNIS TABLE (MeshPhysicalMaterial clearcoat sheen!)
  // =========================================================================
  const tableGroup = new THREE.Group();

  const shadowPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(TABLE_WIDTH * 1.5, TABLE_LENGTH * 1.24)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: tex.shadowDisc,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      }),
    ),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.008;
  freezeStatic(shadowPlane);
  tableGroup.add(shadowPlane);

  const topSideMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x151921,
      roughness: 0.44,
      metalness: 0.26,
    }),
  );
  const topPlayMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: tex.tableMap,
      roughnessMap: tex.tableRough,
      roughness: 0.96,
      metalness: 0.01,
      clearcoat: 0.0,
      clearcoatRoughness: 0.9,
      envMapIntensity: 0.18,
    }),
  );
  const tableTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(TABLE_WIDTH, TABLE_THICKNESS, TABLE_LENGTH)),
    [topSideMat, topSideMat, topPlayMat, topSideMat, topSideMat, topSideMat],
  );
  tableTop.position.y = TABLE_HEIGHT - TABLE_THICKNESS / 2;
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  freezeStatic(tableTop);
  tableGroup.add(tableTop);

  // Corner monogram / emblem decals synced with host custom table design
  let monogramTex: THREE.CanvasTexture | null = null;
  const monogramMat = trackMat(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  const monogramGeo = trackGeo(new THREE.PlaneGeometry(0.32, 0.11));
  const monogramNear = new THREE.Mesh(monogramGeo, monogramMat);
  monogramNear.rotation.x = -Math.PI / 2;
  monogramNear.position.set(TABLE_WIDTH / 2 - 0.24, TABLE_HEIGHT + 0.0016, TABLE_LENGTH / 2 - 0.14);
  const monogramFar = new THREE.Mesh(monogramGeo, monogramMat);
  monogramFar.rotation.x = -Math.PI / 2;
  monogramFar.rotation.z = Math.PI;
  monogramFar.position.set(-TABLE_WIDTH / 2 + 0.24, TABLE_HEIGHT + 0.0016, -TABLE_LENGTH / 2 + 0.14);
  tableGroup.add(monogramNear, monogramFar);

  const applyTableCustomDesign: NonNullable<RoomBuildResult['applyTableCustomDesign']> = ({
    rimColor,
    monogram,
    emblem,
  }) => {
    try {
      topSideMat.color.set(rimColor || '#f2f5f8');
    } catch {
      topSideMat.color.set('#f2f5f8');
    }
    const cleanText = (monogram || '').trim().toUpperCase().slice(0, 12);
    if (monogramTex) {
      monogramTex.dispose();
      monogramTex = null;
    }
    if (!cleanText && emblem === 'none') {
      monogramMat.map = null;
      monogramMat.opacity = 0;
      monogramMat.needsUpdate = true;
      return;
    }
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 176;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    const glyph =
      emblem === 'anchor' ? '⚓ ' : emblem === 'star' ? '★ ' : emblem === 'crown' ? '♛ ' : '';
    ctx.fillStyle = rimColor || '#f2f5f8';
    ctx.font = 'bold 54px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${glyph}${cleanText}`.trim(), 256, 88, 480);
    monogramTex = new THREE.CanvasTexture(c);
    monogramTex.colorSpace = THREE.SRGBColorSpace;
    monogramMat.map = monogramTex;
    monogramMat.opacity = 0.88;
    monogramMat.needsUpdate = true;
  };

  // Steel under-frame apron rails
  const frameY = TABLE_HEIGHT - TABLE_THICKNESS - 0.025;
  const railSideGeo = trackGeo(new THREE.BoxGeometry(0.038, 0.052, TABLE_LENGTH - 0.18));
  for (const rx of [-TABLE_WIDTH / 2 + 0.12, TABLE_WIDTH / 2 - 0.12]) {
    const r = new THREE.Mesh(railSideGeo, darkMetalMat);
    r.position.set(rx, frameY, 0);
    r.castShadow = true;
    freezeStatic(r);
    tableGroup.add(r);
  }
  const railEndGeo = trackGeo(new THREE.BoxGeometry(TABLE_WIDTH - 0.24, 0.052, 0.038));
  for (const rz of [-TABLE_LENGTH / 2 + 0.16, TABLE_LENGTH / 2 - 0.16]) {
    const r = new THREE.Mesh(railEndGeo, darkMetalMat);
    r.position.set(0, frameY, rz);
    r.castShadow = true;
    freezeStatic(r);
    tableGroup.add(r);
  }

  // Legs + contact shadows + crossbars
  const legH = TABLE_HEIGHT - TABLE_THICKNESS - 0.05;
  const legGeo = trackGeo(new THREE.BoxGeometry(0.048, legH, 0.048));
  const legPositions: Array<[number, number]> = [
    [-TABLE_WIDTH / 2 + 0.16, -TABLE_LENGTH / 2 + 0.34],
    [TABLE_WIDTH / 2 - 0.16, -TABLE_LENGTH / 2 + 0.34],
    [-TABLE_WIDTH / 2 + 0.16, TABLE_LENGTH / 2 - 0.34],
    [TABLE_WIDTH / 2 - 0.16, TABLE_LENGTH / 2 - 0.34],
  ];
  for (const [lx, lz] of legPositions) {
    const leg = new THREE.Mesh(legGeo, darkMetalMat);
    leg.position.set(lx, legH / 2 + 0.03, lz);
    leg.castShadow = true;
    freezeStatic(leg);
    tableGroup.add(leg);

    const foot = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.03, 12)),
      darkMetalMat,
    );
    foot.position.set(lx, 0.015, lz);
    freezeStatic(foot);
    tableGroup.add(foot);
    addContactShadow(tableGroup, lx, lz, 0.24, 0.24, 0.011);
  }

  const crossEndGeo = trackGeo(new THREE.BoxGeometry(TABLE_WIDTH - 0.32, 0.036, 0.036));
  for (const cz of [-TABLE_LENGTH / 2 + 0.34, TABLE_LENGTH / 2 - 0.34]) {
    const bar = new THREE.Mesh(crossEndGeo, darkMetalMat);
    bar.position.set(0, 0.22, cz);
    freezeStatic(bar);
    tableGroup.add(bar);
  }
  const centerBrace = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.04, 0.04, TABLE_LENGTH - 0.68)),
    darkMetalMat,
  );
  centerBrace.position.set(0, 0.22, 0);
  freezeStatic(centerBrace);
  tableGroup.add(centerBrace);

  // Net posts & clamps
  const netTotalW = TABLE_WIDTH + 0.18;
  const postGeo = trackGeo(new THREE.BoxGeometry(0.028, NET_HEIGHT + 0.042, 0.028));
  for (const px of [-netTotalW / 2, netTotalW / 2]) {
    const post = new THREE.Mesh(postGeo, darkMetalMat);
    post.position.set(px, TABLE_HEIGHT + NET_HEIGHT / 2 - 0.005, 0);
    post.castShadow = true;
    freezeStatic(post);
    tableGroup.add(post);

    const clamp = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.08, 0.075, 0.048)),
      darkMetalMat,
    );
    clamp.position.set(px + (px < 0 ? 0.03 : -0.03), TABLE_HEIGHT - 0.02, 0);
    freezeStatic(clamp);
    tableGroup.add(clamp);
  }

  const netMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.netMap,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
      roughness: 0.85,
      metalness: 0.05,
    }),
  );
  const netMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(netTotalW - 0.02, NET_HEIGHT)),
    netMat,
  );
  netMesh.position.set(0, TABLE_HEIGHT + NET_HEIGHT / 2, 0);
  netMesh.castShadow = true;
  freezeStatic(netMesh);
  tableGroup.add(netMesh);

  group.add(tableGroup);

  // =========================================================================
  // CHARACTER EDITOR TURNTABLE RING
  // =========================================================================
  const turntableGroup = new THREE.Group();
  turntableGroup.visible = false;
  turntableGroup.position.set(-0.78, 0.012, 1.35);

  const turntableRingMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.55, 1.55)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: tex.turntableRing,
        transparent: true,
        depthWrite: false,
        opacity: 0.96,
      }),
    ),
  );
  turntableRingMesh.rotation.x = -Math.PI / 2;
  turntableGroup.add(turntableRingMesh);
  group.add(turntableGroup);

  // =========================================================================
  // SUNLIT FLOATING DUST MOTES
  // =========================================================================
  const clampedDust = Math.max(0, Math.min(MAX_DUST, dustCount));
  const dustPositions = new Float32Array(MAX_DUST * 3);
  const dustColors = new Float32Array(MAX_DUST * 3);
  for (let i = 0; i < MAX_DUST; i++) {
    dustPositions[i * 3] = -3.8 + ((i * 73) % 100) * 0.068;
    dustPositions[i * 3 + 1] = 0.75 + ((i * 41) % 100) * 0.022;
    dustPositions[i * 3 + 2] = -3.2 + ((i * 29) % 100) * 0.041;
    dustColors[i * 3] = 1;
    dustColors[i * 3 + 1] = 1;
    dustColors[i * 3 + 2] = 1;
  }
  const dustGeo = trackGeo(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustColorAttr = new THREE.BufferAttribute(dustColors, 3);
  dustGeo.setAttribute('color', dustColorAttr);
  dustGeo.setDrawRange(0, clampedDust);
  const dustMat = trackMat(
    new THREE.PointsMaterial({
      color: 0xffffff,
      map: tex.dustMoteMap,
      size: 0.013,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      vertexColors: true,
    }),
  );
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.visible = clampedDust > 0;
  group.add(dustPoints);

  let lastMood: BosphorusMood = 'sunset';
  let lastRaining = false;

  const applyTheme = (theme: RoomLightingTheme): void => {
    const t = ROOM_LIGHTING_THEMES[theme] ?? ROOM_LIGHTING_THEMES.sunset;
    lastMood = theme;
    dustMat.color.setHex(t.dustColor);
    dustMat.opacity = t.dustOpacity;
    downlightMat.emissive.setHex(t.downlightEmissive);
    downlightMat.emissiveIntensity = t.downlightIntensity;
    lampShadeMat.emissiveIntensity = t.lampShadeIntensity;
  };

  const setSlidingDoorOpen = (open: boolean) => {
    slidingDoorTarget = open ? 1 : 0;
  };

  const getSlidingDoorOpenAmount = () => slidingDoorCurrent;

  const update = (
    dt: number,
    elapsed: number,
    opts?: {
      mood?: BosphorusMood;
      raining?: boolean;
      cityLightOverride?: number;
      morningMist?: number;
      cityReflection?: number;
      sunShimmer?: number;
      moonFactor?: number;
      lightningFlash?: number;
    },
  ): void => {
    if (opts?.mood) lastMood = opts.mood;
    if (typeof opts?.raining === 'boolean') lastRaining = opts.raining;
    bosphorus.update({
      dt,
      elapsed,
      mood: lastMood,
      raining: lastRaining,
      cityLightOverride: opts?.cityLightOverride,
      morningMist: opts?.morningMist,
      cityReflection: opts?.cityReflection,
      sunShimmer: opts?.sunShimmer,
      moonFactor: opts?.moonFactor,
      lightningFlash: opts?.lightningFlash,
    });
    bosphorusPier.setWetness(lastRaining ? 1 : 0);
    bosphorusPier.update(dt, elapsed);
    glassRain.update(dt, elapsed, lastRaining, opts?.lightningFlash ?? 0);
    dartboard.update(dt);
    stoneSkip.update(dt);
    // Smoothly animate Bay 3 sliding glass door panel
    const slideSpeed = 1 - Math.exp(-5.5 * Math.min(0.08, Math.max(0, dt)));
    slidingDoorCurrent += (slidingDoorTarget - slidingDoorCurrent) * slideSpeed;
    slidingDoorGroup.position.z = THREE.MathUtils.lerp(doorClosedZ, doorOpenZ, slidingDoorCurrent);
  };

  const updateLightShafts = (
    atm: AtmosphereState,
    presetId: AtmospherePresetId | undefined,
    elapsed: number,
    dustOffsetY: number,
    activeDustCount: number,
  ): void => {
    if (!lightShafts.isActive()) return;
    lightShafts.update({
      atm,
      presetId,
      elapsed,
      slidingDoorOpenAmount: slidingDoorCurrent,
    });
    const safeCount = Math.max(0, Math.min(MAX_DUST, activeDustCount));
    if (safeCount > 0) {
      lightShafts.updateDustColors(dustPositions, dustColorAttr, safeCount, dustOffsetY, elapsed);
    }
  };

  const setQuality = (quality: GraphicsQuality, isSoftwareGl: boolean): void => {
    bosphorus.setQuality(quality, isSoftwareGl);
    lightShafts.setQuality(quality, isSoftwareGl);
    glassRain.setQuality(quality, isSoftwareGl);
    const fabricSheenOn = quality !== 'Düşük';
    cushionMat.sheen = fabricSheenOn ? 0.44 : 0;
    pillowMat.sheen = fabricSheenOn ? 0.46 : 0;
    pillowAccentMat.sheen = fabricSheenOn ? 0.56 : 0;
    windowGlassMat.clearcoat = fabricSheenOn ? 0.65 : 0;
  };

  return {
    group,
    tableGroup,
    netMesh,
    turntableGroup,
    turntableRingMesh,
    lightShaftsGroup,
    dustPoints,
    shadowPlane,
    drawerGroup,
    accentChairGroup,
    setDrawerOpen,
    setDrawerRacketsVisible,
    setDrawerPlayerRacketStyle,
    setDrawerEquipment,
    setSlidingDoorOpen,
    getSlidingDoorOpenAmount,
    getFerryWorldState: bosphorus.getFerryWorldState,
    triggerPierTeaSip: bosphorusPier.triggerTeaSip,
    updateCat: (input: CatBrainInput, elapsed: number) => {
      const res = catBrain.update(input);
      catVisual.updateVisual(catBrain.snapshot, elapsed);
      return res;
    },
    triggerCatPet: () => {
      catBrain.triggerPet();
      return { x: catBrain.snapshot.x, y: catBrain.snapshot.y + 0.16, z: catBrain.snapshot.z };
    },
    getCatPosition: () => ({
      x: catBrain.snapshot.x,
      y: catBrain.snapshot.y,
      z: catBrain.snapshot.z,
    }),
    setMemoryWallPhoto: memoryWall.setSlotPhoto,
    dartboard: {
      throwAnimatedDart: dartboard.throwAnimatedDart,
      clearPinnedDarts: dartboard.clearPinnedDarts,
      setAimVisible: dartboard.setAimVisible,
    },
    stoneSkip: {
      launchThrow: stoneSkip.launchThrow,
    },
    applyTableCustomDesign,
    applyDecorations,
    updateWallClock,
    update,
    updateLightShafts,
    setQuality,
    lightingRefs: {
      downlightMat,
      lampShadeMat,
      sideboardLampShadeMat,
      windowGlassMat,
      dustMat,
    },
    applyTheme,
    dispose: () => {
      if (activeRugTex) {
        activeRugTex.dispose();
        activeRugTex = null;
      }
      if (monogramTex) {
        monogramTex.dispose();
        monogramTex = null;
      }
      glassRain.dispose();
      lightShafts.dispose();
      stoneSkip.dispose();
      dartboard.dispose();
      memoryWall.dispose();
      catVisual.dispose();
      bosphorusPier.dispose();
      bosphorus.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      extraTextures.forEach((t) => t.dispose());
    },
  };
}
