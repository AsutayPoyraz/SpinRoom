import test from 'node:test';
import assert from 'node:assert/strict';
import { Juggle } from './juggle';
import { sanitizeProfile } from './profile';

test('sektirme: erken basış sayılmaz, düşen top sıfırlar', () => {
  const j = new Juggle();
  assert.equal(j.press(1), true);
  assert.equal(j.press(1), false);
  for (let i = 0; i < 33; i++) j.step(1 / 60, 1);
  assert.equal(j.press(1), true);
  assert.equal(j.count, 2);
  for (let i = 0; i < 120; i++) j.step(1 / 60, 1);
  assert.equal(j.active, false);
  assert.equal(j.count, 0);
});

test('sanitizeProfile eski ve bozuk kayıtları tamamlar', () => {
  assert.equal(sanitizeProfile({ wins: 2 }).bestJuggle, 0);
  assert.equal(sanitizeProfile({ wins: 2 }).wins, 2);
  assert.equal(sanitizeProfile({ daily: { date: 5, aces: -1 } }).daily.aces, 0);
});
