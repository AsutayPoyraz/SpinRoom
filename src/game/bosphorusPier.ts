import * as THREE from 'three';
import { computeDeckWetnessProps } from './exteriorAtmosphere';

export interface BosphorusPierHandle {
  group: THREE.Group;
  update: (dt: number, elapsed: number) => void;
  setWetness: (wetness01: number) => void;
  triggerTeaSip: () => void;
  dispose: () => void;
}

/**
 * Builds the walkable exterior Bosphorus yalı pier extending off the left
 * panoramic sliding glass door bay (x: -7.1..-4.2, z: -1.9..+2.2).
 * Includes safety glass balustrades, moored bobbing wooden boat,
 * 4 gliding seagulls, and a Turkish tea tray bistro table.
 */
export function buildBosphorusPier(): BosphorusPierHandle {
  const group = new THREE.Group();
  group.name = 'bosphorusPier';

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // Teak deck plank canvas texture (lightweight procedural albedo)
  const deckCanvas = document.createElement('canvas');
  deckCanvas.width = 512;
  deckCanvas.height = 512;
  const dCtx = deckCanvas.getContext('2d')!;
  dCtx.fillStyle = '#6c492e';
  dCtx.fillRect(0, 0, 512, 512);
  const plankCount = 12;
  const plankH = 512 / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const shade = (i % 3 === 0 ? 10 : i % 2 === 0 ? -8 : 3);
    dCtx.fillStyle = `rgb(${108 + shade}, ${74 + Math.round(shade * 0.7)}, ${48 + Math.round(shade * 0.5)})`;
    dCtx.fillRect(0, i * plankH + 2, 512, plankH - 3);
    dCtx.fillStyle = '#2c1c10';
    dCtx.fillRect(0, i * plankH, 512, 2);
  }
  const deckTex = new THREE.CanvasTexture(deckCanvas);
  deckTex.colorSpace = THREE.SRGBColorSpace;
  deckTex.wrapS = THREE.RepeatWrapping;
  deckTex.wrapT = THREE.RepeatWrapping;
  deckTex.repeat.set(2, 2);

  const deckMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: deckTex,
      roughness: 0.78,
      metalness: 0.04,
    }),
  );
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1b1f24',
      roughness: 0.36,
      metalness: 0.82,
    }),
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#c9a156',
      roughness: 0.28,
      metalness: 0.88,
    }),
  );
  const glassRailMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#d8e8f2',
      transparent: true,
      opacity: 0.22,
      roughness: 0.08,
      metalness: 0.1,
      depthWrite: false,
    }),
  );

  // Main walkable pier deck flush with living room threshold
  const deckW = 2.9; // x: -7.1 .. -4.2
  const deckD = 4.1; // z: -1.9 .. +2.2
  const deckCenterX = -5.65;
  const deckCenterZ = 0.15;

  const deck = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(deckW, 0.16, deckD)),
    deckMat,
  );
  deck.position.set(deckCenterX, -0.09, deckCenterZ);
  deck.receiveShadow = true;
  group.add(deck);

  // Support pilings reaching down into Bosphorus water
  const pilingGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 1.9, 10));
  const pilingMat = trackMat(new THREE.MeshStandardMaterial({ color: '#3b2b1e', roughness: 0.9 }));
  for (const px of [-6.9, -5.65]) {
    for (const pz of [-1.7, 0.15, 2.0]) {
      const p = new THREE.Mesh(pilingGeo, pilingMat);
      p.position.set(px, -1.06, pz);
      group.add(p);
    }
  }

  // Safety glass balustrades + black steel handrails
  const railH = 1.02;
  const addBalustrade = (x: number, z: number, len: number, rotY: number) => {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    grp.rotation.y = rotY;
    const glass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len, railH - 0.12, 0.03)), glassRailMat);
    glass.position.y = (railH - 0.12) / 2 + 0.05;
    const topRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len + 0.06, 0.045, 0.065)), steelMat);
    topRail.position.y = railH;
    const postGeo = trackGeo(new THREE.BoxGeometry(0.055, railH, 0.055));
    const postL = new THREE.Mesh(postGeo, steelMat);
    postL.position.set(-len / 2, railH / 2, 0);
    const postR = new THREE.Mesh(postGeo, steelMat);
    postR.position.set(len / 2, railH / 2, 0);
    const postMid = new THREE.Mesh(postGeo, steelMat);
    postMid.position.set(0, railH / 2, 0);
    grp.add(glass, topRail, postL, postR, postMid);
    group.add(grp);
  };

  addBalustrade(-7.07, deckCenterZ, deckD, Math.PI / 2); // outer sea edge
  addBalustrade(deckCenterX, -1.87, deckW, 0); // north edge
  addBalustrade(deckCenterX, 2.17, deckW, 0); // south edge

  // Subtle warm bollard lantern on outer corner
  const lanternPost = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.05, 0.68, 12)), steelMat);
  lanternPost.position.set(-6.75, 0.34, -1.55);
  const lanternGlow = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 0.18, 12)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffdf9a',
        emissive: '#ffb84d',
        emissiveIntensity: 1.4,
        roughness: 0.2,
      }),
    ),
  );
  lanternGlow.position.set(-6.75, 0.72, -1.55);
  group.add(lanternPost, lanternGlow);

  // Bistro side table + Turkish tea tray ([E] interaction)
  const bistro = new THREE.Group();
  bistro.name = 'pierTeaTable';
  bistro.position.set(-5.9, 0, 1.35);

  const tableBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 0.04, 18)), steelMat);
  tableBase.position.y = 0.02;
  const tableStem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.032, 0.038, 0.68, 14)), steelMat);
  tableStem.position.y = 0.36;
  const tableTop = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.36, 0.34, 0.035, 22)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#4d311f', roughness: 0.55 })),
  );
  tableTop.position.y = 0.71;
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;

  // Brass tea tray + two tulip tea glasses
  const tray = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.21, 0.19, 0.014, 24)), brassMat);
  tray.position.y = 0.735;
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#eaf3f8',
      transparent: true,
      opacity: 0.55,
      roughness: 0.08,
    }),
  );
  const teaMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#9c2c12', roughness: 0.18 }),
  );
  const teaGlasses: THREE.Group[] = [];
  for (const [gx, gz] of [[-0.075, 0.02], [0.068, -0.04]]) {
    const gg = new THREE.Group();
    gg.position.set(gx, 0.742, gz);
    const body = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.028, 0.022, 0.088, 12)), glassMat);
    body.position.y = 0.044;
    const fill = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.023, 0.02, 0.056, 10)), teaMat);
    fill.position.y = 0.034;
    const plate = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.044, 0.03, 0.008, 14)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#f3f1ed', roughness: 0.25 })),
    );
    gg.add(plate, body, fill);
    bistro.add(gg);
    teaGlasses.push(gg);
  }
  bistro.add(tableBase, tableStem, tableTop, tray);
  group.add(bistro);

  // Subtle tea steam puffs
  const steamPuffs: THREE.Mesh[] = [];
  const steamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    }),
  );
  const steamGeo = trackGeo(new THREE.SphereGeometry(0.028, 8, 8));
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Mesh(steamGeo, steamMat);
    s.position.set(-5.9 + (i % 2 === 0 ? -0.075 : 0.068), 0.85 + i * 0.06, 1.35 + (i % 2 === 0 ? 0.02 : -0.04));
    group.add(s);
    steamPuffs.push(s);
  }

  // Moored bobbing low-poly wooden Bosphorus boat ("sandal") off the pier
  const boat = new THREE.Group();
  boat.name = 'bosphorusBoat';
  boat.position.set(-9.6, -1.42, -0.3);
  boat.rotation.y = 0.22;
  const hullWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f0ece4', roughness: 0.58 }));
  const hullTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1b4f78', roughness: 0.52 }));
  const woodBenchMat = trackMat(new THREE.MeshStandardMaterial({ color: '#7a4f2c', roughness: 0.72 }));

  const hull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.15, 0.42, 3.1)), hullWhiteMat);
  const bow = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.82, 1.1, 4)), hullWhiteMat);
  bow.rotation.x = -Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1.0, 1.0, 0.46);
  bow.position.set(0, 0.04, -2.05);
  const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.19, 0.09, 3.14)), hullTrimMat);
  stripe.position.y = 0.14;
  const bench1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.02, 0.06, 0.28)), woodBenchMat);
  bench1.position.set(0, 0.18, -0.55);
  const bench2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.02, 0.06, 0.28)), woodBenchMat);
  bench2.position.set(0, 0.18, 0.65);
  const cabinRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.75, 0.05, 0.9)), woodBenchMat);
  cabinRoof.position.set(0, 0.62, 0.1);
  boat.add(hull, bow, stripe, bench1, bench2, cabinRoof);
  group.add(boat);

  // 4 gliding seagulls circling over the Bosphorus
  interface GullRig {
    pivot: THREE.Group;
    wingL: THREE.Mesh;
    wingR: THREE.Mesh;
    radius: number;
    speed: number;
    height: number;
    phase: number;
    centerX: number;
    centerZ: number;
  }
  const gulls: GullRig[] = [];
  const gullMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#f5f6f8', side: THREE.DoubleSide }),
  );
  const wingGeo = trackGeo(new THREE.PlaneGeometry(0.36, 0.11));
  const bodyGeo = trackGeo(new THREE.ConeGeometry(0.045, 0.24, 6));
  for (let i = 0; i < 4; i++) {
    const pivot = new THREE.Group();
    const gBody = new THREE.Mesh(bodyGeo, gullMat);
    gBody.rotation.x = Math.PI / 2;
    const wingL = new THREE.Mesh(wingGeo, gullMat);
    wingL.position.set(-0.18, 0, 0);
    wingL.rotation.x = -Math.PI / 2;
    const wingR = new THREE.Mesh(wingGeo, gullMat);
    wingR.position.set(0.18, 0, 0);
    wingR.rotation.x = -Math.PI / 2;
    pivot.add(gBody, wingL, wingR);
    group.add(pivot);
    gulls.push({
      pivot,
      wingL,
      wingR,
      radius: 10 + i * 3.8,
      speed: 0.22 + i * 0.05,
      height: 3.2 + (i % 3) * 1.4,
      phase: i * 1.57,
      centerX: -19 - i * 2,
      centerZ: -4 + i * 2.5,
    });
  }

  let teaSipTimer = 0;
  let wetnessCurrent = 0;
  let wetnessTarget = 0;
  const setWetness = (wetness01: number) => {
    wetnessTarget = Math.max(0, Math.min(1, wetness01));
  };

  const triggerTeaSip = () => {
    teaSipTimer = 1.6;
  };

  const update = (dt: number, elapsed: number) => {
    const safeDt = Math.min(0.08, Math.max(0, dt));
    if (Math.abs(wetnessTarget - wetnessCurrent) > 0.002) {
      wetnessCurrent += (wetnessTarget - wetnessCurrent) * (1 - Math.exp(-1.8 * safeDt));
      const p = computeDeckWetnessProps(wetnessCurrent);
      deckMat.roughness = p.roughness;
      deckMat.metalness = p.metalness;
      deckMat.color.setRGB(p.tintScale, p.tintScale, p.tintScale * 1.01);
    }
    // Gentle Bosphorus boat bobbing & rolling
    boat.position.y = -1.42 + Math.sin(elapsed * 1.15) * 0.09;
    boat.rotation.z = Math.sin(elapsed * 0.85) * 0.045;
    boat.rotation.x = Math.cos(elapsed * 0.65) * 0.025;

    // Gliding seagulls
    for (let i = 0; i < gulls.length; i++) {
      const g = gulls[i];
      const ang = elapsed * g.speed + g.phase;
      const gx = g.centerX + Math.cos(ang) * g.radius;
      const gz = g.centerZ + Math.sin(ang) * g.radius;
      const gy = g.height + Math.sin(elapsed * 0.9 + g.phase) * 0.55;
      g.pivot.position.set(gx, gy, gz);
      g.pivot.rotation.y = -ang + Math.PI;
      const flap = Math.sin(elapsed * 5.2 + g.phase * 2) * 0.38;
      g.wingL.rotation.z = flap;
      g.wingR.rotation.z = -flap;
    }

    // Rising subtle tea steam
    for (let i = 0; i < steamPuffs.length; i++) {
      const sp = steamPuffs[i];
      const p = ((elapsed * 0.35 + i * 0.25) % 1);
      sp.position.y = 0.84 + p * 0.32;
      const s = 0.65 + p * 0.9;
      sp.scale.setScalar(s);
    }

    // Tea glass celebratory gentle clink/lift on [E]
    if (teaSipTimer > 0) {
      teaSipTimer = Math.max(0, teaSipTimer - dt);
      const lift = Math.sin((teaSipTimer / 1.6) * Math.PI) * 0.065;
      teaGlasses[0].position.y = 0.742 + lift;
      teaGlasses[1].position.y = 0.742 + lift * 0.4;
    } else {
      teaGlasses[0].position.y = 0.742;
      teaGlasses[1].position.y = 0.742;
    }
  };

  const dispose = () => {
    deckTex.dispose();
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  };

  return { group, update, setWetness, triggerTeaSip, dispose };
}
