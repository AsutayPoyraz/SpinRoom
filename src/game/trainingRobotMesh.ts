import * as THREE from 'three';
import { TABLE_HALF_L, TABLE_HEIGHT } from './rules';

export interface TrainingRobotMesh {
  group: THREE.Group;
  setBarrelYaw: (yawRad: number) => void;
  setActivePulse: (active: boolean, timeSec: number) => void;
  dispose: () => void;
}

/** Masa karşı ucunda duran, dispose-güvenli 3D top atıcı antrenman robotu. */
export function buildTrainingRobotMesh(): TrainingRobotMesh {
  const group = new THREE.Group();
  group.position.set(0, 0, -(TABLE_HALF_L + 0.34));
  group.visible = false;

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

  const darkMetal = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.65 }),
  );
  const accentBlue = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.35, metalness: 0.25 }),
  );
  const hopperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.25,
      metalness: 0.05,
      transparent: true,
      opacity: 0.72,
    }),
  );
  const ledMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 0.8,
      roughness: 0.3,
    }),
  );
  const ballMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.42, metalness: 0.02 }),
  );

  // Taban & ayak direği
  const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 0.05, 20)), darkMetal);
  base.position.y = 0.025;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const stand = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.036, 0.045, TABLE_HEIGHT + 0.14, 14)), darkMetal);
  stand.position.y = (TABLE_HEIGHT + 0.14) * 0.5;
  stand.castShadow = true;
  group.add(stand);

  // Dönen kafa + namlu
  const headPivot = new THREE.Group();
  headPivot.position.set(0, TABLE_HEIGHT + 0.26, 0.08);
  group.add(headPivot);

  const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.2, 0.22, 0.24)), darkMetal);
  body.castShadow = true;
  headPivot.add(body);

  const trim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.21, 0.04, 0.25)), accentBlue);
  trim.position.y = 0.06;
  headPivot.add(trim);

  const barrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.042, 0.052, 0.24, 16)), darkMetal);
  barrel.rotation.x = Math.PI * 0.5;
  barrel.position.set(0, 0.05, 0.18);
  barrel.castShadow = true;
  headPivot.add(barrel);

  const ledRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.048, 0.008, 8, 20)), ledMat);
  ledRing.position.set(0, 0.05, 0.305);
  headPivot.add(ledRing);

  // Şeffaf top haznesi + içinde birkaç görünür top
  const hopper = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.065, 0.22, 16)), hopperMat);
  hopper.position.set(0, 0.21, -0.02);
  headPivot.add(hopper);

  const ballGeo = trackGeo(new THREE.SphereGeometry(0.022, 10, 8));
  [
    [-0.03, 0.16, -0.02],
    [0.03, 0.16, -0.01],
    [0, 0.20, -0.04],
    [-0.02, 0.22, 0.01],
    [0.035, 0.23, 0.0],
  ].forEach(([bx, by, bz]) => {
    const b = new THREE.Mesh(ballGeo, ballMat);
    b.position.set(bx, by, bz);
    headPivot.add(b);
  });

  return {
    group,
    setBarrelYaw(yawRad: number) {
      headPivot.rotation.y = yawRad;
    },
    setActivePulse(active: boolean, timeSec: number) {
      if (active) {
        ledMat.color.setHex(0x22c55e);
        ledMat.emissive.setHex(0x22c55e);
        ledMat.emissiveIntensity = 0.9 + Math.sin(timeSec * 6.0) * 0.45;
      } else {
        ledMat.color.setHex(0xf59e0b);
        ledMat.emissive.setHex(0xf59e0b);
        ledMat.emissiveIntensity = 0.5;
      }
    },
    dispose() {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
