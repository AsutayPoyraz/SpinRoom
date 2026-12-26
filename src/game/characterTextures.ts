import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = (hex || '').replace('#', '').trim();
  const expanded = clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) {
    return [216, 178, 150];
  }
  const num = parseInt(expanded, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function shiftRgb(rgb: [number, number, number], deltaR: number, deltaG: number, deltaB: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${c(rgb[0] + deltaR)}, ${c(rgb[1] + deltaG)}, ${c(rgb[2] + deltaB)})`;
}

function rgba(rgb: [number, number, number], a: number, dr = 0, dg = 0, db = 0): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgba(${c(rgb[0] + dr)}, ${c(rgb[1] + dg)}, ${c(rgb[2] + db)}, ${a})`;
}

export interface CharacterTextureParams {
  skinHex: string;
  hairHex: string;
  eyeHex: string;
  beardStyle: number; // 0..3
  beardDensity: number; // 0..100
  eyeScale?: number; // 0.8..1.25
}

/**
 * Generates a realistic 1024x1024 human face albedo texture aligned with
 * SphereGeometry(..., phiStart = -Math.PI/2) so u = 0.5 (x = 512) is dead center front (+Z).
 */
export function drawFaceCanvas(
  canvas: HTMLCanvasElement,
  params: CharacterTextureParams,
): void {
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  const cx = W * 0.5;
  const skin = hexToRgb(params.skinHex);
  const hair = hexToRgb(params.hairHex);
  const eye = hexToRgb(params.eyeHex);
  const eyeMul = params.eyeScale ?? 1.0;

  // Base skin tone
  ctx.fillStyle = shiftRgb(skin, 0, 0, 0);
  ctx.fillRect(0, 0, W, H);

  // Fine organic skin pore variation
  for (let i = 0; i < 900; i++) {
    const px = ((i * 197.3) % W);
    const py = ((i * 313.7) % H);
    const bright = (i % 3 === 0) ? 8 : -7;
    ctx.fillStyle = rgba(skin, 0.08, bright, bright * 0.8, bright * 0.7);
    ctx.fillRect(px, py, 3, 3);
  }

  // Forehead soft warm highlight
  const foreheadGrad = ctx.createRadialGradient(cx, H * 0.31, 14, cx, H * 0.31, 140);
  foreheadGrad.addColorStop(0, rgba(skin, 0.42, 24, 18, 12));
  foreheadGrad.addColorStop(1, rgba(skin, 0, 0, 0, 0));
  ctx.fillStyle = foreheadGrad;
  ctx.fillRect(0, 0, W, H);

  // Temple & jaw contour shading (gives real 3D face depth even under soft light)
  for (const side of [-1, 1]) {
    const temple = ctx.createRadialGradient(cx + side * 165, H * 0.44, 10, cx + side * 165, H * 0.44, 130);
    temple.addColorStop(0, rgba(skin, 0.34, -34, -32, -26));
    temple.addColorStop(1, rgba(skin, 0, 0, 0, 0));
    ctx.fillStyle = temple;
    ctx.fillRect(0, 0, W, H);

    // Cheek warmth blush
    const cheek = ctx.createRadialGradient(cx + side * 88, H * 0.54, 6, cx + side * 88, H * 0.54, 78);
    cheek.addColorStop(0, rgba(skin, 0.28, 28, -14, -18));
    cheek.addColorStop(1, rgba(skin, 0, 0, 0, 0));
    ctx.fillStyle = cheek;
    ctx.fillRect(0, 0, W, H);

    // Cheekbone highlight
    const cbHi = ctx.createRadialGradient(cx + side * 82, H * 0.505, 4, cx + side * 82, H * 0.505, 42);
    cbHi.addColorStop(0, rgba(skin, 0.25, 26, 20, 14));
    cbHi.addColorStop(1, rgba(skin, 0, 0, 0, 0));
    ctx.fillStyle = cbHi;
    ctx.fillRect(0, 0, W, H);

    // Under-eye subtle cool hollow shadow
    const underEye = ctx.createRadialGradient(cx + side * 74, H * 0.472, 4, cx + side * 74, H * 0.472, 48);
    underEye.addColorStop(0, rgba(skin, 0.22, -28, -30, -18));
    underEye.addColorStop(1, rgba(skin, 0, 0, 0, 0));
    ctx.fillStyle = underEye;
    ctx.fillRect(0, 0, W, H);

    // Upper eyelid crease shadow
    const lid = ctx.createRadialGradient(cx + side * 74, H * 0.422, 4, cx + side * 74, H * 0.422, 46);
    lid.addColorStop(0, rgba(skin, 0.36, -42, -40, -34));
    lid.addColorStop(1, rgba(skin, 0, 0, 0, 0));
    ctx.fillStyle = lid;
    ctx.fillRect(0, 0, W, H);
  }

  // Nose bridge shading & tip highlight
  const noseShadeL = ctx.createLinearGradient(cx - 28, H * 0.43, cx - 4, H * 0.43);
  noseShadeL.addColorStop(0, rgba(skin, 0, 0, 0, 0));
  noseShadeL.addColorStop(0.55, rgba(skin, 0.26, -34, -32, -26));
  noseShadeL.addColorStop(1, rgba(skin, 0, 0, 0, 0));
  ctx.fillStyle = noseShadeL;
  ctx.fillRect(cx - 32, H * 0.42, 30, H * 0.14);

  const noseShadeR = ctx.createLinearGradient(cx + 4, H * 0.43, cx + 28, H * 0.43);
  noseShadeR.addColorStop(0, rgba(skin, 0, 0, 0, 0));
  noseShadeR.addColorStop(0.45, rgba(skin, 0.26, -34, -32, -26));
  noseShadeR.addColorStop(1, rgba(skin, 0, 0, 0, 0));
  ctx.fillStyle = noseShadeR;
  ctx.fillRect(cx + 2, H * 0.42, 30, H * 0.14);

  const noseTip = ctx.createRadialGradient(cx, H * 0.548, 2, cx, H * 0.548, 20);
  noseTip.addColorStop(0, rgba(skin, 0.35, 30, 24, 18));
  noseTip.addColorStop(1, rgba(skin, 0, 0, 0, 0));
  ctx.fillStyle = noseTip;
  ctx.fillRect(cx - 28, H * 0.52, 56, 56);

  // Nostril soft shadow
  for (const s of [-1, 1]) {
    ctx.fillStyle = rgba(skin, 0.52, -75, -72, -62);
    ctx.beginPath();
    ctx.ellipse(cx + s * 13, H * 0.562, 7.5, 4, s * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // Chin & lower jaw depth
  const chinShade = ctx.createRadialGradient(cx, H * 0.72, 10, cx, H * 0.72, 120);
  chinShade.addColorStop(0, rgba(skin, 0.18, -22, -24, -20));
  chinShade.addColorStop(1, rgba(skin, 0, 0, 0, 0));
  ctx.fillStyle = chinShade;
  ctx.fillRect(0, H * 0.58, W, H * 0.35);

  const chinHi = ctx.createRadialGradient(cx, H * 0.695, 2, cx, H * 0.695, 28);
  chinHi.addColorStop(0, rgba(skin, 0.22, 22, 16, 12));
  chinHi.addColorStop(1, rgba(skin, 0, 0, 0, 0));
  ctx.fillStyle = chinHi;
  ctx.fillRect(cx - 40, H * 0.66, 80, 72);

  // Subtle hair fade around upper hairline / back of skull
  const hairline = ctx.createLinearGradient(0, 0, 0, H * 0.26);
  hairline.addColorStop(0, shiftRgb(hair, -6, -6, -6));
  hairline.addColorStop(0.68, rgba(hair, 0.65, 0, 0, 0));
  hairline.addColorStop(1, rgba(hair, 0, 0, 0, 0));
  ctx.fillStyle = hairline;
  ctx.fillRect(0, 0, W, H * 0.26);

  // Detailed Beard / Stubble strictly on jaw/chin/upper lip
  const beardAlpha = Math.max(0, Math.min(0.62, (params.beardDensity / 100) * 0.58));
  if (params.beardStyle > 0 || beardAlpha > 0.08) {
    const a = params.beardStyle === 0 ? beardAlpha * 0.55 : beardAlpha;
    const jawGrad = ctx.createRadialGradient(cx, H * 0.72, 28, cx, H * 0.7, 138);
    jawGrad.addColorStop(0, rgba(hair, a * 0.72, 0, 0, 0));
    jawGrad.addColorStop(0.68, rgba(hair, a * 0.42, 0, 0, 0));
    jawGrad.addColorStop(1, rgba(hair, 0, 0, 0, 0));
    ctx.fillStyle = jawGrad;
    ctx.fillRect(cx - 170, H * 0.56, 340, H * 0.28);

    // Fine stubble dots
    const dotCount = params.beardStyle >= 2 ? 1200 : 750;
    for (let i = 0; i < dotCount; i++) {
      const ang = ((i * 2.3999) % (Math.PI * 2));
      const rx = Math.sin(ang) * (18 + ((i * 19) % 108));
      const ry = Math.cos(ang) * (14 + ((i * 13) % 62));
      const px = cx + rx;
      const py = H * 0.695 + ry * 0.85;
      // Leave small clearance around lips
      if (Math.abs(px - cx) < 34 && py > H * 0.618 && py < H * 0.665) continue;
      if (py < H * 0.585) continue;
      if (params.beardStyle === 3 && Math.abs(rx) > 48 && py < H * 0.7) continue;
      ctx.fillStyle = rgba(hair, a * (0.35 + ((i * 7) % 10) * 0.05), -8, -8, -8);
      ctx.fillRect(px, py, 2, 2.5);
    }

    // Mustache hint
    if (params.beardStyle >= 1 && a > 0.12) {
      const mus = ctx.createRadialGradient(cx, H * 0.606, 6, cx, H * 0.606, 46);
      mus.addColorStop(0, rgba(hair, a * 0.62, -6, -6, -6));
      mus.addColorStop(1, rgba(hair, 0, 0, 0, 0));
      ctx.fillStyle = mus;
      ctx.fillRect(cx - 56, H * 0.58, 112, 40);
    }
  }

  // Philtrum shadow (above upper lip)
  const phil = ctx.createLinearGradient(cx, H * 0.575, cx, H * 0.62);
  phil.addColorStop(0, rgba(skin, 0.24, -40, -36, -32));
  phil.addColorStop(1, rgba(skin, 0, 0, 0, 0));
  ctx.fillStyle = phil;
  ctx.fillRect(cx - 10, H * 0.575, 20, 46);

  // Lips (sculpted natural mouth line, upper & lower lip tones)
  const lipColor: [number, number, number] = [
    Math.min(220, skin[0] * 0.72 + 48),
    Math.max(40, skin[1] * 0.56 + 6),
    Math.max(38, skin[2] * 0.54 + 4),
  ];
  // Upper lip bow
  ctx.fillStyle = shiftRgb(lipColor, -18, -18, -14);
  ctx.beginPath();
  ctx.moveTo(cx - 44, H * 0.638);
  ctx.quadraticCurveTo(cx - 18, H * 0.618, cx, H * 0.627);
  ctx.quadraticCurveTo(cx + 18, H * 0.618, cx + 44, H * 0.638);
  ctx.quadraticCurveTo(cx, H * 0.643, cx - 44, H * 0.638);
  ctx.fill();
  // Lower lip soft volume + subtle gloss
  ctx.fillStyle = shiftRgb(lipColor, 8, -2, -2);
  ctx.beginPath();
  ctx.moveTo(cx - 40, H * 0.64);
  ctx.quadraticCurveTo(cx, H * 0.671, cx + 40, H * 0.64);
  ctx.quadraticCurveTo(cx, H * 0.644, cx - 40, H * 0.64);
  ctx.fill();
  const lipHi = ctx.createRadialGradient(cx, H * 0.651, 2, cx, H * 0.651, 20);
  lipHi.addColorStop(0, 'rgba(255, 226, 220, 0.34)');
  lipHi.addColorStop(1, 'rgba(255, 226, 220, 0)');
  ctx.fillStyle = lipHi;
  ctx.fillRect(cx - 26, H * 0.638, 52, 24);
  // Crisp mouth parting line
  ctx.strokeStyle = rgba(lipColor, 0.9, -78, -74, -68);
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(cx - 45, H * 0.638);
  ctx.quadraticCurveTo(cx, H * 0.644, cx + 45, H * 0.638);
  ctx.stroke();

  // Detailed Realistic Eyes (iris rings, pupil, specular catchlight, upper lashes)
  for (const side of [-1, 1]) {
    const ex = cx + side * 74;
    const ey = H * 0.448;
    const ew = 37 * eyeMul;
    const eh = 16.5 * eyeMul;

    // Sclera (slightly shaded off-white so it never looks ghostly)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ex - ew, ey + 1);
    ctx.quadraticCurveTo(ex, ey - eh * 1.45, ex + ew, ey + 1);
    ctx.quadraticCurveTo(ex, ey + eh * 1.05, ex - ew, ey + 1);
    ctx.closePath();
    const scleraGrad = ctx.createLinearGradient(ex, ey - eh, ex, ey + eh);
    scleraGrad.addColorStop(0, '#c8c4c2');
    scleraGrad.addColorStop(0.32, '#f2efec');
    scleraGrad.addColorStop(1, '#dfd8d4');
    ctx.fillStyle = scleraGrad;
    ctx.fill();
    ctx.clip();

    // Inner corner pink tear duct tint
    ctx.fillStyle = 'rgba(182, 108, 102, 0.48)';
    ctx.beginPath();
    ctx.arc(ex - side * (ew * 0.86), ey + 1, 7, 0, Math.PI * 2);
    ctx.fill();

    // Iris with dark limbal ring & warm radial texture
    const irisR = 15.8 * eyeMul;
    const irisGrad = ctx.createRadialGradient(ex, ey, irisR * 0.15, ex, ey, irisR);
    irisGrad.addColorStop(0, shiftRgb(eye, 34, 28, 18));
    irisGrad.addColorStop(0.55, shiftRgb(eye, 0, 0, 0));
    irisGrad.addColorStop(0.86, shiftRgb(eye, -34, -34, -30));
    irisGrad.addColorStop(1, '#151210');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(ex, ey - 1, irisR, 0, Math.PI * 2);
    ctx.fill();

    // Radial iris fibers
    for (let f = 0; f < 18; f++) {
      const a = (f / 18) * Math.PI * 2;
      ctx.strokeStyle = rgba(eye, 0.25, 48, 38, 28);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ex + Math.cos(a) * irisR * 0.35, ey - 1 + Math.sin(a) * irisR * 0.35);
      ctx.lineTo(ex + Math.cos(a) * irisR * 0.82, ey - 1 + Math.sin(a) * irisR * 0.82);
      ctx.stroke();
    }

    // Crisp dark pupil
    ctx.fillStyle = '#0c0b0b';
    ctx.beginPath();
    ctx.arc(ex, ey - 1, irisR * 0.42, 0, Math.PI * 2);
    ctx.fill();

    // Bright window specular catchlights (brings the face to life!)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.arc(ex - 4.2, ey - 4.8, 3.1 * eyeMul, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 245, 224, 0.52)';
    ctx.beginPath();
    ctx.arc(ex + 3.5, ey + 2.5, 1.4 * eyeMul, 0, Math.PI * 2);
    ctx.fill();

    // Upper lash soft cast shadow over top of sclera
    const lashShadow = ctx.createLinearGradient(ex, ey - eh * 1.1, ex, ey - 2);
    lashShadow.addColorStop(0, 'rgba(24, 18, 16, 0.45)');
    lashShadow.addColorStop(1, 'rgba(24, 18, 16, 0)');
    ctx.fillStyle = lashShadow;
    ctx.fillRect(ex - ew, ey - eh * 1.4, ew * 2, eh * 1.2);
    ctx.restore();

    // Thick dark upper eyelash line
    ctx.strokeStyle = '#18110e';
    ctx.lineWidth = 5.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - ew - 1, ey + 1.5);
    ctx.quadraticCurveTo(ex, ey - eh * 1.48, ex + ew + 2, ey + 1);
    ctx.stroke();

    // Lower rim soft shadow
    ctx.strokeStyle = rgba(skin, 0.42, -68, -64, -58);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(ex - ew * 0.85, ey + 3);
    ctx.quadraticCurveTo(ex, ey + eh * 1.08, ex + ew * 0.85, ey + 3);
    ctx.stroke();

    // Natural bold multi-stroke Eyebrow
    const browY = H * 0.39;
    ctx.strokeStyle = rgba(hair, 0.94, -18, -18, -18);
    ctx.lineCap = 'round';
    for (let b = 0; b < 24; b++) {
      const t = b / 23;
      const bx = ex - side * 38 + side * t * 80;
      const arch = Math.sin(t * Math.PI) * 10 - t * 2;
      ctx.lineWidth = 3.8 + (1 - t) * 2.8;
      ctx.beginPath();
      ctx.moveTo(bx, browY - arch + 4);
      ctx.lineTo(bx + side * 8, browY - arch - 5);
      ctx.stroke();
    }
  }
}

