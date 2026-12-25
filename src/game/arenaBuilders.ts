import * as THREE from 'three';
import { MAX_DUST, buildModernRoom, type RoomBuildResult } from './roomBuilder';
import {
  NET_HEIGHT,
  TABLE_HEIGHT,
  TABLE_LENGTH,
  TABLE_THICKNESS,
  TABLE_WIDTH,
} from './rules';
import type { ProceduralTexturePack } from './textures';
import type { ArenaId, RoomLightingTheme } from './types';

function freezeStatic(obj: THREE.Object3D): void {
  obj.updateMatrix();
  obj.matrixAutoUpdate = false;
}

export interface ArenaLightingPreset {
  bgHex: number;
  fogHex: number;
  fogDensity: number;
  exposure: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  keyColor: number;
  keyIntensity: number;
  keyPos: [number, number, number];
  fillColor: number;
  fillIntensity: number;
  rimColor: number;
  rimIntensity: number;
  lampColor: number;
  lampIntensity: number;
  envIntensity: number;
}

export const ARENA_LIGHTING: Partial<Record<ArenaId, ArenaLightingPreset>> = {
  rooftop_night: {
    bgHex: 0x0d1528,
    fogHex: 0x101a30,
    fogDensity: 0.022,
    exposure: 1.15,
    hemiSky: 0x4c689a,
    hemiGround: 0x2a2433,
    hemiIntensity: 0.62,
    keyColor: 0xffd093,
    keyIntensity: 2.0,
    keyPos: [-4.5, 4.8, 2.2],
    fillColor: 0x6ea0e6,
    fillIntensity: 0.52,
    rimColor: 0xffb36b,
    rimIntensity: 0.78,
    lampColor: 0xffbe63,
    lampIntensity: 4.5,
    envIntensity: 0.34,
  },
  neon_loft: {
    bgHex: 0x161224,
    fogHex: 0x191428,
    fogDensity: 0.02,
    exposure: 1.12,
    hemiSky: 0x7a4b9e,
    hemiGround: 0x2c2030,
    hemiIntensity: 0.58,
    keyColor: 0xe9d8ff,
    keyIntensity: 1.9,
    keyPos: [-4.2, 3.8, 2.5],
    fillColor: 0x22d3ee,
    fillIntensity: 0.62,
    rimColor: 0xf472b6,
    rimIntensity: 0.85,
    lampColor: 0xff6ec7,
    lampIntensity: 4.2,
    envIntensity: 0.38,
  },
  sunny_park: {
    bgHex: 0x87ceeb,
    fogHex: 0xaeddf5,
    fogDensity: 0.012,
    exposure: 1.02,
    hemiSky: 0xbde8ff,
    hemiGround: 0x5c8042,
    hemiIntensity: 0.95,
    keyColor: 0xfff3d1,
    keyIntensity: 2.65,
    keyPos: [-7.5, 8.2, 3.8],
    fillColor: 0x99d1ff,
    fillIntensity: 0.48,
    rimColor: 0xfff8e2,
    rimIntensity: 0.45,
    lampColor: 0xffe49e,
    lampIntensity: 0.25,
    envIntensity: 0.65,
  },
};

function makeBrickTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#2d232b';
    ctx.fillRect(0, 0, 256, 256);
    const rows = 8;
    const cols = 4;
    const rh = 256 / rows;
    const cw = 256 / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let col = -1; col <= cols; col++) {
        const shade = ((r * 7 + col * 13) & 7) * 5;
        ctx.fillStyle = `rgb(${84 + shade}, ${44 + Math.floor(shade * 0.5)}, ${44 + Math.floor(shade * 0.4)})`;
        ctx.fillRect(col * cw + off + 3, r * rh + 3, cw - 6, rh - 6);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(5, 2);
  return t;
}

function makeGrassTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#4c8f3d';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 650; i++) {
      const x = (i * 73) % 256;
      const y = (i * 41) % 256;
      ctx.fillStyle = i % 3 === 0 ? '#5fa34d' : i % 3 === 1 ? '#3f7a32' : '#70b355';
      ctx.fillRect(x, y, 4, 8);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(14, 14);
  return t;
}

function makeCitySilhouetteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#091021');
    grad.addColorStop(0.65, '#172542');
    grad.addColorStop(1, '#263554');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    // Yıldızlar
    ctx.fillStyle = 'rgba(255,255,240,0.75)';
    for (let i = 0; i < 65; i++) {
      const sx = (i * 97) % 512;
      const sy = (i * 37) % 120;
      ctx.fillRect(sx, sy, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1);
    }
    // Uzak binalar
    for (let i = 0; i < 20; i++) {
      const bw = 18 + (i % 4) * 10;
      const bh = 55 + ((i * 29) % 125);
      const bx = i * 26 - 8;
      ctx.fillStyle = '#0c1324';
      ctx.fillRect(bx, 256 - bh, bw, bh);
      ctx.fillStyle = 'rgba(255, 208, 128, 0.72)';
      for (let wy = 256 - bh + 8; wy < 248; wy += 12) {
        for (let wx = bx + 4; wx < bx + bw - 5; wx += 7) {
          if ((wx + wy + i) % 3 !== 0) ctx.fillRect(wx, wy, 3, 5);
        }
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeStandardTable(
  tex: ProceduralTexturePack,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  darkMetalMat: THREE.Material,
): { tableGroup: THREE.Group; netMesh: THREE.Mesh; shadowPlane: THREE.Mesh } {
  const tableGroup = new THREE.Group();

  const shadowPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(TABLE_WIDTH * 1.5, TABLE_LENGTH * 1.24)),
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
  freezeStatic(shadowPlane);
  tableGroup.add(shadowPlane);

  const topSideMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x151921, roughness: 0.44, metalness: 0.28 }),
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
  }
  const crossEndGeo = trackGeo(new THREE.BoxGeometry(TABLE_WIDTH - 0.32, 0.036, 0.036));
  for (const cz of [-TABLE_LENGTH / 2 + 0.34, TABLE_LENGTH / 2 - 0.34]) {
    const bar = new THREE.Mesh(crossEndGeo, darkMetalMat);
    bar.position.set(0, 0.22, cz);
    freezeStatic(bar);
    tableGroup.add(bar);
  }

  const netTotalW = TABLE_WIDTH + 0.18;
  const postGeo = trackGeo(new THREE.BoxGeometry(0.028, NET_HEIGHT + 0.042, 0.028));
  for (const px of [-netTotalW / 2, netTotalW / 2]) {
    const post = new THREE.Mesh(postGeo, darkMetalMat);
    post.position.set(px, TABLE_HEIGHT + NET_HEIGHT / 2 - 0.005, 0);
    post.castShadow = true;
    freezeStatic(post);
    tableGroup.add(post);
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

  return { tableGroup, netMesh, shadowPlane };
}

