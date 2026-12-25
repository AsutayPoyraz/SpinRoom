import * as THREE from 'three';
import { ACHIEVEMENTS_CONFIG, type AchievementState } from './achievements';
import type { Profile } from './profile';

/** TV üstündeki duvar rafı: Can, Deniz, Kerem madalyaları, Şampiyona Kupası ve canlı başarım mini-kupaları. */
export function createTrophyShelf() {
  const group = new THREE.Group();
  group.position.set(0, 2.02, -5.68);
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const mat = (color: number, metalness: number, roughness: number) => {
    const m = new THREE.MeshStandardMaterial({ color, metalness, roughness });
    mats.push(m);
    return m;
  };
  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
    geos.push(geo);
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const locked = mat(0x3a3a40, 0.1, 0.9);
  const shelfMat = mat(0x5b3a24, 0, 0.7);
  add(group, new THREE.BoxGeometry(1.5, 0.035, 0.22), shelfMat);

  // Altın Kupa Rafı dekorasyonu aktifken görünen vurgulu çerçeve ve ışık şeridi
  const cabinetTrimGroup = new THREE.Group();
  const goldTrimMat = mat(0xe8be5a, 0.85, 0.24);
  const stripMat = new THREE.MeshStandardMaterial({
    color: 0xffebb0,
    emissive: 0xf5b942,
    emissiveIntensity: 1.4,
    roughness: 0.3,
  });
  mats.push(stripMat);
  add(cabinetTrimGroup, new THREE.BoxGeometry(1.6, 0.028, 0.25), goldTrimMat, 0, -0.008);
  add(cabinetTrimGroup, new THREE.BoxGeometry(0.03, 0.42, 0.24), goldTrimMat, -0.785, 0.19);
  add(cabinetTrimGroup, new THREE.BoxGeometry(0.03, 0.42, 0.24), goldTrimMat, 0.785, 0.19);
  add(cabinetTrimGroup, new THREE.BoxGeometry(1.6, 0.032, 0.24), goldTrimMat, 0, 0.41);
  add(cabinetTrimGroup, new THREE.BoxGeometry(1.48, 0.016, 0.03), stripMat, 0, 0.385);
  cabinetTrimGroup.visible = false;
  group.add(cabinetTrimGroup);

  const awards = [0x3fae5a, 0xf0a030, 0xd94040, 0xe6b94a].map((color, i) => {
    const item = new THREE.Group();
    item.position.x = -0.54 + i * 0.36;
    group.add(item);
    const shiny = mat(color, 0.75, 0.3);
    if (i < 3) {
      add(item, new THREE.CylinderGeometry(0.07, 0.085, 0.04, 16), shiny, 0, 0.04);
      add(item, new THREE.TorusGeometry(0.068, 0.016, 8, 24), shiny, 0, 0.14);
    } else {
      const profile = [[0, 0], [0.075, 0], [0.07, 0.025], [0.018, 0.045], [0.018, 0.1], [0.075, 0.15], [0.095, 0.25]];
      add(item, new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 20), shiny, 0, 0.018);
      shiny.side = THREE.DoubleSide;
    }
    return { item, shiny };
  });

  // Compact row of live achievement mini-plaques along the front edge
  const achNodes = ACHIEVEMENTS_CONFIG.map((def, i) => {
    const activeMat = new THREE.MeshStandardMaterial({
      color: def.colorHex,
      emissive: def.colorHex,
      emissiveIntensity: 0.55,
      metalness: 0.65,
      roughness: 0.28,
    });
    mats.push(activeMat);
    const x = -0.58 + i * 0.232;
    const mesh = add(group, new THREE.OctahedronGeometry(0.028, 0), locked, x, 0.052, 0.078);
    return { id: def.id, mesh, activeMat };
  });

  return {
    group,
    update(p: Profile, achievements?: AchievementState, championships = 0) {
      const open = [
        p.opponents.can.wins,
        p.opponents.deniz.wins,
        p.opponents.kerem.wins,
        p.trophies + championships,
      ];
      awards.forEach(({ item, shiny }, i) => {
        item.children.forEach((c) => ((c as THREE.Mesh).material = open[i] > 0 ? shiny : locked));
      });
      if (achievements) {
        achNodes.forEach(({ id, mesh, activeMat }) => {
          mesh.material = achievements.unlocked[id] ? activeMat : locked;
        });
      }
    },
    setCabinetHighlight(enabled: boolean) {
      cabinetTrimGroup.visible = enabled;
      shelfMat.color.setHex(enabled ? 0x6f4324 : 0x5b3a24);
    },
    dispose() {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