export interface ShirtTextureParams {
  baseHex: string;
  accentHex: string;
  hasChestPanel: boolean;
}

/**
 * Renders a smooth anti-aliased athletic jersey texture mapped to LatheGeometry UVs:
 * - u = 0.0 and u = 1.0 correspond to front center (+Z)
 * - u = 0.25 is +X side, u = 0.50 is back center (-Z), u = 0.75 is -X side
 * - Canvas y = 0 (v = 1) is the collar/top; y = H (v = 0) is the bottom hem.
 */
export function drawShirtPatternCanvas(
  canvas: HTMLCanvasElement,
  params: ShirtTextureParams,
): void {
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  const base = hexToRgb(params.baseHex);
  const accent = hexToRgb(params.accentHex);

  ctx.fillStyle = shiftRgb(base, 0, 0, 0);
  ctx.fillRect(0, 0, W, H);

  if (!params.hasChestPanel) return;

  // Draw crisp anti-aliased athletic raglan chest yoke wrapping seamlessly across u = 0 / 1
  const drawYokeHalf = (originX: number, dir: 1 | -1) => {
    ctx.beginPath();
    ctx.moveTo(originX, 0);
    ctx.lineTo(originX + dir * W * 0.23, 0);
    // Smooth curve down over upper shoulder toward chest outer chevron
    ctx.bezierCurveTo(
      originX + dir * W * 0.22,
      H * 0.22,
      originX + dir * W * 0.19,
      H * 0.42,
      originX + dir * W * 0.11,
      H * 0.49,
    );
    // Subtle athletic V-chevron dip at center chest
    ctx.bezierCurveTo(
      originX + dir * W * 0.055,
      H * 0.535,
      originX + dir * W * 0.02,
      H * 0.555,
      originX,
      H * 0.555,
    );
    ctx.closePath();
    ctx.fill();
  };

  const yokeGrad = ctx.createLinearGradient(0, 0, 0, H * 0.56);
  yokeGrad.addColorStop(0, shiftRgb(accent, 10, 8, 8));
  yokeGrad.addColorStop(0.65, shiftRgb(accent, 0, 0, 0));
  yokeGrad.addColorStop(1, shiftRgb(accent, -16, -12, -12));
  ctx.fillStyle = yokeGrad;

  // Left half of front (u = 0 -> 0.23) and right half of front (u = 1.0 -> 0.77)
  drawYokeHalf(0, 1);
  drawYokeHalf(W, -1);

  // Subtle curved upper-back shoulder yoke connecting cleanly between side seams
  ctx.beginPath();
  ctx.moveTo(W * 0.21, 0);
  ctx.lineTo(W * 0.79, 0);
  ctx.lineTo(W * 0.79, H * 0.22);
  ctx.bezierCurveTo(W * 0.66, H * 0.30, W * 0.34, H * 0.30, W * 0.21, H * 0.22);
  ctx.closePath();
  ctx.fill();
}