function makeCommonShell(
  tex: ProceduralTexturePack,
  dustCount: number,
  dustHex: number,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
) {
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

  const clampedDust = Math.max(0, Math.min(MAX_DUST, dustCount));
  const dustPositions = new Float32Array(MAX_DUST * 3);
  for (let i = 0; i < MAX_DUST; i++) {
    dustPositions[i * 3] = -3.8 + ((i * 73) % 100) * 0.072;
    dustPositions[i * 3 + 1] = 0.7 + ((i * 41) % 100) * 0.028;
    dustPositions[i * 3 + 2] = -3.6 + ((i * 29) % 100) * 0.068;
  }
  const dustGeo = trackGeo(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  dustGeo.setDrawRange(0, clampedDust);
  const dustMat = trackMat(
    new THREE.PointsMaterial({
      color: dustHex,
      map: tex.dustMoteMap,
      size: 0.032,
      transparent: true,
      opacity: 0.25,
      alphaTest: 0.01,
      depthWrite: false,
    }),
  );
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.visible = clampedDust > 0;

  return { turntableGroup, turntableRingMesh, dustPoints };
}

function buildRooftopNight(
  tex: ProceduralTexturePack,
  dustCount: number,
): RoomBuildResult {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const ownTextures: THREE.Texture[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => { geometries.push(g); return g; };
  const trackMat = <T extends THREE.Material>(m: T): T => { materials.push(m); return m; };
  const trackTex = <T extends THREE.Texture>(t: T): T => { ownTextures.push(t); return t; };

  const darkMetalMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.38, metalness: 0.8 }));
  const concreteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b404c, roughness: 0.88, metalness: 0.05 }));
  const railGlassMat = trackMat(new THREE.MeshPhysicalMaterial({ color: 0x6ea0d8, transparent: true, opacity: 0.22, roughness: 0.15 }));
  const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.65 }));
  const bulbMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffd580 }));

  // Teras zemini
  const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.5, 0.2, 13.5)), concreteMat);
  deck.position.set(0, -0.1, 0);
  deck.receiveShadow = true;
  freezeStatic(deck);
  group.add(deck);

  // Şehir silüeti arka fonu
  const cityTex = trackTex(makeCitySilhouetteTexture());
  const cityMat = trackMat(new THREE.MeshBasicMaterial({ map: cityTex, side: THREE.DoubleSide }));
  const backBackdrop = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(24, 11)), cityMat);
  backBackdrop.position.set(0, 4.4, -9.2);
  freezeStatic(backBackdrop);
  group.add(backBackdrop);

  // Instanced uzak kuleler
  const towerCount = 12;
  const towerGeo = trackGeo(new THREE.BoxGeometry(1.1, 1, 1.1));
  const towerMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x101829, roughness: 0.85 }));
  const towers = new THREE.InstancedMesh(towerGeo, towerMat, towerCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < towerCount; i++) {
    const h = 2.6 + ((i * 37) % 10) * 0.42;
    dummy.position.set(-7.5 + i * 1.38, h / 2 - 0.6, -7.2 - (i % 3) * 0.9);
    dummy.scale.set(0.85 + (i % 3) * 0.25, h, 0.9);
    dummy.updateMatrix();
    towers.setMatrixAt(i, dummy.matrix);
  }
  towers.instanceMatrix.needsUpdate = true;
  towers.computeBoundingSphere();
  freezeStatic(towers);
  group.add(towers);

  // Cam balkon korkuluğu (arka + yanlar)
  const addRail = (x: number, z: number, lenX: number, lenZ: number) => {
    const panel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(lenX, 0.96, lenZ)), railGlassMat);
    panel.position.set(x, 0.5, z);
    freezeStatic(panel);
    group.add(panel);
    const topBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(lenX + 0.04, 0.055, lenZ + 0.04)), darkMetalMat);
    topBar.position.set(x, 1.0, z);
    freezeStatic(topBar);
    group.add(topBar);
  };
  addRail(0, -5.6, 9.6, 0.05);
  addRail(-4.8, -0.3, 0.05, 10.6);
  addRail(4.8, -0.3, 0.05, 10.6);

  // Pergola direkleri ve dize ışıklar (instanced ampuller)
  const postGeo = trackGeo(new THREE.BoxGeometry(0.11, 3.25, 0.11));
  for (const [px, pz] of [[-4.2, -4.6], [4.2, -4.6], [-4.2, 2.2], [4.2, 2.2]]) {
    const post = new THREE.Mesh(postGeo, darkMetalMat);
    post.position.set(px, 1.62, pz);
    freezeStatic(post);
    group.add(post);
  }
  const beamGeo = trackGeo(new THREE.BoxGeometry(8.5, 0.08, 0.09));
  for (const bz of [-4.6, -1.2, 2.2]) {
    const beam = new THREE.Mesh(beamGeo, woodMat);
    beam.position.set(0, 3.2, bz);
    freezeStatic(beam);
    group.add(beam);
  }
  const bulbGeo = trackGeo(new THREE.SphereGeometry(0.055, 8, 8));
  const bulbCount = 24;
  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbCount);
  let b = 0;
  for (const bz of [-4.6, -1.2, 2.2]) {
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      dummy.position.set(-3.7 + t * 7.4, 3.04 - Math.sin(t * Math.PI) * 0.24, bz);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      bulbs.setMatrixAt(b++, dummy.matrix);
    }
  }
  bulbs.instanceMatrix.needsUpdate = true;
  bulbs.computeBoundingSphere();
  freezeStatic(bulbs);
  group.add(bulbs);

  const { tableGroup, netMesh, shadowPlane } = makeStandardTable(tex, trackGeo, trackMat, darkMetalMat);
  group.add(tableGroup);
  const lightShaftsGroup = new THREE.Group();
  lightShaftsGroup.visible = false;
  group.add(lightShaftsGroup);
  const common = makeCommonShell(tex, dustCount, 0xffe4b3, trackGeo, trackMat);
  group.add(common.turntableGroup, common.dustPoints);

  return {
    group,
    tableGroup,
    netMesh,
    turntableGroup: common.turntableGroup,
    turntableRingMesh: common.turntableRingMesh,
    lightShaftsGroup,
    dustPoints: common.dustPoints,
    shadowPlane,
    applyTheme: (_theme: RoomLightingTheme) => {},
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      ownTextures.forEach((t) => t.dispose());
    },
  };
}

