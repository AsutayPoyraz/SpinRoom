import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyTournamentResult,
  createEmptyTournament,
  nextRound,
  sanitizeTournament,
  tournamentStep,
} from './tournament';

test('turnuva: galibiyet ilerletir, son tur şampiyon yapar', () => {
  assert.equal(tournamentStep(0, 3, true), 'next');
  assert.equal(nextRound(0, 'next'), 1);
  assert.equal(tournamentStep(2, 3, true), 'champion');
});

test('turnuva: yenilgi baştan başlatır', () => {
  assert.equal(tournamentStep(1, 3, false), 'eliminated');
  assert.equal(nextRound(1, 'eliminated'), 0);
});

test('sanitizeTournament: bozuk veya eksik verileri güvenli sınırlara çeker', () => {
  const clean = sanitizeTournament({ currentRound: 9, trophies: -2, inProgress: 'yes', lastChampionAt: -10 }, 3);
  assert.deepEqual(clean, {
    currentRound: 2,
    inProgress: false,
    trophies: 0,
    lastChampionAt: null,
  });
  assert.deepEqual(sanitizeTournament(null, 3), createEmptyTournament());
});

test('applyTournamentResult: ilerleme, kupa kazanma ve elenme akışı', () => {
  let state = createEmptyTournament();
  const r1 = applyTournamentResult(state, 0, 3, true, 1000);
  assert.equal(r1.step, 'next');
  assert.equal(r1.state.inProgress, true);
  assert.equal(r1.state.currentRound, 1);

  const r2 = applyTournamentResult(r1.state, 1, 3, true, 2000);
  assert.equal(r2.step, 'next');
  assert.equal(r2.state.currentRound, 2);

  const champ = applyTournamentResult(r2.state, 2, 3, true, 3000);
  assert.equal(champ.step, 'champion');
  assert.equal(champ.state.inProgress, false);
  assert.equal(champ.state.currentRound, 0);
  assert.equal(champ.state.trophies, 1);
  assert.equal(champ.state.lastChampionAt, 3000);

  const elim = applyTournamentResult(r2.state, 2, 3, false, 4000);
  assert.equal(elim.step, 'eliminated');
  assert.equal(elim.state.inProgress, false);
  assert.equal(elim.state.currentRound, 0);
  assert.equal(elim.state.trophies, 0);
});