/** Creates an athletic jersey fabric weave bump + roughness pair (512x512). */
export function createFabricWeaveTextures(maxAniso: number): {
  bump: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const [bCanvas, bCtx] = makeCanvas(512, 512);
  const [rCanvas, rCtx] = makeCanvas(512, 512);

  bCtx.fillStyle = '#7f7f7f';
  bCtx.fillRect(0, 0, 512, 512);
  rCtx.fillStyle = '#e0e0e0';
  rCtx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 6) {
    for (let x = 0; x < 512; x += 6) {
      const alt = ((x / 6 + y / 6) % 2) === 0;
      bCtx.fillStyle = alt ? '#9d9d9d' : '#636363';
      bCtx.fillRect(x, y, 4, 4);
      rCtx.fillStyle = alt ? '#d6d6d6' : '#f0f0f0';
      rCtx.fillRect(x, y, 4, 4);
    }
  }

  // Subtle vertical jersey seam lines
  bCtx.fillStyle = '#525252';
  bCtx.fillRect(254, 0, 4, 512);

  const setup = (canvas: HTMLCanvasElement) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = maxAniso;
    tex.needsUpdate = true;
    return tex;
  };

  return { bump: setup(bCanvas), roughness: setup(rCanvas) };
}

/** Creates a rich walnut wood-grain texture for racket handles & blades. */
export function createWalnutWoodTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#5b3a22';
  ctx.fillRect(0, 0, 512, 512);

  for (let x = 0; x < 512; x += 2) {
    const wave = Math.sin(x * 0.08) * 14 + Math.cos(x * 0.025) * 20;
    const tone = Math.sin((x + wave) * 0.14);
    const r = 90 + tone * 26;
    const g = 56 + tone * 18;
    const b = 33 + tone * 12;
    ctx.fillStyle = `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
    ctx.fillRect(x, 0, 2, 512);
  }
  for (let i = 0; i < 420; i++) {
    const px = (i * 83) % 512;
    const py = (i * 47) % 512;
    ctx.fillStyle = 'rgba(28, 16, 9, 0.2)';
    ctx.fillRect(px, py, 2, 26);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an alpha-cutout tropical ficus / monstera-inspired leaf card texture
 * with realistic central midrib, lateral veins, sheen gradient, and organic edge.
 */
export function createLeafCardTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.clearRect(0, 0, 512, 512);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(256, 496);
  ctx.bezierCurveTo(106, 412, 58, 224, 152, 108);
  ctx.quadraticCurveTo(212, 38, 256, 14);
  ctx.quadraticCurveTo(300, 38, 360, 108);
  ctx.bezierCurveTo(454, 224, 406, 412, 256, 496);
  ctx.closePath();

  const grad = ctx.createLinearGradient(120, 460, 380, 40);
  grad.addColorStop(0, '#2a4a24');
  grad.addColorStop(0.45, '#3b662f');
  grad.addColorStop(0.78, '#4e7d3c');
  grad.addColorStop(1, '#68984c');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.clip();

  // Soft sunlit specular variation across blade halves
  const sideShade = ctx.createLinearGradient(80, 256, 432, 256);
  sideShade.addColorStop(0, 'rgba(18, 36, 14, 0.28)');
  sideShade.addColorStop(0.49, 'rgba(255, 255, 210, 0.08)');
  sideShade.addColorStop(0.51, 'rgba(18, 36, 14, 0.14)');
  sideShade.addColorStop(1, 'rgba(170, 210, 118, 0.18)');
  ctx.fillStyle = sideShade;
  ctx.fillRect(0, 0, 512, 512);

  // Central midrib
  ctx.strokeStyle = '#7ba65b';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(256, 496);
  ctx.quadraticCurveTo(250, 260, 256, 30);
  ctx.stroke();

  // Lateral veins
  ctx.strokeStyle = 'rgba(142, 186, 104, 0.56)';
  ctx.lineWidth = 3.2;
  for (let i = 0; i < 8; i++) {
    const y0 = 430 - i * 48;
    const span = 128 - Math.abs(i - 2.6) * 18;
    ctx.beginPath();
    ctx.moveTo(254, y0);
    ctx.quadraticCurveTo(254 - span * 0.55, y0 - 16, 254 - span, y0 - 52);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(258, y0 - 12);
    ctx.quadraticCurveTo(258 + span * 0.55, y0 - 28, 258 + span, y0 - 64);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

/** Creates subtle hair strand alpha/bump texture so hair reads textured instead of plastic. */
export function createHairStrandBumpTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#777777';
  ctx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 2) {
    const shade = 78 + ((x * 29) % 86);
    ctx.strokeStyle = `rgb(${shade},${shade},${shade})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + Math.sin(x * 0.1) * 10, 170, x - Math.cos(x * 0.08) * 10, 340, x, 512);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}