function buildNeonLoft(
  tex: ProceduralTexturePack,
  dustCount: number,
): RoomBuildResult {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const ownTextures: THREE.Texture[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => { geometries.push(g); return g; };
  const trackMat = <T extends THREE.Material>(m: T): T => { materials.push(m); return m; };
  const trackTex = <T extends THREE.Texture>(t: T): T => { ownTextures.push(t); return t; };

  const darkMetalMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x161622, roughness: 0.35, metalness: 0.82 }));
  const brickTex = trackTex(makeBrickTexture());
  const brickMat = trackMat(new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.9, metalness: 0.04 }));
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x614436,
      map: tex.parquetMap,
      roughness: 0.56,
      metalness: 0.08,
    }),
  );
  const pinkNeonMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf472b6 }));
  const cyanNeonMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x22d3ee }));

  const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(9.6, 13)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  freezeStatic(floor);
  group.add(floor);

  const backWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.6, 3.6, 0.2)), brickMat);
  backWall.position.set(0, 1.8, -5.8);
  backWall.receiveShadow = true;
  freezeStatic(backWall);
  group.add(backWall);

  for (const sx of [-4.7, 4.7]) {
    const sideWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.2, 3.6, 13)), brickMat);
    sideWall.position.set(sx, 1.8, 0.4);
    freezeStatic(sideWall);
    group.add(sideWall);
  }
  const ceil = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(9.6, 13)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x1a1524, roughness: 0.95 })),
  );
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(0, 3.55, 0.4);
  freezeStatic(ceil);
  group.add(ceil);

  // Tavan çelik kirişleri ve neon LED şeritleri
  const trussGeo = trackGeo(new THREE.BoxGeometry(9.4, 0.14, 0.14));
  const ledGeo = trackGeo(new THREE.BoxGeometry(5.6, 0.045, 0.045));
  for (let i = 0; i < 3; i++) {
    const tz = -3.8 + i * 2.8;
    const truss = new THREE.Mesh(trussGeo, darkMetalMat);
    truss.position.set(0, 3.35, tz);
    freezeStatic(truss);
    group.add(truss);
    const led = new THREE.Mesh(ledGeo, i % 2 === 0 ? pinkNeonMat : cyanNeonMat);
    led.position.set(0, 3.24, tz);
    freezeStatic(led);
    group.add(led);
  }

  // Arka duvarda yumuşak neon dikdörtgen çerçeve
  const hBar = trackGeo(new THREE.BoxGeometry(3.4, 0.055, 0.055));
  const vBar = trackGeo(new THREE.BoxGeometry(0.055, 1.45, 0.055));
  const topN = new THREE.Mesh(hBar, cyanNeonMat);
  topN.position.set(0, 2.35, -5.66);
  const botN = new THREE.Mesh(hBar, pinkNeonMat);
  botN.position.set(0, 0.9, -5.66);
  const leftN = new THREE.Mesh(vBar, pinkNeonMat);
  leftN.position.set(-1.7, 1.625, -5.66);
  const rightN = new THREE.Mesh(vBar, cyanNeonMat);
  rightN.position.set(1.7, 1.625, -5.66);
  [topN, botN, leftN, rightN].forEach((m) => { freezeStatic(m); group.add(m); });

  const { tableGroup, netMesh, shadowPlane } = makeStandardTable(tex, trackGeo, trackMat, darkMetalMat);
  group.add(tableGroup);
  const lightShaftsGroup = new THREE.Group();
  lightShaftsGroup.visible = false;
  group.add(lightShaftsGroup);
  const common = makeCommonShell(tex, dustCount, 0xf9a8d4, trackGeo, trackMat);
  group.add(common.turntableGroup, common.dustPoints);

  return {
    group,
    tableGroup,
    netMesh,
    turntableGroup: common.turntableGroup,
    turntableRingMesh: common.turntableRingMesh,
    lightShaftsGroup,
    dustPoints: common.dustPoints,
    shadowPlane,
    applyTheme: (_theme: RoomLightingTheme) => {},
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      ownTextures.forEach((t) => t.dispose());
    },
  };
}

