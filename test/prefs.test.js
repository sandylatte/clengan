import test from 'node:test';
import assert from 'node:assert/strict';
import { SETTINGS, EXPORT_KEYS, DEVICE_KEYS, CHAT_DRAFTS_KEY, repairSetting, readSetting } from '../prefs.js';
import { DEFAULT_SPLIT, MONTH_PLANS_KEY, CATEGORY_LIMITS_KEY } from '../budget.js';
import { LAST_BACKUP_KEY, BACKUP_SNOOZE_KEY } from '../backup.js';

test('export carries the ledger settings and never a device one', () => {
  assert.deepEqual(EXPORT_KEYS, ['split', 'default-account', MONTH_PLANS_KEY, CATEGORY_LIMITS_KEY]);
  assert.deepEqual([...DEVICE_KEYS], [LAST_BACKUP_KEY, BACKUP_SNOOZE_KEY, CHAT_DRAFTS_KEY]);
});

test('a non-object month plan map reads as empty, wherever it is read', () => {
  for (const bad of ['oops', null, 5, ['x']]) assert.deepEqual(repairSetting(MONTH_PLANS_KEY, bad), {});
  const good = { '2026-11': { mode: 'percent', fixed: 50, flexible: 20, savings: 30 } };
  assert.equal(repairSetting(MONTH_PLANS_KEY, good), good);
});

test('split and default account fall back on a wrong shape', () => {
  assert.equal(repairSetting('split', 'x'), DEFAULT_SPLIT);
  assert.equal(repairSetting('default-account', 7), '');
  assert.equal(repairSetting(LAST_BACKUP_KEY, 123), 123);
});

test('readSetting asks the store with the fallback and repairs the answer', async () => {
  const asked = [];
  const get = async (key, fallback) => { asked.push([key, fallback]); return 'garbage'; };
  assert.deepEqual(await readSetting(get, CATEGORY_LIMITS_KEY), {});
  assert.deepEqual(asked, [[CATEGORY_LIMITS_KEY, SETTINGS[CATEGORY_LIMITS_KEY].fallback]]);
});

test('an unknown key is a programming error, not a silent undefined', () => {
  assert.throws(() => repairSetting('nope', 1), /unknown setting/);
});

test('unreadable chat drafts are dropped without losing the readable ones', () => {
  const good = { id: 'a', guess: [] };
  assert.deepEqual(repairSetting(CHAT_DRAFTS_KEY, [good, null, 'x', { id: 'b' }]), [good]);
  assert.deepEqual(repairSetting(CHAT_DRAFTS_KEY, 'oops'), []);
});
