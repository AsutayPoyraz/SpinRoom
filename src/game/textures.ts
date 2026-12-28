import { TABLE_THEMES } from './data';
import type { TableTheme } from './types';
import * as THREE from 'three';
import {
  createFabricWeaveTextures,
  createHairStrandBumpTexture,
  createLeafCardTexture,
  createWalnutWoodTexture,
} from './characterTextures';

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
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export type BallTextureVariant = 'white' | 'orange';

/**
 * Spin okunsun diye dalgalı dikiş + iki yanda farklı işaret (3 yıldız / marka).
 * Sahibi çağırandır: değişimde ve unmount'ta dispose() edilmelidir.
 */
export function createBallTexture(variant: BallTextureVariant, maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  const white = variant === 'white';
  ctx.fillStyle = white ? '#fafbfc' : '#ff8a24';
  ctx.fillRect(0, 0, 512, 256);
  const ink = white ? '#14233c' : '#241005';

  // Dikiş: her eksende dönüş fark edilsin diye dalgalı
  ctx.strokeStyle = white ? '#e11d48' : '#fff7ed';
  ctx.lineWidth = 7;
  ctx.beginPath();
  for (let x = 0; x <= 512; x += 4) {
    const y = 128 + Math.sin((x / 512) * Math.PI * 4) * 34;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 34px system-ui, sans-serif';
  ctx.fillText('★★★', 128, 60);
  ctx.font = '800 28px system-ui, sans-serif';
  ctx.fillText('SPIN 40+', 384, 196);
  ctx.beginPath();
  ctx.arc(384, 66, 13, 0, Math.PI * 2);
  ctx.fill();

  const tex = configureTexture(new THREE.CanvasTexture(canvas), maxAniso, true, 1, 1);
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Masa yüzeyi + çizgileri. Tema değişince yeniden üretilir; eskisini çağıran dispose eder. */
export function createTableMap(theme: TableTheme, maxAniso: number): THREE.CanvasTexture {
  const { surface, line } = TABLE_THEMES[theme];
  const [canvas, ctx] = makeCanvas(1024, 1024);
  ctx.fillStyle = surface;
  ctx.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 160; i++) {
    const sx = Math.random() * 1024;
    const sy = Math.random() * 1024;
    ctx.strokeStyle = `rgba(225, 232, 244, ${0.012 + Math.random() * 0.028})`;
    ctx.lineWidth = 1.2 + Math.random() * 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (Math.random() - 0.5) * 180, sy + (Math.random() - 0.5) * 180);
    ctx.stroke();
  }
  const grad = ctx.createRadialGradient(512, 512, 160, 512, 512, 720);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.05)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.24)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 1024);
  ctx.strokeStyle = line;
  ctx.lineWidth = 16;
  ctx.strokeRect(8, 8, 1008, 1008);
  ctx.fillStyle = line;
  ctx.fillRect(509, 0, 6, 1024);
  const tex = configureTexture(new THREE.CanvasTexture(canvas), maxAniso, true, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Clean configuration interface so real external PBR textures placed in /public/textures/
 * can be swapped directly into the room materials later if desired.
 */
export interface ProceduralTexturePack {
  parquetMap: THREE.CanvasTexture;
  parquetBump: THREE.CanvasTexture;
  parquetRough: THREE.CanvasTexture;
  plasterMap: THREE.CanvasTexture;
  plasterBump: THREE.CanvasTexture;
  plasterRough: THREE.CanvasTexture;
  tableMap: THREE.CanvasTexture;
  tableRough: THREE.CanvasTexture;
  netMap: THREE.CanvasTexture;
  woodSlatMap: THREE.CanvasTexture;
  woodSlatBump: THREE.CanvasTexture;
  rubberRedMap: THREE.CanvasTexture;
  rubberBlackMap: THREE.CanvasTexture;
  rubberBump: THREE.CanvasTexture;
  shadowDisc: THREE.CanvasTexture;
  bounceMarkMap: THREE.CanvasTexture;
  dustMoteMap: THREE.CanvasTexture;
  turntableRing: THREE.CanvasTexture;
  cityWindowMap: THREE.CanvasTexture;
  artFrameMap: THREE.CanvasTexture;
  fabricBump: THREE.CanvasTexture;
  fabricRough: THREE.CanvasTexture;
  walnutWoodMap: THREE.CanvasTexture;
  hairStrandBump: THREE.CanvasTexture;
  leafCardMap: THREE.CanvasTexture;
  tvScreenCanvas: HTMLCanvasElement;
  tvScreenMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface TvScoreboardData {
  opponentName: string;
  opponentLevel: string;
  opponentColor: string;
  opponentScore: number;
  playerScore: number;
  opponentSets?: number;
  playerSets?: number;
  matchFormat?: 'single' | 'bo3' | 'bo5';
  letReplay?: boolean;
  targetScore: number;
  server: 'player' | 'opponent';
  phase: 'servis' | 'ralli' | 'top_alma' | 'bitti';
  winner: 'player' | 'opponent' | null;
  mode: 'title' | 'playing' | 'paused' | 'gameover' | 'editor';
}

export function updateTvScoreboard(
  canvas: HTMLCanvasElement,
  tex: THREE.CanvasTexture,
  data: TvScoreboardData,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  // Crisp broadcast scoreboard backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0a111d');
  bg.addColorStop(1, '#131f33');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Top header bar
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fillRect(0, 0, w, 46);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.fillRect(0, 46, w, 2);

  ctx.fillStyle = '#93c5fd';
  ctx.font = '700 18px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('SPINROOM ARENA', 22, 24);

  const fmtTag = data.matchFormat === 'bo3' ? 'BO3 · ' : data.matchFormat === 'bo5' ? 'BO5 · ' : '';
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 16px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${fmtTag}HEDEF ${data.targetScore}`, w - 22, 24);

  const phaseText =
    data.letReplay
      ? 'LET — SERVİS TEKRARI'
      : data.mode === 'title'
        ? 'HAZIR'
        : data.mode === 'paused'
          ? 'DURAKLATILDI'
          : data.phase === 'bitti'
            ? data.winner === 'player'
              ? 'KAZANDIN!'
              : `${data.opponentName.toUpperCase()} KAZANDI`
            : data.phase === 'ralli'
              ? 'CANLI RALLİ'
              : data.phase === 'top_alma'
                ? 'TOP ALINIYOR'
                : data.server === 'player'
                  ? 'SERVİS: SİZ'
                  : `SERVİS: ${data.opponentName.toUpperCase()}`;

  // Opponent Panel (left)
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.fillRect(22, 66, 206, 152);
  ctx.fillStyle = data.opponentColor;
  ctx.fillRect(22, 66, 6, 152);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(data.opponentName.toUpperCase(), 128, 94);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 13px system-ui, -apple-system, sans-serif';
  ctx.fillText(data.opponentLevel.toUpperCase(), 128, 115);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 70px system-ui, -apple-system, sans-serif';
  ctx.fillText(String(data.opponentScore), 128, 174);

  if (data.mode !== 'title' && data.server === 'opponent' && data.phase !== 'bitti') {
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(208, 86, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Player Panel (right)
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.fillRect(w - 228, 66, 206, 152);
  ctx.fillStyle = '#3b82f6';
  ctx.fillRect(w - 28, 66, 6, 152);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('SİZ', w - 125, 94);

  ctx.fillStyle = '#93c5fd';
  ctx.font = '600 13px system-ui, -apple-system, sans-serif';
  ctx.fillText('OYUNCU', w - 125, 115);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 70px system-ui, -apple-system, sans-serif';
  ctx.fillText(String(data.playerScore), w - 125, 174);

  if (data.mode !== 'title' && data.server === 'player' && data.phase !== 'bitti') {
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(w - 208, 86, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Center VS divider & optional Set Score pill
  if (data.matchFormat && data.matchFormat !== 'single') {
    ctx.fillStyle = '#facc15';
    ctx.font = '800 14px system-ui, -apple-system, sans-serif';
    ctx.fillText('SET', w / 2, 114);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${data.opponentSets ?? 0}-${data.playerSets ?? 0}`, w / 2, 140);
  }
  ctx.fillStyle = '#64748b';
  ctx.font = '800 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(':', w / 2, 176);

  // Bottom status bar
  ctx.fillStyle = data.letReplay
    ? 'rgba(245, 158, 11, 0.45)'
    : data.phase === 'bitti'
      ? 'rgba(37, 99, 235, 0.35)'
      : 'rgba(255, 255, 255, 0.05)';
  ctx.fillRect(22, 234, w - 44, 34);
  ctx.fillStyle = data.letReplay ? '#fef3c7' : '#f8fafc';
  ctx.font = '700 16px system-ui, -apple-system, sans-serif';
  ctx.fillText(phaseText, w / 2, 252);

  tex.needsUpdate = true;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTexturePack {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const created: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    created.push(t);
    return t;
  };

  let seed = 4242;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // =========================================================================
  // 1) 1024x1024 HERRINGBONE OAK PARQUET (Albedo + Bump + Roughness)
  // =========================================================================
  const pSize = 1024;
  const [pCanvas, pCtx] = makeCanvas(pSize, pSize);
  const [pbCanvas, pbCtx] = makeCanvas(pSize, pSize);
  const [prCanvas, prCtx] = makeCanvas(pSize, pSize);

  pCtx.fillStyle = '#623d23';
  pCtx.fillRect(0, 0, pSize, pSize);
  pbCtx.fillStyle = '#5c5c5c';
  pbCtx.fillRect(0, 0, pSize, pSize);
  prCtx.fillStyle = '#7c7c7c';
  prCtx.fillRect(0, 0, pSize, pSize);

  const plankL = 128;
  const plankW = 36;
  const oakPalette = [
    '#7a4e30',
    '#6d4428',
    '#613a20',
    '#875837',
    '#58341c',
    '#74492b',
    '#694126',
    '#805232',
  ];

  const drawPlank = (x: number, y: number, w: number, h: number, horizontal: boolean) => {
    const col = oakPalette[Math.floor(rand() * oakPalette.length)];
    pCtx.fillStyle = col;
    pCtx.fillRect(x, y, w - 2.2, h - 2.2);

    // Subtle lengthwise brightness gradient per board
    const grad = horizontal
      ? pCtx.createLinearGradient(x, y, x + w, y)
      : pCtx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, 'rgba(255, 226, 185, 0.08)');
    grad.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, 'rgba(42, 24, 10, 0.12)');
    pCtx.fillStyle = grad;
    pCtx.fillRect(x, y, w - 2.2, h - 2.2);

    // Fine organic wood grain streaks
    const lines = 7;
    for (let g = 0; g < lines; g++) {
      const dark = rand() > 0.35;
      pCtx.strokeStyle = dark
        ? `rgba(52, 31, 14, ${0.09 + rand() * 0.14})`
        : `rgba(220, 184, 140, ${0.06 + rand() * 0.08})`;
      pCtx.lineWidth = 0.8 + rand() * 1.4;
      pCtx.beginPath();
      if (horizontal) {
        const gy = y + 3 + (g / lines) * (h - 6) + (rand() - 0.5) * 2.5;
        pCtx.moveTo(x + 1, gy);
        pCtx.bezierCurveTo(
          x + w * 0.33,
          gy + (rand() - 0.5) * 4,
          x + w * 0.66,
          gy + (rand() - 0.5) * 4,
          x + w - 3,
          gy + (rand() - 0.5) * 2,
        );
      } else {
        const gx = x + 3 + (g / lines) * (w - 6) + (rand() - 0.5) * 2.5;
        pCtx.moveTo(gx, y + 1);
        pCtx.bezierCurveTo(
          gx + (rand() - 0.5) * 4,
          y + h * 0.33,
          gx + (rand() - 0.5) * 4,
          y + h * 0.66,
          gx + (rand() - 0.5) * 2,
          y + h - 3,
        );
      }
      pCtx.stroke();
    }

    // Occasional subtle wood knot
    if (rand() > 0.84) {
      const kx = x + 12 + rand() * Math.max(8, w - 24);
      const ky = y + 10 + rand() * Math.max(8, h - 20);
      pCtx.fillStyle = 'rgba(48, 28, 12, 0.25)';
      pCtx.beginPath();
      pCtx.ellipse(kx, ky, horizontal ? 5 : 2.5, horizontal ? 2.5 : 5, 0, 0, Math.PI * 2);
      pCtx.fill();
    }

    // Beveled joint groove in albedo & bump
    pCtx.strokeStyle = 'rgba(26, 14, 6, 0.58)';
    pCtx.lineWidth = 1.9;
    pCtx.strokeRect(x, y, w - 1.5, h - 1.5);

    const bBase = 152 + Math.floor(rand() * 34);
    pbCtx.fillStyle = `rgb(${bBase},${bBase},${bBase})`;
    pbCtx.fillRect(x + 1, y + 1, w - 3.5, h - 3.5);
    // Subtle wood-grain micro-grooves in bump map
    for (let g = 0; g < 6; g++) {
      const darkG = rand() > 0.4;
      pbCtx.strokeStyle = darkG
        ? `rgba(88, 88, 88, ${0.14 + rand() * 0.14})`
        : `rgba(215, 215, 215, ${0.1 + rand() * 0.12})`;
      pbCtx.lineWidth = 0.7 + rand() * 0.9;
      pbCtx.beginPath();
      if (horizontal) {
        const gy = y + 3 + (g / 6) * (h - 6) + (rand() - 0.5) * 2;
        pbCtx.moveTo(x + 2, gy);
        pbCtx.lineTo(x + w - 3, gy + (rand() - 0.5) * 2.5);
      } else {
        const gx = x + 3 + (g / 6) * (w - 6) + (rand() - 0.5) * 2;
        pbCtx.moveTo(gx, y + 2);
        pbCtx.lineTo(gx + (rand() - 0.5) * 2.5, y + h - 3);
      }
      pbCtx.stroke();
    }
    pbCtx.strokeStyle = '#1d1d1d';
    pbCtx.lineWidth = 2.6;
    pbCtx.strokeRect(x, y, w - 1.5, h - 1.5);

    // Satin center vs matte grain edges & beveled joints in roughness map
    const rCenter = 74 + Math.floor(rand() * 36);
    const rEdge = Math.min(205, rCenter + 38 + Math.floor(rand() * 20));
    const rGrad = prCtx.createRadialGradient(
      x + w * 0.5,
      y + h * 0.5,
      Math.min(w, h) * 0.18,
      x + w * 0.5,
      y + h * 0.5,
      Math.max(w, h) * 0.62,
    );
    rGrad.addColorStop(0, `rgb(${rCenter},${rCenter},${rCenter})`);
    rGrad.addColorStop(1, `rgb(${rEdge},${rEdge},${rEdge})`);
    prCtx.fillStyle = rGrad;
    prCtx.fillRect(x, y, w - 2, h - 2);
    // Fine grain roughness streaks (matte pores over satin plank)
    for (let g = 0; g < 6; g++) {
      prCtx.strokeStyle = rand() > 0.35 ? 'rgba(182,182,182,0.28)' : 'rgba(62,62,62,0.18)';
      prCtx.lineWidth = 0.8 + rand() * 0.9;
      prCtx.beginPath();
      if (horizontal) {
        const gy = y + 3 + (g / 6) * (h - 6) + (rand() - 0.5) * 2;
        prCtx.moveTo(x + 2, gy);
        prCtx.lineTo(x + w - 3, gy + (rand() - 0.5) * 2.2);
      } else {
        const gx = x + 3 + (g / 6) * (w - 6) + (rand() - 0.5) * 2;
        prCtx.moveTo(gx, y + 2);
        prCtx.lineTo(gx + (rand() - 0.5) * 2.2, y + h - 3);
      }
      prCtx.stroke();
    }
    prCtx.strokeStyle = '#d8d8d8';
    prCtx.lineWidth = 2.3;
    prCtx.strokeRect(x, y, w - 1.5, h - 1.5);
  };

  pCtx.save();
  pbCtx.save();
  prCtx.save();
  pCtx.translate(pSize / 2, pSize / 2);
  pCtx.rotate(Math.PI / 4);
  pbCtx.translate(pSize / 2, pSize / 2);
  pbCtx.rotate(Math.PI / 4);
  prCtx.translate(pSize / 2, pSize / 2);
  prCtx.rotate(Math.PI / 4);

  for (let row = -28; row < 28; row++) {
    for (let col = -18; col < 18; col++) {
      const alt = (row + col) % 2 === 0;
      const x = col * plankL + (row % 2 === 0 ? 0 : plankW);
      const y = row * plankW;
      drawPlank(x, y, alt ? plankL : plankW, alt ? plankW : plankL, alt);
    }
  }
  pCtx.restore();
  pbCtx.restore();
  prCtx.restore();

  const parquetMap = track(configureTexture(new THREE.CanvasTexture(pCanvas), maxAniso, true, 4.5, 5.5));
  const parquetBump = track(configureTexture(new THREE.CanvasTexture(pbCanvas), maxAniso, false, 4.5, 5.5));
  const parquetRough = track(configureTexture(new THREE.CanvasTexture(prCanvas), maxAniso, false, 4.5, 5.5));

  // =========================================================================
  // 2) 1024x1024 WARM OFF-WHITE / CREAM MATTE YALI PLASTER (Albedo + Bump + Rough)
  // =========================================================================
  const [wCanvas, wCtx] = makeCanvas(1024, 1024);
  const [wbCanvas, wbCtx] = makeCanvas(1024, 1024);
  const [wrCanvas, wrCtx] = makeCanvas(1024, 1024);

  wCtx.fillStyle = '#ddd5c7';
  wCtx.fillRect(0, 0, 1024, 1024);
  wbCtx.fillStyle = '#808080';
  wbCtx.fillRect(0, 0, 1024, 1024);
  wrCtx.fillStyle = '#dedede';
  wrCtx.fillRect(0, 0, 1024, 1024);

  for (let i = 0; i < 950; i++) {
    const x = rand() * 1024;
    const y = rand() * 1024;
    const rad = 22 + rand() * 78;
    const tone = 212 + Math.floor(rand() * 24);
    const g = wCtx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, `rgba(${tone},${tone - 6},${tone - 15},0.16)`);
    g.addColorStop(1, 'rgba(221,213,199,0)');
    wCtx.fillStyle = g;
    wCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2);

    const bTone = 104 + Math.floor(rand() * 48);
    wbCtx.fillStyle = `rgba(${bTone},${bTone},${bTone},0.16)`;
    wbCtx.beginPath();
    wbCtx.arc(x, y, rad * 0.45, 0, Math.PI * 2);
    wbCtx.fill();

    const rTone = 198 + Math.floor(rand() * 44);
    wrCtx.fillStyle = `rgba(${rTone},${rTone},${rTone},0.22)`;
    wrCtx.beginPath();
    wrCtx.arc(x, y, rad * 0.55, 0, Math.PI * 2);
    wrCtx.fill();
  }
  // Fine plaster mineral micro-speckle
  for (let i = 0; i < 4200; i++) {
    const x = rand() * 1024;
    const y = rand() * 1024;
    const c = 110 + Math.floor(rand() * 70);
    wbCtx.fillStyle = `rgb(${c},${c},${c})`;
    wbCtx.fillRect(x, y, 2, 2);
  }

  const plasterMap = track(configureTexture(new THREE.CanvasTexture(wCanvas), maxAniso, true, 2, 1));
  const plasterBump = track(configureTexture(new THREE.CanvasTexture(wbCanvas), maxAniso, false, 2, 1));
  const plasterRough = track(configureTexture(new THREE.CanvasTexture(wrCanvas), maxAniso, false, 2, 1));

  // =========================================================================
  // 3) 1024x1024 NAVY MATTE TABLE TENNIS SURFACE (Albedo + Roughness)
  // =========================================================================
  const [trCanvas, trCtx] = makeCanvas(1024, 1024);
  trCtx.fillStyle = '#d4d4d4';
  trCtx.fillRect(0, 0, 1024, 1024);
  // Subtle competition matte radial variation (eliminates harsh rim-light glare across play surface)
  const trZone = trCtx.createRadialGradient(512, 512, 120, 512, 512, 680);
  trZone.addColorStop(0, 'rgba(202, 202, 202, 0.35)');
  trZone.addColorStop(0.65, 'rgba(218, 218, 218, 0.2)');
  trZone.addColorStop(1, 'rgba(232, 232, 232, 0.38)');
  trCtx.fillStyle = trZone;
  trCtx.fillRect(0, 0, 1024, 1024);
  // Ultra-fine matte micro-grain speckles (single ImageData pass, fast & deterministic)
  const trImg = trCtx.getImageData(0, 0, 1024, 1024);
  const trData = trImg.data;
  for (let i = 0; i < trData.length; i += 4) {
    const jitter = Math.floor((rand() - 0.5) * 20);
    const v = Math.max(192, Math.min(244, trData[i] + jitter));
    trData[i] = v;
    trData[i + 1] = v;
    trData[i + 2] = v;
  }
  trCtx.putImageData(trImg, 0, 0);
  trCtx.strokeStyle = 'rgba(182, 182, 182, 0.2)';
  trCtx.lineWidth = 1.6;
  for (let i = 0; i < 180; i++) {
    const sx = rand() * 1024;
    const sy = rand() * 1024;
    const len = 18 + rand() * 90;
    const ang = rand() * Math.PI * 2;
    trCtx.beginPath();
    trCtx.moveTo(sx, sy);
    trCtx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
    trCtx.stroke();
  }

  const tableMap = track(createTableMap('mavi', maxAniso));
  const tableRough = track(configureTexture(new THREE.CanvasTexture(trCanvas), maxAniso, false, 1, 1));
  tableRough.wrapS = THREE.ClampToEdgeWrapping;
  tableRough.wrapT = THREE.ClampToEdgeWrapping;

  // =========================================================================
  // 4) Fine Mesh Net Texture with White Top Tape
  // =========================================================================
  const [nCanvas, nCtx] = makeCanvas(1024, 256);
  nCtx.clearRect(0, 0, 1024, 256);
  nCtx.strokeStyle = 'rgba(20, 24, 30, 0.88)';
  nCtx.lineWidth = 2.6;
  for (let x = 0; x <= 1024; x += 12) {
    nCtx.beginPath();
    nCtx.moveTo(x, 30);
    nCtx.lineTo(x, 256);
    nCtx.stroke();
  }
  for (let y = 30; y <= 256; y += 12) {
    nCtx.beginPath();
    nCtx.moveTo(0, y);
    nCtx.lineTo(1024, y);
    nCtx.stroke();
  }
  nCtx.fillStyle = '#f4f6f9';
  nCtx.fillRect(0, 0, 1024, 30);
  nCtx.fillStyle = '#cbd5e1';
  nCtx.fillRect(0, 28, 1024, 4);
  const netMap = track(configureTexture(new THREE.CanvasTexture(nCanvas), maxAniso, true, 1, 1));
  netMap.wrapS = THREE.ClampToEdgeWrapping;
  netMap.wrapT = THREE.ClampToEdgeWrapping;

  // =========================================================================
  // 5) Vertical Warm Oak Wood Slat Texture + Bump
  // =========================================================================
  const [wsCanvas, wsCtx] = makeCanvas(256, 1024);
  const [wsbCanvas, wsbCtx] = makeCanvas(256, 1024);
  wsCtx.fillStyle = '#734d2e';
  wsCtx.fillRect(0, 0, 256, 1024);
  wsbCtx.fillStyle = '#808080';
  wsbCtx.fillRect(0, 0, 256, 1024);
  for (let x = 0; x < 256; x += 3) {
    const shade = 82 + Math.floor(rand() * 44);
    wsCtx.fillStyle = `rgba(${shade},${Math.floor(shade * 0.65)},${Math.floor(shade * 0.39)},0.42)`;
    wsCtx.fillRect(x, 0, 2.2, 1024);
    const bs = 105 + Math.floor(rand() * 48);
    wsbCtx.fillStyle = `rgb(${bs},${bs},${bs})`;
    wsbCtx.fillRect(x, 0, 2, 1024);
  }
  const woodSlatMap = track(configureTexture(new THREE.CanvasTexture(wsCanvas), maxAniso, true, 1, 1));
  const woodSlatBump = track(configureTexture(new THREE.CanvasTexture(wsbCanvas), maxAniso, false, 1, 1));

  // =========================================================================
  // 6) Racket Red & Black Fine Rubber Dimples
  // =========================================================================
  const [rrCanvas, rrCtx] = makeCanvas(512, 512);
  const [rbCanvas, rbCtx] = makeCanvas(512, 512);
  const [rbmCanvas, rbmCtx] = makeCanvas(512, 512);
  rrCtx.fillStyle = '#be322e';
  rrCtx.fillRect(0, 0, 512, 512);
  rbCtx.fillStyle = '#1b1d21';
  rbCtx.fillRect(0, 0, 512, 512);
  rbmCtx.fillStyle = '#787878';
  rbmCtx.fillRect(0, 0, 512, 512);
  for (let y = 3; y < 512; y += 6) {
    for (let x = 3; x < 512; x += 6) {
      rrCtx.fillStyle = 'rgba(255, 118, 102, 0.14)';
      rrCtx.beginPath();
      rrCtx.arc(x, y, 1.5, 0, Math.PI * 2);
      rrCtx.fill();

      rbCtx.fillStyle = 'rgba(92, 98, 112, 0.16)';
      rbCtx.beginPath();
      rbCtx.arc(x, y, 1.5, 0, Math.PI * 2);
      rbCtx.fill();

      rbmCtx.fillStyle = '#b4b4b4';
      rbmCtx.beginPath();
      rbmCtx.arc(x, y, 1.6, 0, Math.PI * 2);
      rbmCtx.fill();
    }
  }
  const rubberRedMap = track(configureTexture(new THREE.CanvasTexture(rrCanvas), maxAniso, true, 1, 1));
  const rubberBlackMap = track(configureTexture(new THREE.CanvasTexture(rbCanvas), maxAniso, true, 1, 1));
  const rubberBump = track(configureTexture(new THREE.CanvasTexture(rbmCanvas), maxAniso, false, 1, 1));

  // 7) Soft Radial Contact Shadow Decal
  const [sdCanvas, sdCtx] = makeCanvas(256, 256);
  const sdGrad = sdCtx.createRadialGradient(128, 128, 10, 128, 128, 124);
  sdGrad.addColorStop(0, 'rgba(14, 11, 8, 0.62)');
  sdGrad.addColorStop(0.5, 'rgba(14, 11, 8, 0.25)');
  sdGrad.addColorStop(1, 'rgba(14, 11, 8, 0)');
  sdCtx.fillStyle = sdGrad;
  sdCtx.fillRect(0, 0, 256, 256);
  const shadowDisc = track(configureTexture(new THREE.CanvasTexture(sdCanvas), maxAniso, true, 1, 1));
  shadowDisc.wrapS = THREE.ClampToEdgeWrapping;
  shadowDisc.wrapT = THREE.ClampToEdgeWrapping;

  // 7a) Subtle Soft Matte Ball-Table Scuff / Contact Mark Decal
  const [bmCanvas, bmCtx] = makeCanvas(128, 128);
  const bmGrad = bmCtx.createRadialGradient(64, 64, 4, 64, 64, 56);
  bmGrad.addColorStop(0, 'rgba(255, 252, 245, 0.92)');
  bmGrad.addColorStop(0.38, 'rgba(236, 242, 252, 0.42)');
  bmGrad.addColorStop(0.75, 'rgba(210, 224, 246, 0.14)');
  bmGrad.addColorStop(1, 'rgba(200, 216, 242, 0)');
  bmCtx.fillStyle = bmGrad;
  bmCtx.fillRect(0, 0, 128, 128);
  const bounceMarkMap = track(configureTexture(new THREE.CanvasTexture(bmCanvas), maxAniso, true, 1, 1));
  bounceMarkMap.wrapS = THREE.ClampToEdgeWrapping;
  bounceMarkMap.wrapT = THREE.ClampToEdgeWrapping;

  // 7b) Soft Radial Dust Mote Sprite
  const [dmCanvas, dmCtx] = makeCanvas(64, 64);
  const dmGrad = dmCtx.createRadialGradient(32, 32, 0, 32, 32, 28);
  dmGrad.addColorStop(0, 'rgba(255, 246, 224, 0.78)');
  dmGrad.addColorStop(0.28, 'rgba(255, 242, 210, 0.3)');
  dmGrad.addColorStop(0.65, 'rgba(255, 242, 210, 0.06)');
  dmGrad.addColorStop(1, 'rgba(255, 242, 210, 0)');
  dmCtx.fillStyle = dmGrad;
  dmCtx.fillRect(0, 0, 64, 64);
  const dustMoteMap = track(configureTexture(new THREE.CanvasTexture(dmCanvas), maxAniso, true, 1, 1));
  dustMoteMap.wrapS = THREE.ClampToEdgeWrapping;
  dustMoteMap.wrapT = THREE.ClampToEdgeWrapping;

  // 8) Glowing Cyan Turntable Ring for Character Editor
  const [trngCanvas, trngCtx] = makeCanvas(512, 512);
  trngCtx.clearRect(0, 0, 512, 512);
  const cx = 256;
  const cy = 256;
  const rGlow = trngCtx.createRadialGradient(cx, cy, 135, cx, cy, 234);
  rGlow.addColorStop(0, 'rgba(120, 220, 255, 0)');
  rGlow.addColorStop(0.66, 'rgba(120, 220, 255, 0.16)');
  rGlow.addColorStop(0.76, 'rgba(205, 242, 255, 0.62)');
  rGlow.addColorStop(0.84, 'rgba(95, 200, 255, 0.2)');
  rGlow.addColorStop(1, 'rgba(95, 200, 255, 0)');
  trngCtx.fillStyle = rGlow;
  trngCtx.fillRect(0, 0, 512, 512);

  trngCtx.strokeStyle = 'rgba(232, 250, 255, 0.94)';
  trngCtx.lineWidth = 4;
  trngCtx.beginPath();
  trngCtx.arc(cx, cy, 186, 0, Math.PI * 2);
  trngCtx.stroke();

  trngCtx.strokeStyle = 'rgba(180, 236, 255, 0.78)';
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
  const turntableRing = track(configureTexture(new THREE.CanvasTexture(trngCanvas), maxAniso, true, 1, 1));
  turntableRing.wrapS = THREE.ClampToEdgeWrapping;
  turntableRing.wrapT = THREE.ClampToEdgeWrapping;

  // 9) Bright Sunlit Afternoon Courtyard View through Left Windows
  const [cwCanvas, cwCtx] = makeCanvas(1024, 512);
  const skyGrad = cwCtx.createLinearGradient(0, 0, 0, 512);
  skyGrad.addColorStop(0, '#ddebf7');
  skyGrad.addColorStop(0.45, '#f9f5eb');
  skyGrad.addColorStop(1, '#d3dbc8');
  cwCtx.fillStyle = skyGrad;
  cwCtx.fillRect(0, 0, 1024, 512);
  // Distant sunlit European apartment facades
  cwCtx.fillStyle = '#e5dcd0';
  cwCtx.fillRect(40, 130, 250, 300);
  cwCtx.fillStyle = '#dbd1c4';
  cwCtx.fillRect(360, 100, 320, 330);
  cwCtx.fillStyle = '#eae2d6';
  cwCtx.fillRect(740, 125, 250, 305);
  // Soft sunlit window details on distant buildings
  cwCtx.fillStyle = 'rgba(255,255,255,0.45)';
  for (let bx = 70; bx < 960; bx += 55) {
    for (let by = 160; by < 320; by += 62) {
      cwCtx.fillRect(bx, by, 26, 38);
    }
  }
  // Layered sunlit green trees
  cwCtx.fillStyle = '#9bb375';
  for (let i = 0; i < 20; i++) {
    cwCtx.beginPath();
    cwCtx.arc(i * 58 + 20, 395 - Math.sin(i * 1.4) * 52, 58 + (i % 3) * 18, 0, Math.PI * 2);
    cwCtx.fill();
  }
  cwCtx.fillStyle = '#bfd098';
  for (let i = 0; i < 16; i++) {
    cwCtx.beginPath();
    cwCtx.arc(i * 72 + 10, 425, 52, 0, Math.PI * 2);
    cwCtx.fill();
  }
  const cityWindowMap = track(configureTexture(new THREE.CanvasTexture(cwCanvas), maxAniso, true, 1, 1));
  cityWindowMap.wrapS = THREE.ClampToEdgeWrapping;
  cityWindowMap.wrapT = THREE.ClampToEdgeWrapping;

  // 10) Minimalist Framed Wall Art
  const [afCanvas, afCtx] = makeCanvas(512, 640);
  afCtx.fillStyle = '#ece6dc';
  afCtx.fillRect(0, 0, 512, 640);
  afCtx.fillStyle = '#c1a589';
  afCtx.beginPath();
  afCtx.arc(215, 275, 142, 0, Math.PI * 2);
  afCtx.fill();
  afCtx.fillStyle = '#6f5c4e';
  afCtx.fillRect(205, 325, 196, 215);
  afCtx.fillStyle = '#d9cec0';
  afCtx.beginPath();
  afCtx.moveTo(85, 495);
  afCtx.lineTo(270, 240);
  afCtx.lineTo(425, 495);
  afCtx.closePath();
  afCtx.fill();
  const artFrameMap = track(configureTexture(new THREE.CanvasTexture(afCanvas), maxAniso, true, 1, 1));
  artFrameMap.wrapS = THREE.ClampToEdgeWrapping;
  artFrameMap.wrapT = THREE.ClampToEdgeWrapping;

  const fabric = createFabricWeaveTextures(maxAniso);
  const fabricBump = track(fabric.bump);
  const fabricRough = track(fabric.roughness);
  const walnutWoodMap = track(createWalnutWoodTexture(maxAniso));
  const hairStrandBump = track(createHairStrandBumpTexture(maxAniso));
  const leafCardMap = track(createLeafCardTexture(maxAniso));

  // 12) Live Rear-Wall TV Scoreboard CanvasTexture (redrawn only on state change)
  const [tvScreenCanvas, _tvCtx] = makeCanvas(512, 288);
  const tvScreenMap = track(
    configureTexture(new THREE.CanvasTexture(tvScreenCanvas), maxAniso, true, 1, 1),
  );
  tvScreenMap.wrapS = THREE.ClampToEdgeWrapping;
  tvScreenMap.wrapT = THREE.ClampToEdgeWrapping;
  updateTvScoreboard(tvScreenCanvas, tvScreenMap, {
    opponentName: 'Deniz',
    opponentLevel: 'Orta',
    opponentColor: '#f59e0b',
    opponentScore: 0,
    playerScore: 0,
    targetScore: 11,
    server: 'player',
    phase: 'servis',
    winner: null,
    mode: 'title',
  });

  return {
    parquetMap,
    parquetBump,
    parquetRough,
    plasterMap,
    plasterBump,
    plasterRough,
    tableMap,
    tableRough,
    netMap,
    woodSlatMap,
    woodSlatBump,
    rubberRedMap,
    rubberBlackMap,
    rubberBump,
    shadowDisc,
    bounceMarkMap,
    dustMoteMap,
    turntableRing,
    cityWindowMap,
    artFrameMap,
    fabricBump,
    fabricRough,
    walnutWoodMap,
    hairStrandBump,
    leafCardMap,
    tvScreenCanvas,
    tvScreenMap,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}

