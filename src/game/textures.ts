import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureTexture(
  tex: THREE.CanvasTexture,
  maxAniso: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

export interface ProceduralTexturePack {
  parquetMap: THREE.CanvasTexture;
  parquetBump: THREE.CanvasTexture;
  parquetRough: THREE.CanvasTexture;
  plasterMap: THREE.CanvasTexture;
  plasterBump: THREE.CanvasTexture;
  tableMap: THREE.CanvasTexture;
  tableRough: THREE.CanvasTexture;
  netMap: THREE.CanvasTexture;
  woodSlatMap: THREE.CanvasTexture;
  rubberRedMap: THREE.CanvasTexture;
  rubberBlackMap: THREE.CanvasTexture;
  rubberBump: THREE.CanvasTexture;
  shadowDisc: THREE.CanvasTexture;
  turntableRing: THREE.CanvasTexture;
  cityWindowMap: THREE.CanvasTexture;
  artFrameMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTexturePack {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const created: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    created.push(t);
    return t;
  };

  // 1) Herringbone oak parquet floor
  const [pCanvas, pCtx] = makeCanvas(512, 512);
  const [pbCanvas, pbCtx] = makeCanvas(512, 512);
  const [prCanvas, prCtx] = makeCanvas(512, 512);

  pCtx.fillStyle = '#9f764e';
  pCtx.fillRect(0, 0, 512, 512);
  pbCtx.fillStyle = '#909090';
  pbCtx.fillRect(0, 0, 512, 512);
  prCtx.fillStyle = '#7c7c7c';
  prCtx.fillRect(0, 0, 512, 512);

  const plankW = 64;
  const plankH = 22;
  const palette = ['#b58a5e', '#a97e53', '#9d7249', '#bc9266', '#946a42', '#b08456'];

  // Deterministic pseudo-random helper
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  pCtx.save();
  pbCtx.save();
  prCtx.save();
  pCtx.translate(256, 256);
  pCtx.rotate(Math.PI / 4);
  pbCtx.translate(256, 256);
  pbCtx.rotate(Math.PI / 4);
  prCtx.translate(256, 256);
  prCtx.rotate(Math.PI / 4);

  for (let row = -20; row < 20; row++) {
    for (let col = -14; col < 14; col++) {
      const alt = (row + col) % 2 === 0;
      const x = col * plankW;
      const y = row * plankH;
      const w = alt ? plankW : plankH;
      const h = alt ? plankH : plankW;
      const baseColor = palette[Math.floor(rand() * palette.length)];

      pCtx.fillStyle = baseColor;
      pCtx.fillRect(x, y, w - 1.5, h - 1.5);

      // Subtle wood grain lines
      pCtx.strokeStyle = 'rgba(70, 44, 20, 0.16)';
      pCtx.lineWidth = 1;
      for (let g = 0; g < 4; g++) {
        pCtx.beginPath();
        if (alt) {
          const gy = y + 3 + g * 4.5 + rand() * 2;
          pCtx.moveTo(x + 1, gy);
          pCtx.lineTo(x + w - 2, gy);
        } else {
          const gx = x + 3 + g * 4.5 + rand() * 2;
          pCtx.moveTo(gx, y + 1);
          pCtx.lineTo(gx, y + h - 2);
        }
        pCtx.stroke();
      }

      // Groove in bump
      pbCtx.fillStyle = `rgb(${140 + Math.floor(rand() * 30)},${140 + Math.floor(rand() * 30)},${140 + Math.floor(rand() * 30)})`;
      pbCtx.fillRect(x, y, w - 2, h - 2);
      pbCtx.strokeStyle = '#383838';
      pbCtx.lineWidth = 1.6;
      pbCtx.strokeRect(x, y, w - 1, h - 1);

      // Roughness variation per plank (warm satin oak sheen)
      const rVal = Math.floor(110 + rand() * 52);
      prCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      prCtx.fillRect(x, y, w - 1.5, h - 1.5);
    }
  }
  pCtx.restore();
  pbCtx.restore();
  prCtx.restore();

  const parquetMap = track(configureTexture(new THREE.CanvasTexture(pCanvas), maxAniso, true, 5, 6));
  const parquetBump = track(configureTexture(new THREE.CanvasTexture(pbCanvas), maxAniso, false, 5, 6));
  const parquetRough = track(configureTexture(new THREE.CanvasTexture(prCanvas), maxAniso, false, 5, 6));

  // 2) Warm gray matte plaster wall (rich mid-warm tone matching references)
  const [wCanvas, wCtx] = makeCanvas(256, 256);
  const [wbCanvas, wbCtx] = makeCanvas(256, 256);
  wCtx.fillStyle = '#8b8378';
  wCtx.fillRect(0, 0, 256, 256);
  wbCtx.fillStyle = '#808080';
  wbCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 420; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const rad = 8 + rand() * 28;
    const tone = 124 + Math.floor(rand() * 34);
    const grad = wCtx.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, `rgba(${tone},${tone - 6},${tone - 13},0.2)`);
    grad.addColorStop(1, 'rgba(139,131,120,0)');
    wCtx.fillStyle = grad;
    wCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2);

    const bTone = 108 + Math.floor(rand() * 44);
    wbCtx.fillStyle = `rgba(${bTone},${bTone},${bTone},0.18)`;
    wbCtx.beginPath();
    wbCtx.arc(x, y, rad * 0.55, 0, Math.PI * 2);
    wbCtx.fill();
  }
  const plasterMap = track(configureTexture(new THREE.CanvasTexture(wCanvas), maxAniso, true, 2, 1));
  const plasterBump = track(configureTexture(new THREE.CanvasTexture(wbCanvas), maxAniso, false, 2, 1));

  // 3) Navy matte table tennis surface with crisp white border & center line
  const [tCanvas, tCtx] = makeCanvas(512, 1024);
  const [trCanvas, trCtx] = makeCanvas(512, 1024);

  tCtx.fillStyle = '#1b3152';
  tCtx.fillRect(0, 0, 512, 1024);
  trCtx.fillStyle = '#6c6c6c';
  trCtx.fillRect(0, 0, 512, 1024);

  // Subtle surface variation & light ball marks for realism
  for (let i = 0; i < 65; i++) {
    const sx = rand() * 512;
    const sy = rand() * 1024;
    const len = 18 + rand() * 85;
    tCtx.strokeStyle = `rgba(215, 226, 244, ${0.02 + rand() * 0.035})`;
    tCtx.lineWidth = 1.2 + rand() * 1.4;
    tCtx.beginPath();
    tCtx.moveTo(sx, sy);
    tCtx.lineTo(sx + (rand() - 0.5) * len, sy + (rand() - 0.5) * len);
    tCtx.stroke();

    trCtx.strokeStyle = `rgba(80, 80, 80, 0.25)`;
    trCtx.beginPath();
    trCtx.moveTo(sx, sy);
    trCtx.lineTo(sx + (rand() - 0.5) * len * 0.6, sy + (rand() - 0.5) * len * 0.6);
    trCtx.stroke();
  }

  // Soft darker edge vignette
  const tGrad = tCtx.createRadialGradient(256, 512, 120, 256, 512, 620);
  tGrad.addColorStop(0, 'rgba(72, 108, 154, 0.16)');
  tGrad.addColorStop(1, 'rgba(12, 22, 38, 0.22)');
  tCtx.fillStyle = tGrad;
  tCtx.fillRect(0, 0, 512, 1024);

  // Crisp ITTF white outer border & center service line
  tCtx.strokeStyle = '#eef2f6';
  tCtx.lineWidth = 10;
  tCtx.strokeRect(5, 5, 502, 1014);

  tCtx.fillStyle = '#e8edf3';
  tCtx.fillRect(254, 0, 4, 1024);

  const tableMap = track(configureTexture(new THREE.CanvasTexture(tCanvas), maxAniso, true, 1, 1));
  tableMap.wrapS = THREE.ClampToEdgeWrapping;
  tableMap.wrapT = THREE.ClampToEdgeWrapping;
  const tableRough = track(configureTexture(new THREE.CanvasTexture(trCanvas), maxAniso, false, 1, 1));
  tableRough.wrapS = THREE.ClampToEdgeWrapping;
  tableRough.wrapT = THREE.ClampToEdgeWrapping;

  // 4) Fine mesh net texture with white top tape
  const [nCanvas, nCtx] = makeCanvas(512, 128);
  nCtx.clearRect(0, 0, 512, 128);
  nCtx.strokeStyle = 'rgba(22, 26, 32, 0.84)';
  nCtx.lineWidth = 2;
  for (let x = 0; x <= 512; x += 8) {
    nCtx.beginPath();
    nCtx.moveTo(x, 16);
    nCtx.lineTo(x, 128);
    nCtx.stroke();
  }
  for (let y = 16; y <= 128; y += 8) {
    nCtx.beginPath();
    nCtx.moveTo(0, y);
    nCtx.lineTo(512, y);
    nCtx.stroke();
  }
  nCtx.fillStyle = '#f2f4f7';
  nCtx.fillRect(0, 0, 512, 18);
  nCtx.fillStyle = '#d8dee6';
  nCtx.fillRect(0, 16, 512, 3);
  const netMap = track(configureTexture(new THREE.CanvasTexture(nCanvas), maxAniso, true, 1, 1));
  netMap.wrapS = THREE.ClampToEdgeWrapping;
  netMap.wrapT = THREE.ClampToEdgeWrapping;

  // 5) Vertical warm oak slat wood grain
  const [wsCanvas, wsCtx] = makeCanvas(128, 512);
  wsCtx.fillStyle = '#7e5637';
  wsCtx.fillRect(0, 0, 128, 512);
  for (let x = 0; x < 128; x += 3) {
    const shade = 95 + Math.floor(rand() * 38);
    wsCtx.fillStyle = `rgba(${shade},${Math.floor(shade * 0.67)},${Math.floor(shade * 0.41)},0.35)`;
    wsCtx.fillRect(x, 0, 2, 512);
  }
  const woodSlatMap = track(configureTexture(new THREE.CanvasTexture(wsCanvas), maxAniso, true, 1, 1));

  // 6) Racket red & black fine rubber dimple texture
  const [rrCanvas, rrCtx] = makeCanvas(256, 256);
  const [rbCanvas, rbCtx] = makeCanvas(256, 256);
  const [rbmCanvas, rbmCtx] = makeCanvas(256, 256);
  rrCtx.fillStyle = '#bf3833';
  rrCtx.fillRect(0, 0, 256, 256);
  rbCtx.fillStyle = '#202226';
  rbCtx.fillRect(0, 0, 256, 256);
  rbmCtx.fillStyle = '#808080';
  rbmCtx.fillRect(0, 0, 256, 256);
  for (let y = 2; y < 256; y += 5) {
    for (let x = 2; x < 256; x += 5) {
      rrCtx.fillStyle = 'rgba(255, 110, 95, 0.14)';
      rrCtx.fillRect(x, y, 2, 2);
      rbCtx.fillStyle = 'rgba(90, 96, 108, 0.16)';
      rbCtx.fillRect(x, y, 2, 2);
      rbmCtx.fillStyle = '#a8a8a8';
      rbmCtx.fillRect(x, y, 2, 2);
    }
  }
  const rubberRedMap = track(configureTexture(new THREE.CanvasTexture(rrCanvas), maxAniso, true, 1, 1));
  const rubberBlackMap = track(configureTexture(new THREE.CanvasTexture(rbCanvas), maxAniso, true, 1, 1));
  const rubberBump = track(configureTexture(new THREE.CanvasTexture(rbmCanvas), maxAniso, false, 1, 1));

  // 7) Soft radial contact shadow decal
  const [sdCanvas, sdCtx] = makeCanvas(128, 128);
  const sdGrad = sdCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  sdGrad.addColorStop(0, 'rgba(18, 14, 10, 0.56)');
  sdGrad.addColorStop(0.55, 'rgba(18, 14, 10, 0.22)');
  sdGrad.addColorStop(1, 'rgba(18, 14, 10, 0)');
  sdCtx.fillStyle = sdGrad;
  sdCtx.fillRect(0, 0, 128, 128);
  const shadowDisc = track(configureTexture(new THREE.CanvasTexture(sdCanvas), maxAniso, true, 1, 1));
  shadowDisc.wrapS = THREE.ClampToEdgeWrapping;
  shadowDisc.wrapT = THREE.ClampToEdgeWrapping;

  // 8) Glowing cyan turntable ring for Character Editor
  const [trngCanvas, trngCtx] = makeCanvas(512, 512);
  trngCtx.clearRect(0, 0, 512, 512);
  const cx = 256;
  const cy = 256;
  // Soft inner glow
  const rGlow = trngCtx.createRadialGradient(cx, cy, 135, cx, cy, 232);
  rGlow.addColorStop(0, 'rgba(120, 220, 255, 0)');
  rGlow.addColorStop(0.65, 'rgba(120, 220, 255, 0.16)');
  rGlow.addColorStop(0.76, 'rgba(195, 240, 255, 0.55)');
  rGlow.addColorStop(0.84, 'rgba(95, 200, 255, 0.18)');
  rGlow.addColorStop(1, 'rgba(95, 200, 255, 0)');
  trngCtx.fillStyle = rGlow;
  trngCtx.fillRect(0, 0, 512, 512);

  // Crisp bright outer ring
  trngCtx.strokeStyle = 'rgba(225, 248, 255, 0.92)';
  trngCtx.lineWidth = 4;
  trngCtx.beginPath();
  trngCtx.arc(cx, cy, 186, 0, Math.PI * 2);
  trngCtx.stroke();

  // Subtle dashed tick ring
  trngCtx.strokeStyle = 'rgba(170, 232, 255, 0.72)';
  trngCtx.lineWidth = 3;
  for (let a = 0; a < 72; a++) {
    const ang = (a / 72) * Math.PI * 2;
    const r0 = 160;
    const r1 = a % 6 === 0 ? 176 : 169;
    trngCtx.beginPath();
    trngCtx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
    trngCtx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
    trngCtx.stroke();
  }
  // Curved rotation indicator arcs
  trngCtx.strokeStyle = 'rgba(220, 245, 255, 0.85)';
  trngCtx.lineWidth = 3.5;
  trngCtx.beginPath();
  trngCtx.arc(cx, cy, 208, -0.35, 0.35);
  trngCtx.stroke();
  trngCtx.beginPath();
  trngCtx.arc(cx, cy, 208, Math.PI - 0.35, Math.PI + 0.35);
  trngCtx.stroke();

  const turntableRing = track(configureTexture(new THREE.CanvasTexture(trngCanvas), maxAniso, true, 1, 1));
  turntableRing.wrapS = THREE.ClampToEdgeWrapping;
  turntableRing.wrapT = THREE.ClampToEdgeWrapping;

  // 9) Bright sunny afternoon European courtyard/street backdrop seen through left windows
  const [cwCanvas, cwCtx] = makeCanvas(512, 256);
  const skyGrad = cwCtx.createLinearGradient(0, 0, 0, 256);
  skyGrad.addColorStop(0, '#eef5fb');
  skyGrad.addColorStop(0.55, '#fdfaf1');
  skyGrad.addColorStop(1, '#dce3d5');
  cwCtx.fillStyle = skyGrad;
  cwCtx.fillRect(0, 0, 512, 256);
  // Distant warm facades
  cwCtx.fillStyle = '#e7dfd3';
  cwCtx.fillRect(20, 72, 130, 140);
  cwCtx.fillStyle = '#dfd7cb';
  cwCtx.fillRect(190, 55, 160, 155);
  cwCtx.fillStyle = '#ebe4d8';
  cwCtx.fillRect(380, 65, 130, 145);
  // Subtle sunlit foliage silhouettes
  cwCtx.fillStyle = '#b4c58e';
  for (let i = 0; i < 16; i++) {
    cwCtx.beginPath();
    cwCtx.arc(i * 36 + 10, 205 - Math.sin(i * 1.4) * 28, 32 + (i % 3) * 10, 0, Math.PI * 2);
    cwCtx.fill();
  }
  cwCtx.fillStyle = '#c9d7a3';
  for (let i = 0; i < 12; i++) {
    cwCtx.beginPath();
    cwCtx.arc(i * 46 + 20, 218, 28, 0, Math.PI * 2);
    cwCtx.fill();
  }
  const cityWindowMap = track(configureTexture(new THREE.CanvasTexture(cwCanvas), maxAniso, true, 1, 1));
  cityWindowMap.wrapS = THREE.ClampToEdgeWrapping;
  cityWindowMap.wrapT = THREE.ClampToEdgeWrapping;

  // 10) Minimalist framed wall art
  const [afCanvas, afCtx] = makeCanvas(256, 320);
  afCtx.fillStyle = '#eae4da';
  afCtx.fillRect(0, 0, 256, 320);
  afCtx.fillStyle = '#c5ad93';
  afCtx.beginPath();
  afCtx.arc(110, 140, 72, 0, Math.PI * 2);
  afCtx.fill();
  afCtx.fillStyle = '#796759';
  afCtx.fillRect(105, 165, 96, 108);
  afCtx.fillStyle = '#dfd5c8';
  afCtx.beginPath();
  afCtx.moveTo(45, 250);
  afCtx.lineTo(135, 125);
  afCtx.lineTo(210, 250);
  afCtx.closePath();
  afCtx.fill();
  const artFrameMap = track(configureTexture(new THREE.CanvasTexture(afCanvas), maxAniso, true, 1, 1));
  artFrameMap.wrapS = THREE.ClampToEdgeWrapping;
  artFrameMap.wrapT = THREE.ClampToEdgeWrapping;

  return {
    parquetMap,
    parquetBump,
    parquetRough,
    plasterMap,
    plasterBump,
    tableMap,
    tableRough,
    netMap,
    woodSlatMap,
    rubberRedMap,
    rubberBlackMap,
    rubberBump,
    shadowDisc,
    turntableRing,
    cityWindowMap,
    artFrameMap,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}
