import test from 'node:test';
import assert from 'node:assert/strict';
import { nextRound, tournamentStep } from './tournament';

test('turnuva: galibiyet ilerletir, son tur şampiyon yapar', () => {
  assert.equal(tournamentStep(0, 3, true), 'next');
  assert.equal(nextRound(0, 'next'), 1);
  assert.equal(tournamentStep(2, 3, true), 'champion');
});

test('turnuva: yenilgi baştan başlatır', () => {
  assert.equal(tournamentStep(1, 3, false), 'eliminated');
  assert.equal(nextRound(1, 'eliminated'), 0);
});
