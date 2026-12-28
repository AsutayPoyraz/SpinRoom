import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldCancelSpeechSynthesis } from './audio';

test('skips speechSynthesis.cancel() when idle to avoid synchronous OS IPC stalls on serve', () => {
  assert.equal(
    shouldCancelSpeechSynthesis({
      hasActiveUtterance: false,
      speaking: false,
      pending: false,
    }),
    false,
  );
});

test('cancels speechSynthesis when an utterance is active, speaking, or pending', () => {
  assert.equal(
    shouldCancelSpeechSynthesis({
      hasActiveUtterance: true,
      speaking: false,
      pending: false,
    }),
    true,
  );
  assert.equal(
    shouldCancelSpeechSynthesis({
      hasActiveUtterance: false,
      speaking: true,
      pending: false,
    }),
    true,
  );
  assert.equal(
    shouldCancelSpeechSynthesis({
      hasActiveUtterance: false,
      speaking: false,
      pending: true,
    }),
    true,
  );
});
