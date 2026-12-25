import * as THREE from 'three';
import {
  NET_HEIGHT,
  TABLE_HEIGHT,
  TABLE_LENGTH,
  TABLE_THICKNESS,
  TABLE_WIDTH,
} from './rules';
import type { ProceduralTexturePack } from './textures';

import type { RoomLightingTheme } from './types';
import { ROOM_LIGHTING_THEMES } from './data';
import { getBladeConfig, getRubberConfig, type BladeId, type RubberId } from './equipmentConfig';
import type { DecorationStorageState, RugStyle } from './decorations';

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
  applyDecorations?: (state: DecorationStorageState) => void;
  updateWallClock?: (date: Date) => void;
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

  // Shared high-detail PBR materials
  const parquetMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.parquetMap,
      bumpMap: tex.parquetBump,
      bumpScale: 0.016,
      roughnessMap: tex.parquetRough,
      roughness: 0.52,
      metalness: 0.02,
    }),
  );

  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.plasterMap,
      bumpMap: tex.plasterBump,
      bumpScale: 0.009,
      roughnessMap: tex.plasterRough,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );

  const ceilingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd5cec4,
      roughness: 0.95,
      metalness: 0.0,
    }),
  );

  const trimWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6e1da,
      roughness: 0.38,
      metalness: 0.0,
    }),
  );

  const woodSlatMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.woodSlatMap,
      bumpMap: tex.woodSlatBump,
      bumpScale: 0.01,
      roughness: 0.56,
      metalness: 0.02,
    }),
  );

  const darkWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x563922,
      bumpMap: tex.woodSlatBump,
      bumpScale: 0.008,
      roughness: 0.54,
      metalness: 0.04,
    }),
  );

  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x191c22,
      roughness: 0.34,
      metalness: 0.78,
    }),
  );

  const curtainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc8bca9,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );

  const sofaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x938d84,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );

  const rugMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc4baaa,
      roughness: 0.97,
      metalness: 0.0,
    }),
  );

  const plantPotMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9a948b,
      bumpMap: tex.plasterBump,
      bumpScale: 0.005,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );

  const stemMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b3b29,
      roughness: 0.86,
      metalness: 0.0,
    }),
  );

  const leafMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2f5326,
      roughness: 0.54,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );

  const leafLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x446d34,
      roughness: 0.5,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );

  const windowGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: tex.cityWindowMap,
      color: 0xffffff,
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

  const addContactShadow = (parent: THREE.Object3D, x: number, z: number, sx: number, sz: number) => {
    const s = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(sx, sz)), contactShadowMat);
    s.rotation.x = -Math.PI / 2;
    s.position.set(x, 0.009, z);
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

  // Subtle recessed ceiling downlights
  const downlightGeo = trackGeo(new THREE.CylinderGeometry(0.062, 0.062, 0.015, 16));
  const downlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff8eb,
      emissive: 0xffe4b8,
      emissiveIntensity: 0.9,
      roughness: 0.3,
    }),
  );
  for (const [lx, lz] of [
    [-1.4, -1.6],
    [1.4, -1.6],
    [-1.4, 1.3],
    [1.4, 1.3],
    [0, -4.0],
  ]) {
    const dl = new THREE.Mesh(downlightGeo, downlightMat);
    dl.position.set(lx, roomH - 0.008, lz);
    freezeStatic(dl);
    group.add(dl);
  }

  // Back wall (z = -5.8)
  const backWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(roomW, roomH, 0.16)),
    wallMat,
  );
  backWall.position.set(0, roomH / 2, -5.88);
  backWall.receiveShadow = true;
  freezeStatic(backWall);
  group.add(backWall);

  // Front wall behind player (clears editor camera at z = 5.48)
  const frontWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(roomW, roomH, 0.16)),
    wallMat,
  );
  frontWall.position.set(0, roomH / 2, 6.28);
  freezeStatic(frontWall);
  group.add(frontWall);

  // Back baseboard
  const backBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(roomW, 0.12, 0.03)),
    trimWhiteMat,
  );
  backBase.position.set(0, 0.06, -5.785);
  freezeStatic(backBase);
  group.add(backBase);

  // Left Window Wall (x = -4.2) with 3 tall deep-recessed windows casting afternoon shadows
  const leftX = -4.2;
  const winZCenters = [1.4, -1.0, -3.5];
  const winWidth = 1.55;
  const winBottom = 0.62;
  const winTop = 2.68;
  const winH = winTop - winBottom;

  const leftLower = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.28, winBottom, roomD)),
    wallMat,
  );
  leftLower.position.set(leftX - 0.14, winBottom / 2, centerZ);
  leftLower.receiveShadow = true;
  leftLower.castShadow = true;
  freezeStatic(leftLower);
  group.add(leftLower);

  const leftUpper = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.28, roomH - winTop, roomD)),
    wallMat,
  );
  leftUpper.position.set(leftX - 0.14, winTop + (roomH - winTop) / 2, centerZ);
  leftUpper.receiveShadow = true;
  leftUpper.castShadow = true;
  freezeStatic(leftUpper);
  group.add(leftUpper);

  const pierBounds: Array<[number, number]> = [
    [4.8, winZCenters[0] + winWidth / 2],
    [winZCenters[0] - winWidth / 2, winZCenters[1] + winWidth / 2],
    [winZCenters[1] - winWidth / 2, winZCenters[2] + winWidth / 2],
    [winZCenters[2] - winWidth / 2, -5.8],
  ];
  for (const [zStart, zEnd] of pierBounds) {
    const len = zStart - zEnd;
    if (len <= 0.05) continue;
    const pier = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.28, winH, len)),
      wallMat,
    );
    pier.position.set(leftX - 0.14, winBottom + winH / 2, (zStart + zEnd) / 2);
    pier.receiveShadow = true;
    pier.castShadow = true;
    freezeStatic(pier);
    group.add(pier);
  }

  const leftBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.032, 0.12, roomD)),
    trimWhiteMat,
  );
  leftBase.position.set(leftX + 0.016, 0.06, centerZ);
  freezeStatic(leftBase);
  group.add(leftBase);

  // Exterior daylight sky & foliage plane
  const skyPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(roomD + 2.5, roomH + 1.8)),
    windowGlowMat,
  );
  skyPlane.rotation.y = Math.PI / 2;
  skyPlane.position.set(leftX - 0.65, roomH / 2, centerZ);
  freezeStatic(skyPlane);
  group.add(skyPlane);

  // Window frames, mullions, deep sills & soft translucent light shafts
  const lightShaftsGroup = new THREE.Group();
  lightShaftsGroup.visible = showLightShafts;
  const shaftMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffebc2,
      transparent: true,
      opacity: 0.055,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );

  for (const wz of winZCenters) {
    const sill = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.36, 0.048, winWidth + 0.18)),
      trimWhiteMat,
    );
    sill.position.set(leftX - 0.06, winBottom + 0.01, wz);
    sill.castShadow = true;
    sill.receiveShadow = true;
    freezeStatic(sill);
    group.add(sill);

    const topRail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.09, 0.075, winWidth)),
      trimWhiteMat,
    );
    topRail.position.set(leftX - 0.14, winTop - 0.038, wz);
    topRail.castShadow = true;
    freezeStatic(topRail);
    group.add(topRail);

    const botRail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.09, 0.075, winWidth)),
      trimWhiteMat,
    );
    botRail.position.set(leftX - 0.14, winBottom + 0.038, wz);
    botRail.castShadow = true;
    freezeStatic(botRail);
    group.add(botRail);

    const centerMullion = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.07, winH, 0.062)),
      trimWhiteMat,
    );
    centerMullion.position.set(leftX - 0.14, winBottom + winH / 2, wz);
    centerMullion.castShadow = true;
    freezeStatic(centerMullion);
    group.add(centerMullion);

    // Crossbar horizontal mullion for authentic window shadow pattern on table & floor
    const horizMullion = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.065, 0.052, winWidth)),
      trimWhiteMat,
    );
    horizMullion.position.set(leftX - 0.14, winBottom + winH * 0.62, wz);
    horizMullion.castShadow = true;
    freezeStatic(horizMullion);
    group.add(horizMullion);

    const sideLeft = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.09, winH, 0.062)),
      trimWhiteMat,
    );
    sideLeft.position.set(leftX - 0.14, winBottom + winH / 2, wz + winWidth / 2 - 0.031);
    freezeStatic(sideLeft);
    group.add(sideLeft);

    const sideRight = sideLeft.clone();
    sideRight.position.z = wz - winWidth / 2 + 0.031;
    freezeStatic(sideRight);
    group.add(sideRight);

    // Subtle diagonal volumetric-feeling afternoon light shaft plane
    const shaft = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(4.2, winWidth * 0.85)),
      shaftMat,
    );
    shaft.position.set(leftX + 1.8, 1.48, wz + 0.45);
    shaft.rotation.set(0.32, Math.PI / 2, -0.56);
    freezeStatic(shaft);
    lightShaftsGroup.add(shaft);
  }
  group.add(lightShaftsGroup);

  // Soft pleated floor-to-ceiling linen curtains flanking rear-left window
  const curtainGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.092, roomH - 0.08, 10));
  for (const cz of [-2.28, -4.58]) {
    for (let f = 0; f < 4; f++) {
      const c = new THREE.Mesh(curtainGeo, curtainMat);
      c.position.set(leftX + 0.14 + (f % 2) * 0.035, (roomH - 0.08) / 2, cz + (f - 1.5) * 0.095);
      c.scale.set(0.75, 1, 1.05);
      c.castShadow = true;
      freezeStatic(c);
      group.add(c);
    }
  }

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
    darkWoodMat,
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

  const tvFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.56, 0.9, 0.052)),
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
  tvFrame.position.set(0, 1.25, -5.75);
  freezeStatic(tvFrame);
  group.add(tvFrame);

  const tvScreenMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.46, 0.81)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: tex.tvScreenMap,
        toneMapped: false,
      }),
    ),
  );
  tvScreenMesh.position.set(0, 1.25, -5.722);
  freezeStatic(tvScreenMesh);
  group.add(tvScreenMesh);

  // Subtle decorative framed art on rear-left wall next to bookshelf
  const rearArtFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.68, 0.88, 0.036)),
    darkWoodMat,
  );
  rearArtFrame.position.set(-1.35, 1.72, -5.76);
  freezeStatic(rearArtFrame);
  group.add(rearArtFrame);
  const rearArtPrint = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.58, 0.78)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.artFrameMap,
        color: 0xf4eee6,
        roughness: 0.86,
      }),
    ),
  );
  rearArtPrint.position.set(-1.35, 1.72, -5.738);
  freezeStatic(rearArtPrint);
  group.add(rearArtPrint);

  // Minimalist framed artwork on left wall
  const artFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.045, 1.08, 0.8)),
    darkWoodMat,
  );
  artFrame.position.set(leftX + 0.022, 1.65, -2.25);
  freezeStatic(artFrame);
  group.add(artFrame);
  const artPrint = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.7, 0.96)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.artFrameMap,
        color: 0xffffff,
        roughness: 0.84,
      }),
    ),
  );
  artPrint.rotation.y = Math.PI / 2;
  artPrint.position.set(leftX + 0.048, 1.65, -2.25);
  freezeStatic(artPrint);
  group.add(artPrint);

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

  // Sofa & Coffee Table behind slat divider (rounded cushions + accent throw pillows)
  const sofaFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.96, 0.22, 1.88)),
    darkWoodMat,
  );
  sofaFrame.position.set(2.35, 0.14, -4.4);
  freezeStatic(sofaFrame);
  group.add(sofaFrame);

  const cushionMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa39a8e,
      bumpMap: tex.fabricBump,
      bumpScale: 0.004,
      roughness: 0.93,
      metalness: 0.0,
    }),
  );
  const pillowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x455865,
      bumpMap: tex.fabricBump,
      bumpScale: 0.004,
      roughness: 0.92,
    }),
  );
  for (let i = 0; i < 3; i++) {
    const cz = -4.98 + i * 0.58;
    const seat = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.11, 0.62, 6, 14)),
      cushionMat,
    );
    seat.rotation.z = Math.PI / 2;
    seat.scale.set(0.92, 1, 2.35);
    seat.position.set(2.26, 0.34, cz);
    seat.castShadow = true;
    seat.receiveShadow = true;
    freezeStatic(seat);
    group.add(seat);

    const back = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.11, 0.42, 6, 12)),
      cushionMat,
    );
    back.scale.set(0.85, 1, 2.35);
    back.rotation.z = -0.14;
    back.position.set(2.7, 0.66, cz);
    freezeStatic(back);
    group.add(back);
  }
  const pillow = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.18, 12, 10)),
    pillowMat,
  );
  pillow.scale.set(0.5, 0.95, 1.05);
  pillow.position.set(2.48, 0.56, -4.92);
  pillow.rotation.set(0.18, 0.25, -0.32);
  freezeStatic(pillow);
  group.add(pillow);
  addContactShadow(group, 2.35, -4.4, 1.28, 2.08);

  const coffeeTable = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.92, 0.04, 0.56)),
    darkWoodMat,
  );
  coffeeTable.position.set(0.68, 0.36, -4.45);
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

  // Pullable wooden accent chair (used by Player during intro cutscene)
  const accentChairGroup = new THREE.Group();
  accentChairGroup.name = 'accentChair';
  accentChairGroup.position.set(1.02, 0, -3.42);
  accentChairGroup.rotation.y = Math.atan2(2.24 - 1.02, -4.35 - -3.42);
  const chairSeat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 0.045, 0.46)), darkWoodMat);
  chairSeat.position.y = 0.44;
  chairSeat.castShadow = true;
  chairSeat.receiveShadow = true;
  accentChairGroup.add(chairSeat);
  const chairPad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.44, 0.03, 0.42)), cushionMat);
  chairPad.position.y = 0.47;
  accentChairGroup.add(chairPad);
  const chairBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.36, 0.04)), darkWoodMat);
  chairBack.position.set(0, 0.68, -0.2);
  chairBack.rotation.x = -0.1;
  chairBack.castShadow = true;
  accentChairGroup.add(chairBack);
  for (const lx of [-0.19, 0.19]) {
    for (const lz of [-0.18, 0.18]) {
      const cLeg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.019, 0.015, 0.44, 8)), darkWoodMat);
      cLeg.position.set(lx, 0.22, lz);
      cLeg.castShadow = true;
      accentChairGroup.add(cLeg);
    }
  }
  group.add(accentChairGroup);

  // Sideboard cabinet with animated sliding drawer (komodin) along right wall
  const sideboardGroup = new THREE.Group();
  sideboardGroup.name = 'racketSideboard';
  sideboardGroup.position.set(3.84, 0, -1.45);
  addContactShadow(group, 3.84, -1.45, 0.88, 1.18);

  const cabinetBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.72, 0.96)), darkWoodMat);
  cabinetBody.position.set(0, 0.42, 0);
  cabinetBody.castShadow = true;
  cabinetBody.receiveShadow = true;
  freezeStatic(cabinetBody);
  sideboardGroup.add(cabinetBody);
  const cabinetTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.6, 0.04, 1.02)), woodSlatMat);
  cabinetTop.position.set(0, 0.79, 0);
  cabinetTop.receiveShadow = true;
  freezeStatic(cabinetTop);
  sideboardGroup.add(cabinetTop);
  for (const lx of [-0.21, 0.21]) {
    for (const lz of [-0.4, 0.4]) {
      const sLeg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.02, 0.015, 0.08, 8)), darkMetalMat);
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
  const sbShade = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.08, 0.13, 0.16, 18, 1, true)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.65,
        side: THREE.DoubleSide,
      }),
    ),
  );
  sbShade.position.y = 0.31;
  sideboardLampGroup.add(sbBase, sbStem, sbShade);
  group.add(sideboardLampGroup);

  let activeRugStyle: RugStyle = 'classic';
  let activeRugTex: THREE.CanvasTexture | null = null;

  const buildRugTexture = (style: Exclude<RugStyle, 'classic'>): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 384;
    const ctx = c.getContext('2d');
    if (ctx) {
      if (style === 'geometric') {
        ctx.fillStyle = '#e7e0d4';
        ctx.fillRect(0, 0, 512, 384);
        ctx.strokeStyle = '#1e3a5f';
        ctx.lineWidth = 10;
        for (let x = -384; x < 640; x += 64) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x + 256, 384);
          ctx.stroke();
        }
        ctx.strokeStyle = '#c29362';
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

  const applyDecorations = (state: DecorationStorageState): void => {
    wallClockGroup.visible = state.enabledIds.includes('wall_clock');
    sideboardLampGroup.visible = state.enabledIds.includes('sideboard_lamp');
    if (state.rugStyle !== activeRugStyle) {
      activeRugStyle = state.rugStyle;
      if (activeRugTex) {
        activeRugTex.dispose();
        activeRugTex = null;
      }
      if (state.rugStyle === 'classic') {
        rugMat.map = null;
        rugMat.color.setHex(0xc4baaa);
      } else {
        activeRugTex = buildRugTexture(state.rugStyle);
        rugMat.map = activeRugTex;
        rugMat.color.setHex(0xffffff);
      }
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
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.52,
      metalness: 0.02,
    }),
  );
  const leafCardWarmMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex.leafCardMap,
      color: 0xd9e8b8,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.48,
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

    // 4 branching woody stems with layered arched tropical leaf cards
    const stemCount = 4;
    for (let st = 0; st < stemCount; st++) {
      const angBase = (st / stemCount) * Math.PI * 2 + seedOffset;
      const topH = (0.68 + (st % 3) * 0.2) * scale;
      const spread = (0.1 + (st % 2) * 0.06) * scale;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(Math.cos(angBase) * 0.025 * scale, 0.35 * scale, Math.sin(angBase) * 0.025 * scale),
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
        const t = 0.32 + (lf / leafPerStem) * 0.68;
        const pt = curve.getPoint(t);
        const lAng = angBase + lf * 2.15;
        const leaf = new THREE.Mesh(leafCardGeo, (lf + st) % 2 === 0 ? leafCardMat : leafCardWarmMat);
        leaf.position.copy(pt);
        const lScale = (0.72 + (1 - t * 0.35) * 0.42) * scale;
        leaf.scale.setScalar(lScale);
        leaf.rotation.set(0.35 + (1 - t) * 0.4, lAng, (lf % 2 === 0 ? 1 : -1) * 0.14);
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

  // Rear-right warm floor lamp (emissive shade + small fill light added in engine)
  const lampStand = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.015, 0.018, 1.62, 10)),
    darkMetalMat,
  );
  lampStand.position.set(1.38, 0.81, -5.2);
  freezeStatic(lampStand);
  group.add(lampStand);
  const lampShadeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2f3136,
      emissive: 0xffc878,
      emissiveIntensity: 0.72,
      side: THREE.DoubleSide,
    }),
  );
  const lampShade = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.16, 0.24, 16, 1, true)),
    lampShadeMat,
  );
  lampShade.position.set(1.48, 1.58, -5.12);
  lampShade.rotation.z = 0.38;
  freezeStatic(lampShade);
  group.add(lampShade);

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
      roughness: 0.44,
      metalness: 0.06,
      clearcoat: 0.24,
      clearcoatRoughness: 0.42,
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
    addContactShadow(tableGroup, lx, lz, 0.22, 0.22);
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
  for (let i = 0; i < MAX_DUST; i++) {
    dustPositions[i * 3] = -3.8 + ((i * 73) % 100) * 0.068;
    dustPositions[i * 3 + 1] = 0.7 + ((i * 41) % 100) * 0.022;
    dustPositions[i * 3 + 2] = -3.2 + ((i * 29) % 100) * 0.058;
  }
  const dustGeo = trackGeo(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  dustGeo.setDrawRange(0, clampedDust);
  const dustMat = trackMat(
    new THREE.PointsMaterial({
      color: 0xfff3d4,
      map: tex.dustMoteMap,
      size: 0.032,
      transparent: true,
      opacity: 0.24,
      alphaTest: 0.01,
      depthWrite: false,
    }),
  );
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.visible = clampedDust > 0;
  group.add(dustPoints);

  const applyTheme = (theme: RoomLightingTheme): void => {
    const t = ROOM_LIGHTING_THEMES[theme] ?? ROOM_LIGHTING_THEMES.afternoon;
    windowGlowMat.color.setHex(t.windowTint);
    shaftMat.color.setHex(t.shaftColor);
    shaftMat.opacity = t.shaftOpacity;
    dustMat.color.setHex(t.dustColor);
    dustMat.opacity = t.dustOpacity;
    downlightMat.emissive.setHex(t.downlightEmissive);
    downlightMat.emissiveIntensity = t.downlightIntensity;
    lampShadeMat.emissiveIntensity = t.lampShadeIntensity;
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
    applyDecorations,
    updateWallClock,
    applyTheme,
    dispose: () => {
      if (activeRugTex) {
        activeRugTex.dispose();
        activeRugTex = null;
      }
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      extraTextures.forEach((t) => t.dispose());
    },
  };
}
