import * as THREE from 'three';
import {
  NET_HEIGHT,
  TABLE_HEIGHT,
  TABLE_LENGTH,
  TABLE_THICKNESS,
  TABLE_WIDTH,
} from './rules';
import type { ProceduralTexturePack } from './textures';

export interface RoomBuildResult {
  group: THREE.Group;
  tableGroup: THREE.Group;
  netMesh: THREE.Mesh;
  turntableGroup: THREE.Group;
  turntableRingMesh: THREE.Mesh;
  dustPoints: THREE.Points;
  shadowPlane: THREE.Mesh;
  dispose: () => void;
}

export function buildModernRoom(
  tex: ProceduralTexturePack,
  dustCount: number = 42,
): RoomBuildResult {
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

  // Shared PBR Materials (low draw-call discipline)
  const parquetMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.parquetMap,
      bumpMap: tex.parquetBump,
      bumpScale: 0.014,
      roughnessMap: tex.parquetRough,
      roughness: 0.56,
      metalness: 0.02,
    }),
  );

  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.plasterMap,
      bumpMap: tex.plasterBump,
      bumpScale: 0.008,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );

  const ceilingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9d2c7,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );

  const trimWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6e2dc,
      roughness: 0.42,
      metalness: 0.0,
    }),
  );

  const woodSlatMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.woodSlatMap,
      roughness: 0.62,
      metalness: 0.0,
    }),
  );

  const darkWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c3e26,
      roughness: 0.58,
      metalness: 0.04,
    }),
  );

  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1c1f24,
      roughness: 0.36,
      metalness: 0.72,
    }),
  );

  const curtainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcabfae,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );

  const sofaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9b968d,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );

  const rugMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc8bfb0,
      roughness: 0.96,
      metalness: 0.0,
    }),
  );

  const plantPotMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa29d94,
      roughness: 0.85,
      metalness: 0.0,
    }),
  );

  const leafMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3f6132,
      roughness: 0.66,
      metalness: 0.0,
    }),
  );

  const leafLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x547840,
      roughness: 0.62,
      metalness: 0.0,
    }),
  );

  const windowGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: tex.cityWindowMap,
      color: 0xffffff,
    }),
  );

  // Room dimensions
  const roomW = 8.4; // -4.2 to +4.2
  const roomD = 10.6; // -5.8 (back lounge) to +4.8 (behind player)
  const roomH = 3.15;
  const centerZ = -0.5;

  // Floor (y = 0)
  const floorGeo = trackGeo(new THREE.PlaneGeometry(roomW, roomD));
  const floorMesh = new THREE.Mesh(floorGeo, parquetMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(0, 0, centerZ);
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // Ceiling (y = roomH)
  const ceilMesh = new THREE.Mesh(floorGeo, ceilingMat);
  ceilMesh.rotation.x = Math.PI / 2;
  ceilMesh.position.set(0, roomH, centerZ);
  group.add(ceilMesh);

  // Subtle recessed ceiling downlights (emissive trim discs)
  const downlightGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 0.015, 14));
  const downlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff8eb,
      emissive: 0xffe8c2,
      emissiveIntensity: 0.95,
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
    group.add(dl);
  }

  // Back wall (z = -5.8)
  const backWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(roomW, roomH, 0.16)),
    wallMat,
  );
  backWall.position.set(0, roomH / 2, -5.88);
  backWall.receiveShadow = true;
  group.add(backWall);

  // Front wall behind player (z = +4.8)
  const frontWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(roomW, roomH, 0.16)),
    wallMat,
  );
  frontWall.position.set(0, roomH / 2, 4.88);
  group.add(frontWall);

  // Back baseboard
  const backBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(roomW, 0.12, 0.03)),
    trimWhiteMat,
  );
  backBase.position.set(0, 0.06, -5.785);
  group.add(backBase);

  // Left Window Wall (x = -4.2) with 3 tall framed windows looking out onto afternoon daylight
  const leftX = -4.2;
  const winZCenters = [1.4, -1.0, -3.5];
  const winWidth = 1.55;
  const winBottom = 0.62;
  const winTop = 2.68;
  const winH = winTop - winBottom;

  // Lower wall strip under windows
  const leftLower = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, winBottom, roomD)),
    wallMat,
  );
  leftLower.position.set(leftX - 0.12, winBottom / 2, centerZ);
  leftLower.receiveShadow = true;
  group.add(leftLower);

  // Header wall strip above windows
  const leftUpper = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, roomH - winTop, roomD)),
    wallMat,
  );
  leftUpper.position.set(leftX - 0.12, winTop + (roomH - winTop) / 2, centerZ);
  group.add(leftUpper);

  // Wall piers between windows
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
      trackGeo(new THREE.BoxGeometry(0.24, winH, len)),
      wallMat,
    );
    pier.position.set(leftX - 0.12, winBottom + winH / 2, (zStart + zEnd) / 2);
    pier.receiveShadow = true;
    group.add(pier);
  }

  // Left baseboard
  const leftBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.03, 0.12, roomD)),
    trimWhiteMat,
  );
  leftBase.position.set(leftX + 0.015, 0.06, centerZ);
  group.add(leftBase);

  // Exterior daylight backdrop outside left windows
  const skyPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(roomD + 2, roomH + 1.5)),
    windowGlowMat,
  );
  skyPlane.rotation.y = Math.PI / 2;
  skyPlane.position.set(leftX - 0.55, roomH / 2, centerZ);
  group.add(skyPlane);

  // Window frames, mullions, and sills
  const frameBarMat = trimWhiteMat;
  for (const wz of winZCenters) {
    // Sill
    const sill = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.32, 0.045, winWidth + 0.14)),
      frameBarMat,
    );
    sill.position.set(leftX - 0.06, winBottom + 0.01, wz);
    group.add(sill);

    // Outer top/bottom/side frame rails
    const topRail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.08, 0.07, winWidth)),
      frameBarMat,
    );
    topRail.position.set(leftX - 0.14, winTop - 0.035, wz);
    group.add(topRail);

    const botRail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.08, 0.07, winWidth)),
      frameBarMat,
    );
    botRail.position.set(leftX - 0.14, winBottom + 0.035, wz);
    group.add(botRail);

    const centerMullion = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.06, winH, 0.06)),
      frameBarMat,
    );
    centerMullion.position.set(leftX - 0.14, winBottom + winH / 2, wz);
    group.add(centerMullion);

    const sideLeft = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.08, winH, 0.06)),
      frameBarMat,
    );
    sideLeft.position.set(leftX - 0.14, winBottom + winH / 2, wz + winWidth / 2 - 0.03);
    group.add(sideLeft);

    const sideRight = sideLeft.clone();
    sideRight.position.z = wz - winWidth / 2 + 0.03;
    group.add(sideRight);

    // Subtle sunlit horizontal light pool on floor aligned with window
    const sunPatchGeo = trackGeo(new THREE.PlaneGeometry(3.4, winWidth * 0.92));
    const sunPatchMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffe4b5,
        transparent: true,
        opacity: 0.12,
        depthWrite: false,
      }),
    );
    const sunPatch = new THREE.Mesh(sunPatchGeo, sunPatchMat);
    sunPatch.rotation.x = -Math.PI / 2;
    sunPatch.position.set(leftX + 1.9, 0.004, wz + 0.28);
    group.add(sunPatch);
  }

  // Tall floor-to-ceiling linen curtains flanking the rear-left window
  const curtainGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.15, roomH - 0.1, 12));
  for (const cz of [-2.35, -4.55]) {
    for (let f = 0; f < 2; f++) {
      const c = new THREE.Mesh(curtainGeo, curtainMat);
      c.position.set(leftX + 0.16, (roomH - 0.1) / 2, cz + (f === 0 ? -0.11 : 0.11));
      c.scale.set(0.65, 1, 1.05);
      group.add(c);
    }
  }

  // Right wall (x = +4.2) with recessed hallway doorway near front-right
  const rightX = 4.2;
  const rightBack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.22, roomH, 5.6)),
    wallMat,
  );
  rightBack.position.set(rightX + 0.11, roomH / 2, -3.0);
  rightBack.receiveShadow = true;
  group.add(rightBack);

  const rightFront = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.22, roomH, 3.6)),
    wallMat,
  );
  rightFront.position.set(rightX + 0.11, roomH / 2, 3.0);
  group.add(rightFront);

  const doorHeader = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.22, 0.85, 1.4)),
    wallMat,
  );
  doorHeader.position.set(rightX + 0.11, roomH - 0.425, 0.5);
  group.add(doorHeader);

  // Hallway recess & interior white door
  const hallBack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.14, roomH, 2.2)),
    wallMat,
  );
  hallBack.position.set(rightX + 1.35, roomH / 2, 0.5);
  group.add(hallBack);

  const doorLeaf = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.05, 2.18, 0.92)),
    trimWhiteMat,
  );
  doorLeaf.position.set(rightX + 1.24, 1.09, 0.5);
  group.add(doorLeaf);

  const hallFloor = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.4, 2.2)),
    parquetMat,
  );
  hallFloor.rotation.x = -Math.PI / 2;
  hallFloor.position.set(rightX + 0.65, 0.002, 0.5);
  group.add(hallFloor);

  // Right baseboards
  const rBaseBack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.03, 0.12, 5.6)),
    trimWhiteMat,
  );
  rBaseBack.position.set(rightX - 0.015, 0.06, -3.0);
  group.add(rBaseBack);
  const rBaseFront = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.03, 0.12, 3.6)),
    trimWhiteMat,
  );
  rBaseFront.position.set(rightX - 0.015, 0.06, 3.0);
  group.add(rBaseFront);

  // Vertical Oak Wooden Slat Divider (signature right-rear feature!)
  const slatGroup = new THREE.Group();
  const slatGeo = trackGeo(new THREE.BoxGeometry(0.045, roomH, 0.095));
  const slatCount = 12;
  for (let i = 0; i < slatCount; i++) {
    const slat = new THREE.Mesh(slatGeo, woodSlatMat);
    slat.position.set(1.62 + i * 0.21, roomH / 2, -2.55);
    slat.castShadow = true;
    slat.receiveShadow = true;
    slatGroup.add(slat);
  }
  const slatTopRail = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.6, 0.08, 0.12)),
    woodSlatMat,
  );
  slatTopRail.position.set(2.77, roomH - 0.04, -2.55);
  slatGroup.add(slatTopRail);
  group.add(slatGroup);

  // Rear Lounge Furniture (TV Console, Flatscreen TV, Sofa, Coffee Table, Rug, Bookshelf)
  const rug = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.3, 0.016, 2.2)),
    rugMat,
  );
  rug.position.set(0.15, 0.008, -4.55);
  rug.receiveShadow = true;
  group.add(rug);

  const tvConsole = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.9, 0.42, 0.42)),
    darkWoodMat,
  );
  tvConsole.position.set(0, 0.34, -5.5);
  tvConsole.castShadow = true;
  group.add(tvConsole);
  for (const lx of [-0.82, 0.82]) {
    for (const lz of [-0.15, 0.15]) {
      const leg = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.02, 0.014, 0.14, 8)),
        darkMetalMat,
      );
      leg.position.set(lx, 0.07, -5.5 + lz);
      group.add(leg);
    }
  }

  const tvFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.52, 0.88, 0.05)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x101215,
        roughness: 0.22,
        metalness: 0.38,
      }),
    ),
  );
  tvFrame.position.set(0, 1.24, -5.75);
  group.add(tvFrame);

  // Minimalist framed artwork on left wall
  const artFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.04, 1.05, 0.78)),
    darkWoodMat,
  );
  artFrame.position.set(leftX + 0.02, 1.65, -2.25);
  group.add(artFrame);
  const artPrint = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.68, 0.94)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.artFrameMap,
        color: 0xffffff,
        roughness: 0.82,
      }),
    ),
  );
  artPrint.rotation.y = Math.PI / 2;
  artPrint.position.set(leftX + 0.044, 1.65, -2.25);
  group.add(artPrint);

  // Bookshelf rear-left
  const shelfGroup = new THREE.Group();
  shelfGroup.position.set(-2.35, 0, -5.52);
  for (const px of [-0.55, 0.55]) {
    for (const pz of [-0.16, 0.16]) {
      const post = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.032, 2.05, 0.032)),
        darkMetalMat,
      );
      post.position.set(px, 1.025, pz);
      shelfGroup.add(post);
    }
  }
  const bookColors = [0x8b6e52, 0x4b5d6c, 0xcabfae, 0x5c6f52, 0x9b5a4a];
  for (let s = 0; s < 5; s++) {
    const sy = 0.28 + s * 0.41;
    const plank = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.12, 0.028, 0.34)),
      darkWoodMat,
    );
    plank.position.set(0, sy, 0);
    shelfGroup.add(plank);
    if (s > 0 && s < 4) {
      for (let b = 0; b < 4; b++) {
        const bh = 0.18 + ((s + b) % 3) * 0.04;
        const book = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.055, bh, 0.18)),
          trackMat(
            new THREE.MeshStandardMaterial({
              color: bookColors[(s + b) % bookColors.length],
              roughness: 0.85,
            }),
          ),
        );
        book.position.set(-0.34 + b * 0.08 + s * 0.06, sy + 0.014 + bh / 2, 0);
        shelfGroup.add(book);
      }
    }
  }
  group.add(shelfGroup);

  // Sofa & Coffee Table behind slat divider
  const sofaBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.95, 0.38, 1.85)),
    sofaMat,
  );
  sofaBase.position.set(2.35, 0.26, -4.4);
  group.add(sofaBase);
  const sofaBack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, 0.56, 1.85)),
    sofaMat,
  );
  sofaBack.position.set(2.74, 0.62, -4.4);
  group.add(sofaBack);
  const coffeeTable = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.92, 0.04, 0.56)),
    darkWoodMat,
  );
  coffeeTable.position.set(0.68, 0.36, -4.45);
  group.add(coffeeTable);
  for (const cx of [-0.36, 0.36]) {
    for (const cz of [-0.2, 0.2]) {
      const leg = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.016, 0.014, 0.36, 6)),
        darkMetalMat,
      );
      leg.position.set(0.68 + cx, 0.18, -4.45 + cz);
      group.add(leg);
    }
  }

  // Potted Indoor Plants (composite multi-part groups)
  const addPottedPlant = (px: number, pz: number, scale: number) => {
    const p = new THREE.Group();
    p.position.set(px, 0, pz);
    const pot = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.19 * scale, 0.14 * scale, 0.36 * scale, 12)),
      plantPotMat,
    );
    pot.position.y = 0.18 * scale;
    pot.castShadow = true;
    p.add(pot);

    const soil = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.175 * scale, 0.175 * scale, 0.04 * scale, 10)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x3b2d22, roughness: 0.95 })),
    );
    soil.position.y = 0.35 * scale;
    p.add(soil);

    const leafGeo = trackGeo(new THREE.SphereGeometry(0.16 * scale, 8, 6));
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const dist = (0.09 + (i % 2) * 0.1) * scale;
      const h = (0.48 + (i % 3) * 0.14) * scale;
      const leaf = new THREE.Mesh(leafGeo, i % 2 === 0 ? leafMat : leafLightMat);
      leaf.scale.set(1.25, 0.32, 0.65);
      leaf.position.set(Math.cos(ang) * dist, h, Math.sin(ang) * dist);
      leaf.rotation.set(0.28, -ang, 0.35);
      p.add(leaf);
    }
    group.add(p);
  };
  addPottedPlant(2.38, -2.18, 1.25);
  addPottedPlant(-3.45, -4.15, 0.95);

  // Subtle floor lamp near back sofa
  const lampStand = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.015, 0.018, 1.58, 8)),
    darkMetalMat,
  );
  lampStand.position.set(1.38, 0.79, -5.2);
  group.add(lampStand);
  const lampShade = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.15, 0.22, 12, 1, true)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x323438,
        emissive: 0xffd599,
        emissiveIntensity: 0.45,
        side: THREE.DoubleSide,
      }),
    ),
  );
  lampShade.position.set(1.48, 1.56, -5.12);
  lampShade.rotation.z = 0.38;
  group.add(lampShade);

  // =========================================================================
  // REGULATION TABLE TENNIS TABLE (centered at x=0, z=0, surface y=TABLE_HEIGHT)
  // =========================================================================
  const tableGroup = new THREE.Group();

  // Contact shadow disc under table
  const shadowPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(TABLE_WIDTH * 1.45, TABLE_LENGTH * 1.22)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: tex.shadowDisc,
        transparent: true,
        opacity: 0.46,
        depthWrite: false,
      }),
    ),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.008;
  tableGroup.add(shadowPlane);

  // Table top composite: navy matte top surface + dark side apron
  const topSideMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x161b23,
      roughness: 0.48,
      metalness: 0.2,
    }),
  );
  const topPlayMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.tableMap,
      roughnessMap: tex.tableRough,
      roughness: 0.42,
      metalness: 0.06,
    }),
  );
  const tableTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(TABLE_WIDTH, TABLE_THICKNESS, TABLE_LENGTH)),
    [topSideMat, topSideMat, topPlayMat, topSideMat, topSideMat, topSideMat],
  );
  tableTop.position.y = TABLE_HEIGHT - TABLE_THICKNESS / 2;
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  tableGroup.add(tableTop);

  // Under-frame steel apron rails
  const frameY = TABLE_HEIGHT - TABLE_THICKNESS - 0.025;
  const railSideGeo = trackGeo(new THREE.BoxGeometry(0.038, 0.052, TABLE_LENGTH - 0.18));
  for (const rx of [-TABLE_WIDTH / 2 + 0.12, TABLE_WIDTH / 2 - 0.12]) {
    const r = new THREE.Mesh(railSideGeo, darkMetalMat);
    r.position.set(rx, frameY, 0);
    r.castShadow = true;
    tableGroup.add(r);
  }
  const railEndGeo = trackGeo(new THREE.BoxGeometry(TABLE_WIDTH - 0.24, 0.052, 0.038));
  for (const rz of [-TABLE_LENGTH / 2 + 0.16, TABLE_LENGTH / 2 - 0.16]) {
    const r = new THREE.Mesh(railEndGeo, darkMetalMat);
    r.position.set(0, frameY, rz);
    r.castShadow = true;
    tableGroup.add(r);
  }

  // Sturdy legs + crossbars + subtle casters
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
    tableGroup.add(leg);

    const foot = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.03, 10)),
      darkMetalMat,
    );
    foot.position.set(lx, 0.015, lz);
    tableGroup.add(foot);
  }

  // Lower horizontal crossbars between legs
  const crossEndGeo = trackGeo(new THREE.BoxGeometry(TABLE_WIDTH - 0.32, 0.036, 0.036));
  for (const cz of [-TABLE_LENGTH / 2 + 0.34, TABLE_LENGTH / 2 - 0.34]) {
    const bar = new THREE.Mesh(crossEndGeo, darkMetalMat);
    bar.position.set(0, 0.22, cz);
    tableGroup.add(bar);
  }
  // Diagonal brace bars
  const centerBrace = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.04, 0.04, TABLE_LENGTH - 0.68)),
    darkMetalMat,
  );
  centerBrace.position.set(0, 0.22, 0);
  tableGroup.add(centerBrace);

  // Net posts & clamps (slightly wider than table width)
  const netTotalW = TABLE_WIDTH + 0.18;
  const postGeo = trackGeo(new THREE.BoxGeometry(0.028, NET_HEIGHT + 0.04, 0.028));
  for (const px of [-netTotalW / 2, netTotalW / 2]) {
    const post = new THREE.Mesh(postGeo, darkMetalMat);
    post.position.set(px, TABLE_HEIGHT + NET_HEIGHT / 2 - 0.005, 0);
    post.castShadow = true;
    tableGroup.add(post);

    const clamp = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.08, 0.075, 0.048)),
      darkMetalMat,
    );
    clamp.position.set(px + (px < 0 ? 0.03 : -0.03), TABLE_HEIGHT - 0.02, 0);
    tableGroup.add(clamp);
  }

  // Fine mesh translucent net plane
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
  tableGroup.add(netMesh);

  group.add(tableGroup);

  // =========================================================================
  // CHARACTER EDITOR TURNTABLE RING (positioned cleanly left-of-center)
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
        opacity: 0.95,
      }),
    ),
  );
  turntableRingMesh.rotation.x = -Math.PI / 2;
  turntableGroup.add(turntableRingMesh);

  group.add(turntableGroup);

  // =========================================================================
  // SUNLIT FLOATING DUST MOTES (subtle atmospheric depth)
  // =========================================================================
  const actualDust = Math.max(1, dustCount);
  const dustPositions = new Float32Array(actualDust * 3);
  for (let i = 0; i < actualDust; i++) {
    dustPositions[i * 3] = -3.8 + ((i * 73) % 100) * 0.068;
    dustPositions[i * 3 + 1] = 0.7 + ((i * 41) % 100) * 0.022;
    dustPositions[i * 3 + 2] = -3.2 + ((i * 29) % 100) * 0.058;
  }
  const dustGeo = trackGeo(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustMat = trackMat(
    new THREE.PointsMaterial({
      color: 0xfff3d4,
      size: 0.024,
      transparent: true,
      opacity: dustCount > 0 ? 0.34 : 0,
      depthWrite: false,
    }),
  );
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  group.add(dustPoints);

  return {
    group,
    tableGroup,
    netMesh,
    turntableGroup,
    turntableRingMesh,
    dustPoints,
    shadowPlane,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
