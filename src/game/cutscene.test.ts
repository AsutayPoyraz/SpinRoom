import test from 'node:test';
import assert from 'node:assert/strict';
import { INTRO_END, INTRO_LINES, introStateAt } from './cutsceneController';

test('sinematik 20-25 sn sürer ve aşamalar sırayla gelir', () => {
  assert.ok(INTRO_END >= 20 && INTRO_END <= 25);
  assert.equal(introStateAt(0).phase, 'intro_establishing');
  assert.equal(introStateAt(5).line, 0);
  assert.equal(introStateAt(16).line, INTRO_LINES.length - 1);
  assert.equal(introStateAt(17).phase, 'intro_transition');
  assert.equal(introStateAt(INTRO_END).phase, 'opponent_select');
});
