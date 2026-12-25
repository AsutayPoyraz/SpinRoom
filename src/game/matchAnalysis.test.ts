import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MatchStats } from './matchStats';
import { analyzeMatchStats } from './matchAnalysis';
import { computeOpponentAiShot } from './rules';
import {
  computeOpponentServePlan,
  effectiveAiErrorRate,
  opponentMoveSpeed,
  preferredBackZForAiStyle,
} from './aiController';

describe('analyzeMatchStats', () => {
  it('sağ köşe baskınlığını ve koçluk önerisini doğru tespit eder', () => {
    const stats = new MatchStats();
    // Oyuncunun rakip yarıya gönderdiği 6 topun 5'i sağ köşede
    for (let i = 0; i < 5; i++) stats.bounce(0.55, -0.8, 'player');
    stats.bounce(-0.55, -0.8, 'player');
    stats.recordPlayerShot(88, 0.8);
    stats.recordPlayerShot(94, 0.9);
    stats.recordPlayerShot(58, 0.1);

    const report = analyzeMatchStats(stats, 'smacci');
    assert.equal(report.dominantSide, 'sağ');
    assert.ok(report.sidePcts[2] >= 80);
    assert.equal(report.avgSmashKmh, 91);
    assert.equal(report.aiStyleLabel, 'Smaççı (Agresif)');
    assert.ok(report.coachingTips.some((t) => t.toLowerCase().includes('sağ')));
  });

  it('backspin karşılama düşüklüğünü ve file hatası uyarısını üretir', () => {
    const stats = new MatchStats();
    stats.recordOpponentSpin(-0.8);
    stats.recordPointLossCause('net');
    stats.point('opponent', 'opponent');

    stats.recordOpponentSpin(-0.9);
    stats.recordPointLossCause('net');
    stats.point('opponent', 'opponent');

    stats.recordOpponentSpin(-0.7);
    stats.point('player', 'opponent');

    const report = analyzeMatchStats(stats);
    assert.equal(report.backspinLossPct, 67);
    assert.equal(report.netErrorPct, 100);
    assert.ok(report.coachingTips.some((t) => t.toLowerCase().includes('backspin')));
    assert.ok(report.coachingTips.some((t) => t.toLowerCase().includes('file')));
  });

  it('boş istatistikte çökmeden varsayılan koçluk mesajı döner', () => {
    const report = analyzeMatchStats(new MatchStats());
    assert.equal(report.dominantSide, 'dengeli');
    assert.equal(report.backspinLossPct, null);
    assert.ok(report.coachingTips.length >= 1);
  });
});

describe('Karakteristik AI stilleri', () => {
  const fixedRng = () => 0.4;

  it('kesmeci derin backspin üretir ve geride bekler', () => {
    const shot = computeOpponentAiShot('deniz', 2, fixedRng, null, 'kesmeci');
    assert.ok(shot.spinX < -0.7);
    assert.ok(preferredBackZForAiStyle('kesmeci') < preferredBackZForAiStyle('auto'));
    assert.ok(effectiveAiErrorRate(0.2, 'kesmeci') < 0.2);
  });

  it('smacci sert ve kısa uçuş süreli smaçlar atar', () => {
    const smash = computeOpponentAiShot('deniz', 2, fixedRng, null, 'smacci');
    const chop = computeOpponentAiShot('deniz', 2, fixedRng, null, 'kesmeci');
    assert.ok(smash.flightTime < chop.flightTime);
    assert.ok(smash.hitIntensity > chop.hitIntensity);
    assert.ok(opponentMoveSpeed('deniz', 'smacci') > opponentMoveSpeed('deniz', 'kesmeci'));
  });

  it('kose_avcisi yüksek sidespin ile sağ-sol köşe açar', () => {
    const even = computeOpponentAiShot('can', 2, fixedRng, null, 'kose_avcisi');
    const odd = computeOpponentAiShot('can', 3, fixedRng, null, 'kose_avcisi');
    assert.ok(Math.abs(even.spinZ) >= 1.5);
    assert.ok(even.aimX * odd.aimX < 0);
    const serve = computeOpponentServePlan('can', null, fixedRng, 'kose_avcisi');
    assert.ok(Math.abs(serve.spinZ) >= 1.4);
  });
});
