import test from 'node:test';
import assert from 'node:assert/strict';
import { AdaptiveDprController } from './adaptiveDpr';
import { sanitizeGameSettings } from './data';

test('AdaptiveDprController 45 FPS altında kademeli düşüş ve stabil FPS ile kontrollü artış yapar', () => {
  const dpr = new AdaptiveDprController({
    targetCap: 2.0,
    minRatio: 1.0,
    enabled: true,
    dropDelaySec: 3.5,
    recoverDelaySec: 6.0,
    stepDown: 0.25,
    stepUp: 0.15,
  });

  assert.equal(dpr.getState().ratio, 2.0);

  // 4 saniye boyunca 30 FPS (0.033s/kare -> 30 kare/sn)
  let changedDown = false;
  for (let i = 0; i < 120; i++) {
    const res = dpr.recordFrame(1 / 30);
    if (res.changed) changedDown = true;
  }
  assert.equal(changedDown, true);
  assert.equal(dpr.getState().ratio, 1.75);

  // Sürekli düşük FPS altında taban 1.0'ın altına düşmez
  for (let sec = 0; sec < 20; sec++) {
    for (let f = 0; f < 30; f++) {
      dpr.recordFrame(1 / 30);
    }
  }
  assert.equal(dpr.getState().ratio, 1.0);

  // 7 saniye boyunca stabil 60 FPS -> kontrollü yükselme (+0.15)
  let recovered = false;
  for (let sec = 0; sec < 7; sec++) {
    for (let f = 0; f < 60; f++) {
      const res = dpr.recordFrame(1 / 60);
      if (res.changed) recovered = true;
    }
  }
  assert.equal(recovered, true);
  assert.equal(dpr.getState().ratio, 1.15);
});

test('AdaptiveDprController duraklama/sekme geçişi (dt > 0.25s) ve devre dışı durumda DPR değiştirmez', () => {
  const dpr = new AdaptiveDprController({ targetCap: 1.5, enabled: true });
  for (let i = 0; i < 20; i++) {
    const res = dpr.recordFrame(0.8);
    assert.equal(res.changed, false);
  }
  assert.equal(dpr.getState().ratio, 1.5);

  dpr.setTarget(1.5, false);
  for (let i = 0; i < 300; i++) {
    const res = dpr.recordFrame(1 / 20);
    assert.equal(res.changed, false);
  }
  assert.equal(dpr.getState().ratio, 1.5);
});

test('sanitizeGameSettings Faz 8 ses, hassasiyet, kamera sarsıntısı ve Otomatik kaliteyi doğrular', () => {
  const s = sanitizeGameSettings({
    grafik_kalitesi: 'Otomatik',
    efekt_sesi: 140,
    muzik_sesi: -10,
    fare_hassasiyet: 300,
    dokunmatik_hassasiyet: 20,
    kamera_sarsintisi: false,
  });
  assert.equal(s.grafik_kalitesi, 'Otomatik');
  assert.equal(s.efekt_sesi, 100);
  assert.equal(s.muzik_sesi, 0);
  assert.equal(s.fare_hassasiyet, 200);
  assert.equal(s.dokunmatik_hassasiyet, 50);
  assert.equal(s.kamera_sarsintisi, false);
});
