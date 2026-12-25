import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PARTY_MODIFIERS,
  PARTY_RALLY_SPEED_CAP,
  countActivePartyModifiers,
  getPartyBallRadius,
  getPartyDragMult,
  getPartyGravityMult,
  getPartyRallySpeedMult,
  hasActivePartyModifiers,
  listActivePartyLabels,
  sanitizePartyModifiers,
} from './partyModifiers';
import { BALL_RADIUS } from './rules';
import { integrateBall } from './physics';
import { validateClientMessage } from './networkTypes';

describe('partyModifiers', () => {
  it('varsayılan olarak hiçbir modifikatör aktif değildir', () => {
    assert.equal(hasActivePartyModifiers(DEFAULT_PARTY_MODIFIERS), false);
    assert.equal(countActivePartyModifiers(DEFAULT_PARTY_MODIFIERS), 0);
    assert.equal(getPartyBallRadius(DEFAULT_PARTY_MODIFIERS), BALL_RADIUS);
    assert.equal(getPartyGravityMult(DEFAULT_PARTY_MODIFIERS), 1);
    assert.equal(getPartyRallySpeedMult(DEFAULT_PARTY_MODIFIERS, 10), 1);
  });

  it('geçersiz değerleri güvenli aralıklara çeker', () => {
    const clean = sanitizePartyModifiers({
      doubleBall: 1,
      ballScaleMode: 'invalid',
      lowGravity: true,
      lowGravityMult: 0.01,
      neonDarkRoom: true,
    });
    assert.equal(clean.doubleBall, true);
    assert.equal(clean.ballScaleMode, 'normal');
    assert.equal(clean.lowGravityMult, 0.45);
    assert.equal(clean.neonDarkRoom, true);
    assert.equal(countActivePartyModifiers(clean), 3);
    assert.ok(listActivePartyLabels(clean).includes('Neon Top'));
  });

  it('hızlanan ralli her vuruşta %5 artar ve güvenli üst sınırda durur', () => {
    const mods = { ...DEFAULT_PARTY_MODIFIERS, escalatingRally: true };
    const r1 = getPartyRallySpeedMult(mods, 1);
    const r5 = getPartyRallySpeedMult(mods, 5);
    const r40 = getPartyRallySpeedMult(mods, 40);
    assert.ok(Math.abs(r1 - 1.05) < 1e-6);
    assert.ok(r5 > r1);
    assert.equal(r40, PARTY_RALLY_SPEED_CAP);
  });

  it('dev ve mikro top yarıçap/sürüklenme dengesini ölçekler', () => {
    const giant = { ...DEFAULT_PARTY_MODIFIERS, ballScaleMode: 'giant' as const };
    const micro = { ...DEFAULT_PARTY_MODIFIERS, ballScaleMode: 'micro' as const };
    assert.ok(getPartyBallRadius(giant) > BALL_RADIUS);
    assert.ok(getPartyBallRadius(micro) < BALL_RADIUS);
    assert.ok(getPartyDragMult(giant) > getPartyDragMult(micro));
  });

  it('düşük yerçekimi integrateBall içinde daha uzun süzülme sağlar', () => {
    const pNorm = { x: 0, y: 1.5, z: 0 };
    const vNorm = { x: 0, y: 0, z: -2 };
    const pLow = { x: 0, y: 1.5, z: 0 };
    const vLow = { x: 0, y: 0, z: -2 };
    for (let i = 0; i < 60; i++) {
      integrateBall(pNorm, vNorm, 0, 1 / 120, 0, 1, 1, 1);
      integrateBall(pLow, vLow, 0, 1 / 120, 0, 1, 0.55, 1);
    }
    assert.ok(pLow.y > pNorm.y);
  });

  it('validateClientMessage room:modifiers mesajını doğrular ve temizler', () => {
    const parsed = validateClientMessage({
      type: 'room:modifiers',
      modifiers: {
        doubleBall: true,
        escalatingRally: true,
        ballScaleMode: 'giant',
        lowGravity: true,
        lowGravityMult: 9.9,
        neonDarkRoom: false,
      },
    });
    assert.ok(parsed && parsed.type === 'room:modifiers');
    assert.equal(parsed.modifiers.doubleBall, true);
    assert.equal(parsed.modifiers.ballScaleMode, 'giant');
    assert.equal(parsed.modifiers.lowGravityMult, 0.9);
  });
});
