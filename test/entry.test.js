import test from 'node:test';
import assert from 'node:assert/strict';
import { draftAmount } from '../entry.js';

test('the sign comes from the kind', () => {
  assert.deepEqual(draftAmount('expense', '25.000', 'fixed'), { amount: -2500000, bucket: 'fixed' });
  assert.deepEqual(draftAmount('income', '25.000', 'fixed'), { amount: 2500000, bucket: null });
  assert.deepEqual(draftAmount('transfer', '25.000', 'fixed'), { amount: 2500000, bucket: null });
});

test('an expense with no or an unknown bucket falls back to its category', () => {
  assert.equal(draftAmount('expense', '1.000').bucket, null);
  assert.equal(draftAmount('expense', '1.000', 'savings').bucket, null);
});

test('an empty or zero amount gets the same message on every form', () => {
  assert.deepEqual(draftAmount('expense', ''), { error: 'Enter an amount.' });
  assert.deepEqual(draftAmount('income', '0'), { error: 'The amount must be more than zero.' });
});

// A new recurring rule is stamped with this month. At 06:00 on 1 December in
// Jakarta the UTC month is still November, which made the rule due at once.
test('the month is local: 6am on the 1st in Jakarta is already the new month', async () => {
  const { spawnSync } = await import('node:child_process');
  const probe = `
    const { localMonth } = await import(${JSON.stringify(new URL('../entry.js', import.meta.url).href)});
    const now = new Date(2026, 11, 1, 6, 0);
    if (now.toISOString().slice(0, 7) !== '2026-11') throw new Error('timezone did not apply');
    if (localMonth(now) !== '2026-12') throw new Error(localMonth(now));
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', probe], {
    env: { ...process.env, TZ: 'Asia/Jakarta' },
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
});