/**
 * Lightweight procedural equirectangular reflection texture for PMREMGenerator IBL
 * so ping-pong table clearcoat, brass lamp, black aluminum frames, and glass reflect
 * realistic Bosphorus golden-hour / daylight / night gradients.
 */
export function createBosphorusEquirectTexture(
  mood: 'dawn' | 'afternoon' | 'sunset' | 'night',
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);

  const skyGrad = ctx.createLinearGradient(0, 0, 0, 256);
  if (mood === 'sunset' || mood === 'dawn') {
    skyGrad.addColorStop(0, '#2c3d63');
    skyGrad.addColorStop(0.32, '#8d646b');
    skyGrad.addColorStop(0.49, '#f7b175');
    skyGrad.addColorStop(0.52, '#2d445a');
    skyGrad.addColorStop(1, '#4f331d');
  } else if (mood === 'night') {
    skyGrad.addColorStop(0, '#091020');
    skyGrad.addColorStop(0.42, '#1a2a47');
    skyGrad.addColorStop(0.5, '#2b3e5e');
    skyGrad.addColorStop(0.55, '#101d30');
    skyGrad.addColorStop(1, '#261e17');
  } else {
    skyGrad.addColorStop(0, '#4479b8');
    skyGrad.addColorStop(0.35, '#8ab6de');
    skyGrad.addColorStop(0.49, '#e7eff5');
    skyGrad.addColorStop(0.52, '#275978');
    skyGrad.addColorStop(1, '#68452a');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, 512, 256);

  // Sun / horizon highlight lobe aligned toward the Bosphorus corner window (-X, -Z)
  if (mood !== 'night') {
    const sunGrad = ctx.createRadialGradient(168, 122, 6, 168, 122, 95);
    sunGrad.addColorStop(0, mood === 'afternoon' ? 'rgba(255,250,235,0.95)' : 'rgba(255,220,150,0.95)');
    sunGrad.addColorStop(0.35, mood === 'afternoon' ? 'rgba(255,240,210,0.38)' : 'rgba(255,165,92,0.45)');
    sunGrad.addColorStop(1, 'rgba(255,160,90,0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, 512, 256);
  }

  // Subtle warm interior ceiling downlight spots in upper hemisphere for tabletop sheen
  const spotColor = mood === 'night' ? 'rgba(255,214,150,0.55)' : 'rgba(255,240,210,0.35)';
  for (const sx of [96, 210, 330, 425]) {
    const sg = ctx.createRadialGradient(sx, 48, 2, sx, 48, 28);
    sg.addColorStop(0, spotColor);
    sg.addColorStop(1, 'rgba(255,230,190,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sx - 28, 20, 56, 56);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  return tex;
}
