export type GestureMood =
  | 'neutral'
  | 'invite'
  | 'question'
  | 'excited'
  | 'agree'
  | 'laugh'
  | 'thinking'
  | 'frustrated';

export interface LimbRot {
  x: number;
  y: number;
  z: number;
}

export interface ArmPoseSpec {
  shoulder: LimbRot;
  elbow: LimbRot;
  wrist: LimbRot;
  /** 0 = neredeyse açık, 0.35..0.55 = doğal dinlenme kıvrımı, 1 = kapalı/yumruk */
  fingerCurl: number;
  fingerSpread: number;
  thumbCurl: number;
}

export interface SeatedPoseSpec {
  hipsY: number;
  spine: LimbRot;
  chest: LimbRot;
  neck: LimbRot;
  head: LimbRot;
  hipL: LimbRot;
  kneeL: LimbRot;
  hipR: LimbRot;
  kneeR: LimbRot;
  leftArm: ArmPoseSpec;
  rightArm: ArmPoseSpec;
}

export interface SeatedGestureInput {
  speaking: boolean;
  mood: GestureMood;
  /** Aktif cümle içi ilerleme (0..1) */
  lineProgress: number;
  /** Konuşmayan dinleyicinin dikkat ve baş onay ağırlığı (0..1) */
  listenerAttention: number;
  /** Kare süresi (saniye) */
  dt: number;
}

export interface HandJointTargets {
  fingerProximalX: [number, number, number, number];
  fingerDistalX: [number, number, number, number];
  fingerSpreadZ: [number, number, number, number];
  thumbProximal: LimbRot;
  thumbDistalX: number;
}

// Turkish keyword / punctuation mood classifier for dialogue lines
const RE_LAUGH = /\b(haha+|hehe+|hihi+|güldüm|gülüyorum|espri|şaka|komik)\b/i;
const RE_THINKING = /\b(dur bakayım|bilmem|hmm+|acaba|düşüneyim|bakalım|sanki|emin değilim)\b/i;
const RE_INVITE = /\b(hadi|haydi|oynayalım|başlayalım|yapalım|buyur|gel\b|seçeyim|bekliyorum|var mısın)\b/i;
const RE_AGREE = /\b(olur|tamam|eyvallah|süper|aynen|peki|harika|kesinlikle|anlaştık|katılıyorum)\b/i;
const RE_EXCITED = /\b(turnuva|şampiyon|meydan|süper|harika|müthiş|hazır|efsane)\b/i;
const RE_QUESTION_WORDS = /\b(mı|mi|mu|mü|mısın|misin|yapsak|ne dersin|ne diyorsun|var mı)\b/i;

export function detectGestureMood(text: string, explicitMood?: GestureMood): GestureMood {
  if (explicitMood) return explicitMood;
  const normalized = text.trim();
  if (!normalized) return 'neutral';

  if (RE_LAUGH.test(normalized)) return 'laugh';
  if (RE_THINKING.test(normalized)) return 'thinking';
  if (normalized.includes('?') || RE_QUESTION_WORDS.test(normalized)) return 'question';
  if (RE_INVITE.test(normalized)) return 'invite';
  if (RE_AGREE.test(normalized) && !normalized.includes('!')) return 'agree';
  if (normalized.includes('!') || RE_EXCITED.test(normalized)) return 'excited';
  if (RE_AGREE.test(normalized)) return 'agree';
  return 'neutral';
}

export function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

export function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function dampValue(current: number, target: number, lambda: number, dt: number): number {
  if (dt <= 0) return current;
  return target + (current - target) * Math.exp(-lambda * dt);
}

