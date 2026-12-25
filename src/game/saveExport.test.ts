import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyImportedSave,
  buildSaveBundle,
  computeSaveChecksum,
  encodeSaveCode,
  EXPORTABLE_SAVE_KEYS,
  exportSaveJson,
  SAVE_CODE_PREFIX,
  validateAndParseSave,
  type StorageLike,
} from './saveExport';
import { STORAGE_KEY_ECONOMY } from './economy';
import { STORAGE_KEY_TRICKSHOT } from './trickShotState';
import { STORAGE_KEY_ACHIEVEMENTS } from './achievements';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & {
  dump: () => Record<string, string>;
} {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

describe('saveExport', () => {
  it('round-trips JSON and compact save code accurately across all local keys', () => {
    const source = createMemoryStorage({
      [STORAGE_KEY_ECONOMY]: JSON.stringify({ coins: 450, redeemedMatchIds: ['m1', 'm2'] }),
      [STORAGE_KEY_TRICKSHOT]: JSON.stringify({
        starsByLevel: { '1': 3, '2': 2 },
        bestBallsByLevel: { '1': 1, '2': 2 },
        unlockedLevel: 3,
      }),
      [STORAGE_KEY_ACHIEVEMENTS]: JSON.stringify({
        unlocked: { smash_120: 1700000000000 },
        maxSmashKmh: 124,
        maxRally: 16,
      }),
      'spinroom.hasSeenIntro': '1',
    });

    const json = exportSaveJson(source);
    const parsedJson = validateAndParseSave(json);
    assert.equal(parsedJson.ok, true);
    if (!parsedJson.ok) return;
    assert.equal(parsedJson.summary.coins, 450);
    assert.equal(parsedJson.summary.trickShotStars, 5);
    assert.equal(parsedJson.summary.achievementsUnlocked, 1);

    const code = encodeSaveCode(parsedJson.bundle);
    assert.ok(code.startsWith(SAVE_CODE_PREFIX));
    const parsedCode = validateAndParseSave(code);
    assert.equal(parsedCode.ok, true);
    if (!parsedCode.ok) return;

    const target = createMemoryStorage();
    const written = applyImportedSave(parsedCode.bundle, target);
    assert.equal(written.length, 4);
    assert.equal(JSON.parse(target.getItem(STORAGE_KEY_ECONOMY)!).coins, 450);
    assert.equal(target.getItem('spinroom.hasSeenIntro'), '1');
  });

  it('rejects tampered checksums and corrupt JSON safely', () => {
    const source = createMemoryStorage({
      [STORAGE_KEY_ECONOMY]: JSON.stringify({ coins: 100, redeemedMatchIds: [] }),
    });
    const bundle = buildSaveBundle(source, '2026-12-25T10:00:00.000Z');
    const tampered = {
      ...bundle,
      data: {
        ...bundle.data,
        [STORAGE_KEY_ECONOMY]: { coins: 999999, redeemedMatchIds: [] },
      },
    };
    const resTampered = validateAndParseSave(JSON.stringify(tampered));
    assert.equal(resTampered.ok, false);

    const resCorrupt = validateAndParseSave('{bozuk json');
    assert.equal(resCorrupt.ok, false);

    const resEmpty = validateAndParseSave('   ');
    assert.equal(resEmpty.ok, false);
  });

  it('rejects negative or NaN coins even with a recomputed checksum', () => {
    const exportedAt = '2026-12-25T10:00:00.000Z';
    const data = {
      [STORAGE_KEY_ECONOMY]: { coins: -50, redeemedMatchIds: [] },
    };
    const checksum = computeSaveChecksum({
      app: 'SpinRoom',
      schemaVersion: 1,
      exportedAt,
      data,
    });
    const resNeg = validateAndParseSave(
      JSON.stringify({ app: 'SpinRoom', schemaVersion: 1, exportedAt, checksum, data }),
    );
    assert.equal(resNeg.ok, false);

    const nanPayload = `{"app":"SpinRoom","schemaVersion":1,"exportedAt":"${exportedAt}","checksum":"${checksum}","data":{"${STORAGE_KEY_ECONOMY}":{"coins":null,"redeemedMatchIds":[]}}}`;
    const resNull = validateAndParseSave(nanPayload);
    assert.equal(resNull.ok, false);
  });

  it('excludes server-side ELO/leaderboard keys and rejects unknown fields', () => {
    for (const k of EXPORTABLE_SAVE_KEYS) {
      assert.equal(k.toLowerCase().includes('elo'), false);
      assert.equal(k.toLowerCase().includes('leaderboard'), false);
    }

    const exportedAt = '2026-12-25T10:00:00.000Z';
    const data = { 'server.elo': 2500 } as unknown as Parameters<
      typeof computeSaveChecksum
    >[0]['data'];
    const checksum = computeSaveChecksum({
      app: 'SpinRoom',
      schemaVersion: 1,
      exportedAt,
      data,
    });
    const res = validateAndParseSave(
      JSON.stringify({ app: 'SpinRoom', schemaVersion: 1, exportedAt, checksum, data }),
    );
    assert.equal(res.ok, false);
  });
});