function buildSunnyPark(
  tex: ProceduralTexturePack,
  dustCount: number,
): RoomBuildResult {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const ownTextures: THREE.Texture[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => { geometries.push(g); return g; };
  const trackMat = <T extends THREE.Material>(m: T): T => { materials.push(m); return m; };
  const trackTex = <T extends THREE.Texture>(t: T): T => { ownTextures.push(t); return t; };

  const darkMetalMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 0.42, metalness: 0.65 }));
  const grassTex = trackTex(makeGrassTexture());
  const grassMat = trackMat(new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.96, metalness: 0 }));
  const stonePadMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xcbc2b0, roughness: 0.92 }));
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.92 }));
  const foliageMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b7d34, roughness: 0.82 }));
  const benchWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.72 }));

  const ground = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(24, 36)), grassMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  freezeStatic(ground);
  group.add(ground);

  const patio = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.8, 3.9, 0.06, 28)), stonePadMat);
  patio.position.set(0, -0.02, 0);
  patio.receiveShadow = true;
  freezeStatic(patio);
  group.add(patio);

  // Park bankı (sağ arka)
  const bench = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.7, 0.08, 0.48)), benchWoodMat);
  bench.position.set(2.8, 0.45, -3.2);
  bench.rotation.y = -0.5;
  bench.castShadow = true;
  freezeStatic(bench);
  group.add(bench);

  // Instanced park ağaçları (gövde + taç)
  const treeCoords: Array<[number, number, number]> = [
    [-5.8, -5.5, 1.15],
    [-3.1, -7.2, 1.35],
    [0.8, -8.4, 1.2],
    [4.6, -6.5, 1.1],
    [6.4, -3.0, 1.25],
    [-6.6, -1.6, 1.05],
    [6.2, 1.8, 1.0],
    [-5.9, 3.1, 1.1],
  ];
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.24, 2.2, 8));
  const crownGeo = trackGeo(new THREE.DodecahedronGeometry(1.25, 1));
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
  const crowns = new THREE.InstancedMesh(crownGeo, foliageMat, treeCoords.length);
  const dummy = new THREE.Object3D();
  treeCoords.forEach(([x, z, s], i) => {
    dummy.position.set(x, 1.1 * s, z);
    dummy.scale.set(s, s, s);
    dummy.rotation.set(0, i * 0.9, 0);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, 2.65 * s, z);
    dummy.scale.set(s * 1.15, s * 0.95, s * 1.15);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);
  });
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  freezeStatic(trunks);
  freezeStatic(crowns);
  group.add(trunks, crowns);

  const { tableGroup, netMesh, shadowPlane } = makeStandardTable(tex, trackGeo, trackMat, darkMetalMat);
  group.add(tableGroup);
  const lightShaftsGroup = new THREE.Group();
  lightShaftsGroup.visible = false;
  group.add(lightShaftsGroup);
  const common = makeCommonShell(tex, dustCount, 0xfff8d6, trackGeo, trackMat);
  group.add(common.turntableGroup, common.dustPoints);

  return {
    group,
    tableGroup,
    netMesh,
    turntableGroup: common.turntableGroup,
    turntableRingMesh: common.turntableRingMesh,
    lightShaftsGroup,
    dustPoints: common.dustPoints,
    shadowPlane,
    applyTheme: (_theme: RoomLightingTheme) => {},
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      ownTextures.forEach((t) => t.dispose());
    },
  };
}

export function buildArenaEnvironment(
  arenaId: ArenaId,
  tex: ProceduralTexturePack,
  dustCount: number,
  showLightShafts: boolean,
): RoomBuildResult {
  switch (arenaId) {
    case 'rooftop_night':
      return buildRooftopNight(tex, dustCount);
    case 'neon_loft':
      return buildNeonLoft(tex, dustCount);
    case 'sunny_park':
      return buildSunnyPark(tex, dustCount);
    case 'living_room':
    default:
      return buildModernRoom(tex, dustCount, showLightShafts);
  }
}
