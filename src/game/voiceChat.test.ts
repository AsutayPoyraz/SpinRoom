import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatPttKeyLabel, parseIceServers } from './voiceChat';
import { validateClientMessage } from './networkTypes';
import { sanitizeGameSettings } from './data';

describe('voiceChat & rtc signaling', () => {
  it('parses VITE_ICE_SERVERS from empty, CSV, JSON, and falls back on invalid input', () => {
    const def = parseIceServers('');
    assert.equal(def.length >= 1, true);

    const csv = parseIceServers('stun:stun1.example.com:3478, turn:turn.example.com:3478');
    assert.equal(csv.length, 2);

    const json = parseIceServers('[{"urls":"stun:s.example.com:3478"}]');
    assert.equal(json.length, 1);

    const bad = parseIceServers('not-a-valid-ice-server');
    assert.equal(bad.length >= 1, true);
  });

  it('validates rtc signaling messages strictly and rejects oversized payloads', () => {
    assert.deepEqual(
      validateClientMessage({ type: 'rtc:offer', to: 'peer-1', sdp: 'v=0' }),
      { type: 'rtc:offer', to: 'peer-1', sdp: 'v=0' },
    );
    assert.equal(
      validateClientMessage({ type: 'rtc:offer', to: 'peer-1', sdp: 'x'.repeat(13000) }),
      null,
    );
    assert.deepEqual(
      validateClientMessage({ type: 'rtc:speaking', speaking: true }),
      { type: 'rtc:speaking', speaking: true },
    );
    assert.equal(
      validateClientMessage({ type: 'rtc:ice', to: '', candidate: '{}' }),
      null,
    );
  });

  it('sanitizes ptt_key setting and formats display label', () => {
    const s = sanitizeGameSettings({ ptt_key: 'KeyT' });
    assert.equal(s.ptt_key, 'KeyT');
    assert.equal(formatPttKeyLabel('KeyT'), 'T');

    const bad = sanitizeGameSettings({ ptt_key: 'bad key!' });
    assert.equal(bad.ptt_key, 'KeyV');
  });
});
