import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INTRO_END,
  INTRO_LINES,
  POST_SELECT_END,
  introStateAt,
  postSelectStateAt,
} from './cutsceneController';

test('açılış sinematiği koltuktan diyaloğa ve rakip seçimine sırayla akar', () => {
  assert.ok(INTRO_END >= 12 && INTRO_END <= 20);
  assert.equal(introStateAt(0).phase, 'INTRO_SEATING');
  assert.equal(introStateAt(0).line, -1);
  assert.equal(introStateAt(4.0).phase, 'INTRO_DIALOGUE');
  assert.equal(introStateAt(4.0).line, 0);
  assert.equal(introStateAt(INTRO_END - 0.1).line, INTRO_LINES.length - 1);
  assert.equal(introStateAt(INTRO_END).phase, 'OPPONENT_SELECT');
});

test('seçim sonrası sinematik kalkış -> komodin çekmecesi -> masaya geçiş sırasını izler', () => {
  assert.equal(postSelectStateAt(0.5).phase, 'INTRO_STAND_AND_WALK');
  assert.equal(postSelectStateAt(0.5).drawerOpen, 0);

  const grabOpen = postSelectStateAt(4.2);
  assert.equal(grabOpen.phase, 'INTRO_DRAWER_GRAB');
  assert.ok(grabOpen.drawerOpen > 0.8);

  const grabAfter = postSelectStateAt(4.7);
  assert.equal(grabAfter.drawerHasOppRacket, false);
  assert.equal(grabAfter.drawerHasPlayerRacket, false);

  const move = postSelectStateAt(6.5);
  assert.equal(move.phase, 'INTRO_MOVE_TO_TABLE');
  assert.equal(move.drawerOpen, 0);

  assert.equal(postSelectStateAt(POST_SELECT_END).phase, 'PLAYING');
});