export function lerpValue(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function clampRange(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Dirsek eklemini anatomik menteşe sınırlarına kilitler:
 * ön kol asla geriye bükülmez ve yana/eksene aşırı burkulmaz.
 */
export function clampElbowHinge(arm: ArmPoseSpec): void {
  arm.elbow.x = clampRange(arm.elbow.x, -2.35, -0.08);
  arm.elbow.y = clampRange(arm.elbow.y, -0.32, 0.32);
  arm.elbow.z = clampRange(arm.elbow.z, -0.14, 0.14);
}

/**
 * Parmak kıvrımı (0..1) ve parmak aralığına göre her parmağın 2 eklem açısını hesaplar.
 * Zero-GC: çağıranın önceden ayırdığı `out` nesnesini günceller.
 */
export function computeHandJointTargets(
  curl: number,
  spread: number,
  thumbCurl: number,
  gripFactor: number,
  isLeft: boolean,
  out: HandJointTargets,
): void {
  const s = isLeft ? -1 : 1;
  const c = clamp01(curl);
  const g = clamp01(gripFactor);
  const sp = Math.max(-0.15, Math.min(0.4, spread));

  // İşaret -> serçe parmağına doğru kademeli doğal kıvrım (serçe daha kıvrık)
  const cascade = [0.76, 0.92, 1.08, 1.24];
  const spreadOffsets = [0.09, 0.03, -0.035, -0.105];

  for (let i = 0; i < 4; i++) {
    const relaxedProx = 0.24 + c * 0.72 * cascade[i];
    const relaxedDist = 0.26 + c * 0.86 * cascade[i];
    const gripProx = 1.02 + i * 0.07;
    const gripDist = 1.16 + i * 0.06;

    out.fingerProximalX[i] = lerpValue(relaxedProx, gripProx, g);
    out.fingerDistalX[i] = lerpValue(relaxedDist, gripDist, g);
    out.fingerSpreadZ[i] = s * lerpValue(spreadOffsets[i] * (0.4 + sp * 2.2), 0.02 - i * 0.02, g);
  }

  // Başparmak hafif öne ve içe doğal karşıt açıda
  const tC = clamp01(thumbCurl);
  out.thumbProximal.x = lerpValue(0.26 + tC * 0.34, 0.62, g);
  out.thumbProximal.y = -s * lerpValue(0.28 + tC * 0.14, 0.36, g);
  out.thumbProximal.z = -s * lerpValue(0.44 - tC * 0.12, -0.46, g);
  out.thumbDistalX = lerpValue(0.22 + tC * 0.36, 0.56, g);
}

/**
 * Koltuktaki 3 karakter + ön sandalyedeki oyuncu için asimetrik, birbirinin alanına girmeyen
 * (anti-clipping) ve ellerin uyluk/minder üstüne oturduğu rahat idle pozlarını hesaplar.
 * Zero-GC: `out` nesnesini yerinde günceller.
 */
export function evaluateSeatedIdlePose(variant: number, time: number, out: SeatedPoseSpec): void {
  const v = ((variant % 4) + 4) % 4;
  const phase = v * 1.45;
  const breath = Math.sin(time * 1.85 + phase);
  const breathSlow = Math.sin(time * 0.92 + phase * 0.7);
  const shift = Math.sin(time * 0.44 + phase * 1.3);
  // Birkaç saniyede bir hafif parmak kıpırdatma / gevşeme dalgası
  const fingerFidgetL = Math.max(0, Math.sin(time * 0.68 + phase)) * 0.075;
  const fingerFidgetR = Math.max(0, Math.sin(time * 0.58 + phase + 2.1)) * 0.075;

  out.hipsY = 0.5 + breath * 0.0035;

  if (v === 0) {
    // SOL KARAKTER (Can, z=-4.98): Düşük rahat omuzlar.
    // Sol el (-X local, koltuk dış kenarı) mindere serbest yaslı; sağ el (+X, Deniz tarafı) içe kıvrık sağ uyluk üstünde.
    out.spine.x = -0.10 + breath * 0.012;
    out.spine.y = 0.07 + shift * 0.025;
    out.spine.z = -0.025 + shift * 0.01;
    out.chest.x = -0.05 + breath * 0.008;
    out.chest.y = 0.06 + breathSlow * 0.02;
    out.chest.z = 0.015;
    out.neck.x = 0.07;
    out.neck.y = -0.04;
    out.neck.z = 0;
    out.head.x = 0.02 + breathSlow * 0.02;
    out.head.y = 0.04 + shift * 0.04;
    out.head.z = -0.02;

    out.hipL.x = -1.52;
    out.hipL.y = 0.14;
    out.hipL.z = 0.09;
    out.kneeL.x = 1.54;
    out.kneeL.y = 0;
    out.kneeL.z = 0;

    out.hipR.x = -1.52;
    out.hipR.y = -0.06;
    out.hipR.z = -0.05;
    out.kneeR.x = 1.54;
    out.kneeR.y = 0;
    out.kneeR.z = 0;

    // Sol kol: dış tarafa (-X) doğru rahatça açılıp koltuk minderine yaslanır (y ≈ 0.56, x ≈ -0.25)
    out.leftArm.shoulder.x = -0.05 + breath * 0.01;
    out.leftArm.shoulder.y = 0.06;
    out.leftArm.shoulder.z = -0.16;
    out.leftArm.elbow.x = -0.58 + breathSlow * 0.02;
    out.leftArm.elbow.y = -0.08;
    out.leftArm.elbow.z = 0.04;
    out.leftArm.wrist.x = 0.18;
    out.leftArm.wrist.y = 0.16;
    out.leftArm.wrist.z = 0.12;
    out.leftArm.fingerCurl = 0.44 + fingerFidgetL;
    out.leftArm.fingerSpread = 0.08;
    out.leftArm.thumbCurl = 0.36;

    // Sağ kol: Deniz tarafına taşmamak için gövdeye yakın, el sağ uyluk üzerinde dinlenir
    out.rightArm.shoulder.x = -0.12 + breath * 0.01;
    out.rightArm.shoulder.y = -0.16;
    out.rightArm.shoulder.z = -0.05;
    out.rightArm.elbow.x = -0.96 + breathSlow * 0.02;
    out.rightArm.elbow.y = 0.24;
    out.rightArm.elbow.z = -0.06;
    out.rightArm.wrist.x = 0.16;
    out.rightArm.wrist.y = -0.14;
    out.rightArm.wrist.z = -0.22;
    out.rightArm.fingerCurl = 0.52 + fingerFidgetR;
    out.rightArm.fingerSpread = 0.04;
    out.rightArm.thumbCurl = 0.42;
  } else if (v === 1) {
    // ORTA KARAKTER (Deniz, z=-4.40): Her iki yanında arkadaş var; kollar dar koridorda (|localX| <= 0.21m).
    // Sağ dirsek uyluk üstünde destekli ve el hafif sarkık; sol kol gövdeye yakın, el sol uyluk üstünde gevşek.
    out.spine.x = 0.10 + breath * 0.012;
    out.spine.y = shift * 0.025;
    out.spine.z = 0.01;
    out.chest.x = 0.08 + breath * 0.008;
    out.chest.y = breathSlow * 0.02;
    out.chest.z = 0;
    out.neck.x = -0.09;
    out.neck.y = 0;
    out.neck.z = 0;
    out.head.x = -0.04 + breathSlow * 0.02;
    out.head.y = shift * 0.04;
    out.head.z = 0.015;

    out.hipL.x = -1.53;
    out.hipL.y = 0.11;
    out.hipL.z = 0.06;
    out.kneeL.x = 1.55;
    out.kneeL.y = 0;
    out.kneeL.z = 0;

    out.hipR.x = -1.53;
    out.hipR.y = -0.11;
    out.hipR.z = -0.06;
    out.kneeR.x = 1.55;
    out.kneeR.y = 0;
    out.kneeR.z = 0;

    // Sağ dirsek uyluğa yakın destekli, el dizlerin arasında rahatça sarkık
    out.rightArm.shoulder.x = -0.34 + breath * 0.01;
    out.rightArm.shoulder.y = -0.12;
    out.rightArm.shoulder.z = -0.05;
    out.rightArm.elbow.x = -0.82 + breathSlow * 0.025;
    out.rightArm.elbow.y = 0.22;
    out.rightArm.elbow.z = -0.08;
    out.rightArm.wrist.x = 0.34;
    out.rightArm.wrist.y = 0.12;
    out.rightArm.wrist.z = -0.18;
    out.rightArm.fingerCurl = 0.56 + fingerFidgetR;
    out.rightArm.fingerSpread = 0.04;
    out.rightArm.thumbCurl = 0.45;

    // Sol kol gövdeye bitişik, el sol uyluk üstünde dinleniyor
    out.leftArm.shoulder.x = -0.08 + breath * 0.01;
    out.leftArm.shoulder.y = 0.14;
    out.leftArm.shoulder.z = 0.06;
    out.leftArm.elbow.x = -0.98 + breathSlow * 0.02;
    out.leftArm.elbow.y = -0.20;
    out.leftArm.elbow.z = 0.07;
    out.leftArm.wrist.x = 0.14;
    out.leftArm.wrist.y = 0.14;
    out.leftArm.wrist.z = 0.20;
    out.leftArm.fingerCurl = 0.48 + fingerFidgetL;
    out.leftArm.fingerSpread = 0.05;
    out.leftArm.thumbCurl = 0.38;
  } else if (v === 2) {
    // SAĞ KARAKTER (Kerem, z=-3.82): Dik ve rahat oturma eğimi (çarpık gövde/boyun bükülmesi yok).
    // Seçenek B: Dış taraftaki kol (+X, koltuk dış kenarı) sırtlığa gömülmek yerine ön minder/uyluk köşesine doğal yaslı;
    // iç taraftaki kol (-X, Deniz tarafı) yumuşatılmış dirsekle sol uyluğun üstünde dinleniyor.
    out.spine.x = -0.05 + breath * 0.01;
    out.spine.y = shift * 0.018;
    out.spine.z = 0;
    out.chest.x = -0.02 + breath * 0.008;
    out.chest.y = breathSlow * 0.015;
    out.chest.z = 0;
    out.neck.x = 0.05;
    out.neck.y = 0;
    out.neck.z = 0;
    out.head.x = 0.02 + breathSlow * 0.016;
    out.head.y = shift * 0.024;
    out.head.z = 0;

    out.hipL.x = -1.52;
    out.hipL.y = 0.07;
    out.hipL.z = 0.05;
    out.kneeL.x = 1.54;
    out.kneeL.y = 0;
    out.kneeL.z = 0;

    out.hipR.x = -1.52;
    out.hipR.y = -0.14;
    out.hipR.z = -0.08;
    out.kneeR.x = 1.54;
    out.kneeR.y = 0;
    out.kneeR.z = 0;

    // Dış kol (+X, izleyiciye göre sağ): sırtlığın tamamen önünde, ön minder/dış uyluk kenarında gevşek dinlenir
    out.rightArm.shoulder.x = -0.02 + breath * 0.01;
    out.rightArm.shoulder.y = -0.04;
    out.rightArm.shoulder.z = 0.21;
    out.rightArm.elbow.x = -0.54 + breathSlow * 0.02;
    out.rightArm.elbow.y = 0.08;
    out.rightArm.elbow.z = -0.04;
    out.rightArm.wrist.x = 0.16;
    out.rightArm.wrist.y = 0.14;
    out.rightArm.wrist.z = -0.12;
    out.rightArm.fingerCurl = 0.44 + fingerFidgetR;
    out.rightArm.fingerSpread = 0.07;
    out.rightArm.thumbCurl = 0.34;

    // İç kol (-X, Deniz tarafı): dirsek yumuşatılmış, el uyluk yüzeyine gömülmeden doğal konumlu
    out.leftArm.shoulder.x = -0.06 + breath * 0.01;
    out.leftArm.shoulder.y = 0.16;
    out.leftArm.shoulder.z = 0.04;
    out.leftArm.elbow.x = -0.82 + breathSlow * 0.02;
    out.leftArm.elbow.y = -0.18;
    out.leftArm.elbow.z = 0.04;
    out.leftArm.wrist.x = 0.14;
    out.leftArm.wrist.y = 0.12;
    out.leftArm.wrist.z = 0.18;
    out.leftArm.fingerCurl = 0.50 + fingerFidgetL;
    out.leftArm.fingerSpread = 0.05;
    out.leftArm.thumbCurl = 0.40;
  } else {
    // ÖN SANDALYEDEKİ OYUNCU (variant 3): Hafif öne eğik, ön kollar/eller uylukların üzerinde doğal konumda.
    out.spine.x = 0.09 + breath * 0.012;
    out.spine.y = shift * 0.02;
    out.spine.z = 0;
    out.chest.x = 0.07 + breath * 0.008;
    out.chest.y = breathSlow * 0.016;
    out.chest.z = 0;
    out.neck.x = -0.09;
    out.neck.y = 0;
    out.neck.z = 0;
    out.head.x = -0.04 + breathSlow * 0.018;
    out.head.y = shift * 0.035;
    out.head.z = 0;

    out.hipL.x = -1.53;
    out.hipL.y = 0.10;
    out.hipL.z = 0.06;
    out.kneeL.x = 1.55;
    out.kneeL.y = 0;
    out.kneeL.z = 0;

    out.hipR.x = -1.53;
    out.hipR.y = -0.10;
    out.hipR.z = -0.06;
    out.kneeR.x = 1.55;
    out.kneeR.y = 0;
    out.kneeR.z = 0;

    // Sol ön kol sol uyluk üstünde, el hafif içe dönük
    out.leftArm.shoulder.x = -0.14 + breath * 0.01;
    out.leftArm.shoulder.y = 0.12;
    out.leftArm.shoulder.z = 0.04;
    out.leftArm.elbow.x = -0.84 + breathSlow * 0.02;
    out.leftArm.elbow.y = -0.18;
    out.leftArm.elbow.z = 0.06;
    out.leftArm.wrist.x = 0.16;
    out.leftArm.wrist.y = 0.14;
    out.leftArm.wrist.z = 0.18;
    out.leftArm.fingerCurl = 0.46 + fingerFidgetL;
    out.leftArm.fingerSpread = 0.06;
    out.leftArm.thumbCurl = 0.36;

    // Sağ ön kol sağ uyluk üstünde, hafifçe daha önde
    out.rightArm.shoulder.x = -0.18 + breath * 0.01;
    out.rightArm.shoulder.y = -0.10;
    out.rightArm.shoulder.z = -0.03;
    out.rightArm.elbow.x = -0.88 + breathSlow * 0.02;
    out.rightArm.elbow.y = 0.16;
    out.rightArm.elbow.z = -0.06;
    out.rightArm.wrist.x = 0.14;
    out.rightArm.wrist.y = -0.16;
    out.rightArm.wrist.z = -0.22;
    out.rightArm.fingerCurl = 0.48 + fingerFidgetR;
    out.rightArm.fingerSpread = 0.05;
    out.rightArm.thumbCurl = 0.38;
  }

  clampElbowHinge(out.leftArm);
  clampElbowHinge(out.rightArm);
}

function addArmDelta(
  arm: ArmPoseSpec,
  sx: number,
  sy: number,
  sz: number,
  ex: number,
  ey: number,
  ez: number,
  wx: number,
  wy: number,
  wz: number,
  curlDelta: number,
  spreadDelta: number,
  weight: number,
): void {
  arm.shoulder.x += sx * weight;
  arm.shoulder.y += sy * weight;
  arm.shoulder.z += sz * weight;
  arm.elbow.x += ex * weight;
  arm.elbow.y += ey * weight;
  arm.elbow.z += ez * weight;
  arm.wrist.x += wx * weight;
  arm.wrist.y += wy * weight;
  arm.wrist.z += wz * weight;
  arm.fingerCurl = clamp01(arm.fingerCurl + curlDelta * weight);
  arm.fingerSpread += spreadDelta * weight;
}

/**
 * Konuşmacı / dinleyici jestlerini mevcut idle pozunun üstüne yumuşakça harmanlar (anti-clipping sınırlarıyla).
 * Zero-GC: `target` nesnesini yerinde günceller.
 */
export function applySeatedGestureOverlay(
  variant: number,
  time: number,
  gesture: SeatedGestureInput,
  target: SeatedPoseSpec,
): void {
  const v = ((variant % 4) + 4) % 4;
  // Koltuk ortasında (Deniz) veya komşu kol tarafında yan çarpışmayı önleyen sıkı Z sınırı
  const isMiddle = v === 1;
  const maxOutwardZ = isMiddle ? 0.07 : 0.16;

  if (!gesture.speaking) {
    // Dinleyici canlılığı: konuşana hafif baş onayı ve mikro duruş tepkisi
    const att = clamp01(gesture.listenerAttention);
    if (att > 0.001) {
      const nod = Math.max(0, Math.sin(time * 2.1 + v * 1.7)) * 0.055 * att;
      target.head.x += nod;
      target.neck.x += nod * 0.35;
      target.chest.x += 0.02 * att;
    }
    return;
  }

  // Cümle başı/sonu yumuşak ease-in-out penceresi + cümle içinde 2–3 doğal vurgu atışı
  const p = clamp01(gesture.lineProgress);
  const envelope = smoothstep01(0.0, 0.16, p) * (1 - smoothstep01(0.8, 1.0, p));
  if (envelope <= 0.001) return;

  const beat2 = Math.sin(p * Math.PI * 2.0);
  const beat3 = Math.sin(p * Math.PI * 3.0);
  const pulse = 0.55 + 0.45 * Math.abs(beat2);

  // Sol/sağ baskın el seçimi (koltuktaki komşuyla çarpışmayan el tercih edilir)
  const preferLeft = v === 0; // Can sol eli dış kenarda özgür; diğerleri sağ eli veya iki eli dar koridorda kullanır

  switch (gesture.mood) {
    case 'invite': {
      // Tek el avucu yukarı/açık şekilde oyuncuya veya masaya yönelir + hafif öne eğilme
      target.spine.x += 0.09 * envelope;
      target.chest.x += 0.06 * envelope;
      const reachWave = envelope * (0.75 + 0.25 * beat2);
      if (preferLeft) {
        addArmDelta(
          target.leftArm,
          -0.46, 0.14, 0.06,
          -0.22, -0.32, 0.12,
          -0.18, -0.38, -0.36,
          -0.24, 0.14,
          reachWave,
        );
      } else {
        addArmDelta(
          target.rightArm,
          -0.48, -0.14, -0.05,
          -0.18, 0.32, -0.12,
          -0.18, 0.38, 0.34,
          -0.24, 0.14,
          reachWave,
        );
      }
      break;
    }

    case 'question': {
      // Bir veya iki el hafif kalkıp avuç içleri yukarı açılır + çok hafif omuz silkme
      const qEnv = envelope * (0.7 + 0.3 * Math.sin(p * Math.PI * 2));
      target.head.z += 0.055 * envelope;
      target.chest.x -= 0.02 * envelope;

      // Dar koridordaki omuz açıklığı komşuya girmeyecek şekilde sınırlı
      const lOutZ = isMiddle ? -0.04 : -0.1;
      const rOutZ = isMiddle ? 0.04 : 0.1;
      addArmDelta(
        target.leftArm,
        -0.36, 0.12, lOutZ,
        -0.24, -0.36, 0.08,
        -0.2, -0.45, -0.35,
        -0.26, 0.14,
        qEnv * (v === 2 ? 0.65 : 1.0),
      );
      addArmDelta(
        target.rightArm,
        -0.34, -0.12, rOutZ,
        -0.22, 0.34, -0.08,
        -0.2, 0.45, 0.35,
        -0.26, 0.14,
        qEnv * (v === 2 ? 0.45 : 0.85),
      );
      break;
    }

    case 'excited': {
      // Daha enerjik ve hızlı ön kol/el vurguları + hafif gövde dikleşmesi
      target.spine.x += 0.08 * envelope;
      target.chest.x -= 0.04 * envelope;
      const energy = envelope * (0.65 + 0.35 * Math.sin(p * Math.PI * 3.5));
      const alt = beat3 * 0.16 * envelope;

      addArmDelta(
        target.rightArm,
        -0.44 + alt, -0.08, 0.02,
        -0.38 - alt * 0.6, 0.18, -0.05,
        -0.12, 0.24, 0.22,
        -0.14, 0.08,
        v === 2 ? energy * 0.45 : energy,
      );
      addArmDelta(
        target.leftArm,
        -0.42 - alt, 0.08, -0.02,
        -0.34 + alt * 0.6, -0.18, 0.05,
        -0.12, -0.24, -0.22,
        -0.14, 0.08,
        energy * (v === 2 ? 1.0 : 0.8),
      );
      break;
    }

    case 'agree': {
      // Kısa ve rahat bir el onayı + baş sallama
      const nod = Math.sin(p * Math.PI * 2.5) * 0.09 * envelope;
      target.head.x += nod;
      target.neck.x += nod * 0.4;
      const aWave = envelope * Math.sin(p * Math.PI * 2);
      if (preferLeft) {
        addArmDelta(
          target.leftArm,
          -0.28, 0.08, -0.02,
          -0.26, -0.14, 0.04,
          -0.16, -0.18, -0.16,
          -0.14, 0.06,
          Math.abs(aWave),
        );
      } else {
        addArmDelta(
          target.rightArm,
          -0.28, -0.08, 0.02,
          -0.26, 0.14, -0.04,
          -0.16, 0.18, 0.16,
          -0.14, 0.06,
          Math.abs(aWave),
        );
      }
      break;
    }

    case 'laugh': {
      // Hafif geriye yaslanma + elin kısa süreli göğüse/uyluğa dokunması
      const lBounce = Math.abs(Math.sin(p * Math.PI * 3.5)) * envelope;
      target.spine.x -= 0.08 * envelope;
      target.chest.x -= 0.05 * envelope + lBounce * 0.03;
      target.head.x -= 0.05 * envelope + lBounce * 0.04;
      addArmDelta(
        target.leftArm,
        -0.36, 0.28, 0.08,
        -0.64, -0.18, 0.08,
        0.08, -0.15, -0.1,
        -0.1, 0.04,
        envelope * 0.9,
      );
      break;
    }

    case 'thinking': {
      // Bir el kısaca çene/yüz hizasına kalkar, sonra tekrar kucağa iner
      const tCurve = smoothstep01(0.05, 0.35, p) * (1 - smoothstep01(0.65, 0.95, p));
      target.head.z += 0.06 * tCurve;
      target.head.x -= 0.04 * tCurve;
      if (preferLeft) {
        addArmDelta(
          target.leftArm,
          -0.78, 0.26, 0.12,
          -0.96, -0.22, 0.08,
          0.18, -0.2, 0.08,
          0.12, -0.02,
          tCurve,
        );
      } else {
        addArmDelta(
          target.rightArm,
          -0.8, -0.26, -0.12,
          -0.96, 0.22, -0.08,
          0.18, 0.2, -0.08,
          0.12, -0.02,
          tCurve,
        );
      }
      break;
    }

    case 'neutral':
    default: {
      // Rahat ufak tek el vurgusu (avuç hafif yana açık, 2-3 ritmik hareket)
      const beatWave = envelope * (0.55 + 0.45 * Math.sin(p * Math.PI * 2.5));
      if (preferLeft || v === 2) {
        addArmDelta(
          target.leftArm,
          -0.3, 0.12, -0.03,
          -0.25, -0.24, 0.06,
          -0.14, -0.26, -0.22,
          -0.18, 0.09,
          beatWave * pulse,
        );
      } else {
        addArmDelta(
          target.rightArm,
          -0.3, -0.12, 0.03,
          -0.25, 0.24, -0.06,
          -0.14, 0.26, 0.22,
          -0.18, 0.09,
          beatWave * pulse,
        );
      }
      break;
    }
  }

  // Son güvenlik sınırı (anti-clipping clamp): komşu koltuk bölgesine taşmayı ve ters dirsek bükülmesini engelle
  if (v === 0) {
    // Sağ taraf Deniz'e bitişik -> sağ omuz +Z açılımı kısıtlı
    target.rightArm.shoulder.z = Math.min(target.rightArm.shoulder.z, 0.08);
  } else if (v === 1) {
    // Orta koltuk -> iki omuz da +/- Z açılımında dar sınırlı
    target.leftArm.shoulder.z = Math.max(target.leftArm.shoulder.z, -maxOutwardZ);
    target.rightArm.shoulder.z = Math.min(target.rightArm.shoulder.z, maxOutwardZ);
  } else if (v === 2) {
    // Sol taraf Deniz'e bitişik -> sol omuz -Z açılımı kısıtlı
    target.leftArm.shoulder.z = Math.max(target.leftArm.shoulder.z, -0.08);
  }
  clampElbowHinge(target.leftArm);
  clampElbowHinge(target.rightArm);
}

export function createEmptySeatedPoseSpec(): SeatedPoseSpec {
  return {
    hipsY: 0.5,
    spine: { x: 0, y: 0, z: 0 },
    chest: { x: 0, y: 0, z: 0 },
    neck: { x: 0, y: 0, z: 0 },
    head: { x: 0, y: 0, z: 0 },
    hipL: { x: -1.52, y: 0.08, z: 0.06 },
    kneeL: { x: 1.54, y: 0, z: 0 },
    hipR: { x: -1.52, y: -0.08, z: -0.06 },
    kneeR: { x: 1.54, y: 0, z: 0 },
    leftArm: {
      shoulder: { x: 0, y: 0, z: 0 },
      elbow: { x: 0, y: 0, z: 0 },
      wrist: { x: 0, y: 0, z: 0 },
      fingerCurl: 0.48,
      fingerSpread: 0.05,
      thumbCurl: 0.36,
    },
    rightArm: {
      shoulder: { x: 0, y: 0, z: 0 },
      elbow: { x: 0, y: 0, z: 0 },
      wrist: { x: 0, y: 0, z: 0 },
      fingerCurl: 0.48,
      fingerSpread: 0.05,
      thumbCurl: 0.36,
    },
  };
}
