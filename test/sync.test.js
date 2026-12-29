import test from 'node:test';
import assert from 'node:assert/strict';
import {
  syncId, storeOf, deriveIdKey, canonical, hashRecord, snapshot, outbox, plan, runSync,
  stampEdits, PUSH_BATCH,
} from '../sync.js';
import { KDFS, createIdentity, unlock, decryptRecord } from '../vault.js';

KDFS['test-cheap'] = { name: 'PBKDF2', hash: 'SHA-256', iterations: 1 };

const KEY_PATHS = { transactions: 'id', accounts: 'id', settings: 'key' };

async function dekFor(password = 'pw') {
  const { identity } = await createIdentity(password, 'test-cheap');
  return unlock(password, identity);
}

/** An in-memory stand-in for db.js, so the engine is tested without IndexedDB. */
function fakeIo(initial = {}) {
  const stores = { transactions: [], accounts: [], settings: [], ...initial };
  const meta = {};
  const holds = (store, key, before) => canonical(
    stores[store].find((r) => String(r[KEY_PATHS[store]]) === String(key)),
  ) === canonical(before);
  return {
    stores,
    meta,
    readAll: async () => JSON.parse(JSON.stringify(stores)),
    write: async (store, record, before) => {
      const keyPath = KEY_PATHS[store];
      if (!holds(store, record[keyPath], before)) return false;
      const at = stores[store].findIndex((r) => r[keyPath] === record[keyPath]);
      if (at >= 0) stores[store][at] = record;
      else stores[store].push(record);
      return true;
    },
    remove: async (store, key, before) => {
      const keyPath = KEY_PATHS[store];
      if (!holds(store, key, before)) return false;
      stores[store] = stores[store].filter((r) => String(r[keyPath]) !== String(key));
      return true;
    },
    getMeta: async (key, fallback) => (key in meta ? meta[key] : fallback),
    setMeta: async (key, value) => { meta[key] = value; },
  };
}

/** A server that records what it was given. */
function fakeTransport() {
  const held = new Map();
  let seq = 0;
  return {
    pushes: [],
    async push(records) {
      // The server's cap (MAX_RECORDS_PER_PUSH in server/store.py).
      if (records.length > 2000) throw Object.assign(new Error('at most 2000 records per push'), { status: 400 });
      this.pushes.push(records);
      for (const record of records) {
        // The server's rule (server/store.py push): an older updatedAt than
        // the one held is skipped, not stored.
        if ((held.get(record.id)?.updatedAt ?? -Infinity) > record.updatedAt) continue;
        seq += 1;
        held.set(record.id, { ...record, seq });
      }
      return { seq };
    },
    async pull(since) {
      const records = [...held.values()].filter((r) => r.seq > Number(since))
        .sort((a, b) => a.seq - b.seq);
      return { records, seq: records.length ? records[records.length - 1].seq : Number(since) };
    },
    held,
    inject(record) { seq += 1; held.set(record.id, { ...record, seq }); },
  };
}

test('a sync id names its store and hides its key', async () => {
  const idKey = await deriveIdKey(await dekFor());
  const id = await syncId(idKey, 'categories', 'Groceries');
  assert.equal(storeOf(id), 'categories');
  assert.ok(!id.includes('Groceries'), 'the key must not be readable in the address');
  assert.match(id, /^categories:[0-9a-f]{32}$/);
  assert.equal(storeOf('nocolon'), null);
});

test('a sync id is stable for one account and different across accounts', async () => {
  const mine = await deriveIdKey(await dekFor('one'));
  const theirs = await deriveIdKey(await dekFor('two'));
  const a = await syncId(mine, 'categories', 'Groceries');
  const b = await syncId(mine, 'categories', 'Groceries');
  const other = await syncId(theirs, 'categories', 'Groceries');
  assert.equal(a, b, 'the same record must address the same way every sync');
  assert.notEqual(a, other, 'two users must not share an address for the same name');
});

// The leak this replaced: category, fund and setting keys ARE their names, and
// a plain `store:key` address put them on the wire in clear text.
test('a name-keyed record does not leak its name to the transport', async () => {
  const io = fakeIo({ settings: [{ key: 'default-account', value: 'Bank BCA' }] });
  const transport = fakeTransport();
  await runSync({ io, transport, dek: await dekFor(), keyPaths: KEY_PATHS });
  const wire = JSON.stringify(transport.pushes);
  assert.ok(!wire.includes('default-account'), 'the key travelled in the clear');
  assert.ok(!wire.includes('Bank BCA'));
});

test('canonical form ignores key order but not values', () => {
  assert.equal(canonical({ a: 1, b: 2 }), canonical({ b: 2, a: 1 }));
  assert.notEqual(canonical({ a: 1 }), canonical({ a: 2 }));
  assert.notEqual(canonical({ a: 1 }), canonical({ a: '1' }), 'a number is not its string');
  assert.notEqual(canonical([1, 2]), canonical([2, 1]), 'array order is meaningful');
});

test('a reordered record hashes the same, an edited one does not', async () => {
  const a = await hashRecord({ id: 'x', amount: -100, note: 'kopi' });
  const b = await hashRecord({ note: 'kopi', id: 'x', amount: -100 });
  const c = await hashRecord({ id: 'x', amount: -101, note: 'kopi' });
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test('the outbox is everything new or changed', async () => {
  const k = await deriveIdKey(await dekFor());
  const current = await snapshot({ transactions: [{ id: 'a', v: 1 }, { id: 'b', v: 1 }] }, KEY_PATHS, k);
  const baseline = await snapshot({ transactions: [{ id: 'a', v: 1 }] }, KEY_PATHS, k);
  const { changed, deleted } = outbox(current, baseline);
  assert.deepEqual(changed, [await syncId(k, 'transactions', 'b')]);
  assert.deepEqual(deleted, []);
});

test('an edit is detected, an untouched record is not re-pushed', async () => {
  const k = await deriveIdKey(await dekFor());
  const baseline = await snapshot({ transactions: [{ id: 'a', v: 1 }, { id: 'b', v: 1 }] }, KEY_PATHS, k);
  const current = await snapshot({ transactions: [{ id: 'a', v: 2 }, { id: 'b', v: 1 }] }, KEY_PATHS, k);
  assert.deepEqual(outbox(current, baseline).changed, [await syncId(k, 'transactions', 'a')]);
});

test('a record that disappeared locally becomes a tombstone', async () => {
  const k = await deriveIdKey(await dekFor());
  const baseline = await snapshot({ transactions: [{ id: 'a', v: 1 }, { id: 'b', v: 1 }] }, KEY_PATHS, k);
  const current = await snapshot({ transactions: [{ id: 'a', v: 1 }] }, KEY_PATHS, k);
  assert.deepEqual(outbox(current, baseline).deleted, [await syncId(k, 'transactions', 'b')]);
});

test('a tombstone for something we never had is ignored, not stored', () => {
  const { writes, tombstones } = plan(
    [{ id: 'transactions:ghost', deleted: true }],
    new Set(['transactions:aaaa']),
  );
  assert.deepEqual(writes, []);
  assert.deepEqual(tombstones, [], 'a grave must not be dug on a device that never had the row');
});

test('a tombstone for something we do have is kept for decryption', () => {
  const { tombstones } = plan(
    [{ id: 'transactions:aaaa', deleted: true }], new Set(['transactions:aaaa']),
  );
  assert.deepEqual(tombstones.map((t) => t.store), ['transactions']);
});

// -- the whole run -----------------------------------------------------------

test('a first sync pushes everything and pulls it back without duplicating', async () => {
  const io = fakeIo({ transactions: [{ id: 'a', amount: -100 }, { id: 'b', amount: 200 }] });
  const transport = fakeTransport();
  const result = await runSync({ io, transport, dek: await dekFor(), keyPaths: KEY_PATHS });

  assert.equal(result.pushed, 2);
  assert.equal(io.stores.transactions.length, 2, 'a pull of our own push must not duplicate rows');
  assert.deepEqual(io.stores.transactions.map((r) => r.id).sort(), ['a', 'b']);
});

test('a second sync with no changes pushes nothing', async () => {
  const io = fakeIo({ transactions: [{ id: 'a', amount: -100 }] });
  const transport = fakeTransport();
  const dek = await dekFor();
  await runSync({ io, transport, dek, keyPaths: KEY_PATHS });
  const second = await runSync({ io, transport, dek, keyPaths: KEY_PATHS });
  assert.equal(second.pushed, 0, 'the baseline must absorb what the pull just wrote');
  assert.equal(second.tombstoned, 0);
});

test('what reaches the transport is ciphertext, not the row', async () => {
  const io = fakeIo({ transactions: [{ id: 'a', amount: -125000, note: 'kopi' }] });
  const transport = fakeTransport();
  await runSync({ io, transport, dek: await dekFor(), keyPaths: KEY_PATHS });
  const wire = JSON.stringify(transport.pushes);
  assert.ok(!wire.includes('kopi'));
  assert.ok(!wire.includes('125000'));
  assert.ok(/transactions:[0-9a-f]{32}/.test(wire), 'the store is addressable, the key is not');
});

test('an edit made after a sync is the only thing the next one sends', async () => {
  const io = fakeIo({ transactions: [{ id: 'a', v: 1 }, { id: 'b', v: 1 }] });
  const transport = fakeTransport();
  const dek = await dekFor();
  await runSync({ io, transport, dek, keyPaths: KEY_PATHS });

  io.stores.transactions[0].v = 2;
  const second = await runSync({ io, transport, dek, keyPaths: KEY_PATHS });
  assert.equal(second.pushed, 1);
  assert.equal(transport.pushes[1].length, 1);
  assert.equal(storeOf(transport.pushes[1][0].id), 'transactions');
});

test('deleting locally sends a tombstone and does not resurrect on the pull', async () => {
  const io = fakeIo({ transactions: [{ id: 'a', v: 1 }, { id: 'b', v: 1 }] });
  const transport = fakeTransport();
  const dek = await dekFor();
  await runSync({ io, transport, dek, keyPaths: KEY_PATHS });

  io.stores.transactions = io.stores.transactions.filter((r) => r.id !== 'b');
  const second = await runSync({ io, transport, dek, keyPaths: KEY_PATHS });

  assert.equal(second.tombstoned, 1);
  assert.deepEqual(io.stores.transactions.map((r) => r.id), ['a'],
    'the pull must not bring the deleted row back');
});

test('a second device receives what the first one pushed', async () => {
  const transport = fakeTransport();
  const dek = await dekFor();

  const first = fakeIo({ transactions: [{ id: 'a', amount: -100, note: 'kopi' }] });
  await runSync({ io: first, transport, dek, keyPaths: KEY_PATHS });

  const second = fakeIo();
  const result = await runSync({ io: second, transport, dek, keyPaths: KEY_PATHS });

  assert.equal(result.applied, 1);
  assert.deepEqual(second.stores.transactions, [{ id: 'a', amount: -100, note: 'kopi' }]);
});

test('a delete on one device removes the row on the other', async () => {
  const transport = fakeTransport();
  const dek = await dekFor();
  const first = fakeIo({ transactions: [{ id: 'a', v: 1 }, { id: 'b', v: 1 }] });
  const second = fakeIo();

  await runSync({ io: first, transport, dek, keyPaths: KEY_PATHS });
  await runSync({ io: second, transport, dek, keyPaths: KEY_PATHS });
  assert.equal(second.stores.transactions.length, 2);

  first.stores.transactions = first.stores.transactions.filter((r) => r.id !== 'b');
  await runSync({ io: first, transport, dek, keyPaths: KEY_PATHS });
  await runSync({ io: second, transport, dek, keyPaths: KEY_PATHS });

  assert.deepEqual(second.stores.transactions.map((r) => r.id), ['a']);
});

test('every syncable store round-trips, not just transactions', async () => {
  const transport = fakeTransport();
  const dek = await dekFor();
  const first = fakeIo({
    transactions: [{ id: 't1', amount: -1 }],
    accounts: [{ id: 'acc-1', name: 'Bank BCA', opening_balance: 500 }],
    settings: [{ key: 'default-account', value: 'Bank BCA' }],
  });
  await runSync({ io: first, transport, dek, keyPaths: KEY_PATHS });

  const second = fakeIo();
  await runSync({ io: second, transport, dek, keyPaths: KEY_PATHS });

  assert.deepEqual(second.stores.accounts, [{ id: 'acc-1', name: 'Bank BCA', opening_balance: 500 }]);
  assert.deepEqual(second.stores.settings, [{ key: 'default-account', value: 'Bank BCA' }]);
});

// An export on one phone must not silence the backup reminder on the other.
test('the backup reminder settings stay on the device that wrote them', async () => {
  const transport = fakeTransport();
  const dek = await dekFor();
  const first = fakeIo({
    settings: [
      { key: 'split', value: { fixed: 50, flexible: 20, savings: 30 } },
      { key: 'last-backup', value: 1 },
      { key: 'backup-snooze', value: 2 },
    ],
  });
  const result = await runSync({ io: first, transport, dek, keyPaths: KEY_PATHS });
  assert.equal(result.pushed, 1, 'only the split leaves the device');

  const second = fakeIo({ settings: [{ key: 'last-backup', value: 99 }] });
  await runSync({ io: second, transport, dek, keyPaths: KEY_PATHS });
  assert.deepEqual(second.stores.settings.map((s) => [s.key, s.value]).sort(),
    [['last-backup', 99], ['split', { fixed: 50, flexible: 20, savings: 30 }]]);

  // From a client that predates the rule: arrives, and is not applied.
  const id = await syncId(await deriveIdKey(dek), 'settings', 'last-backup');
  const blob = await (await import('../vault.js')).encryptRecord(dek, id, { key: 'last-backup', value: 5 });
  transport.inject({ ...blob, updatedAt: Date.now() });
  await runSync({ io: second, transport, dek, keyPaths: KEY_PATHS });
  assert.equal(second.stores.settings.find((s) => s.key === 'last-backup').value, 99);
});

test('a record from a store this version does not know is skipped, not crashed on', async () => {
  const transport = fakeTransport();
  const dek = await dekFor();
  const io = fakeIo();
  const blob = await (await import('../vault.js')).encryptRecord(dek, 'fromthefuture:abcd', { x: 1 });
  transport.inject({ ...blob, updatedAt: Date.now() });

  const result = await runSync({ io, transport, dek, keyPaths: KEY_PATHS });
  assert.equal(result.applied, 0);
});

test('the cursor advances so the next pull is not the whole history again', async () => {
  const io = fakeIo({ transactions: [{ id: 'a', v: 1 }] });
  const transport = fakeTransport();
  const dek = await dekFor();
  const first = await runSync({ io, transport, dek, keyPaths: KEY_PATHS });
  assert.ok(first.cursor > 0);
  const second = await runSync({ io, transport, dek, keyPaths: KEY_PATHS });
  assert.equal(second.applied, 0, 'nothing new should come back');
});

test('the pushed blob decrypts to exactly the record that went in', async () => {
  const row = { id: 'a', date: '2026-09-22', amount: -125000, bucket: 'flexible', note: 'kopi' };
  const io = fakeIo({ transactions: [row] });
  const transport = fakeTransport();
  const dek = await dekFor();
  await runSync({ io, transport, dek, keyPaths: KEY_PATHS });
  const id = await syncId(await deriveIdKey(dek), 'transactions', 'a');
  const blob = transport.held.get(id);
  assert.deepEqual(await decryptRecord(dek, id, blob), row);
});

test('a row saved while a sync is in flight is pushed by the next sync', async () => {
  const transport = fakeTransport();
  const dek = await dekFor();
  const io = fakeIo({ transactions: [{ id: 'a', v: 1 }] });
  // The user saves a row while the push is on the network.
  const push = transport.push.bind(transport);
  transport.push = async (records) => {
    io.stores.transactions.push({ id: 'mid', v: 1 });
    return push(records);
  };
  await runSync({ io, transport, dek, keyPaths: KEY_PATHS });
  transport.push = push;

  const second = await runSync({ io, transport, dek, keyPaths: KEY_PATHS });
  assert.equal(second.pushed, 1, 'the mid-sync row must still count as unsent');

  const other = fakeIo();
  await runSync({ io: other, transport, dek, keyPaths: KEY_PATHS });
  assert.deepEqual(other.stores.transactions.map((r) => r.id).sort(), ['a', 'mid']);
});

test('an edit made during a sync is not overwritten by the echo of our own push', async () => {
  const transport = fakeTransport();
  const dek = await dekFor();
  const io = fakeIo({ transactions: [{ id: 'a', v: 1 }] });
  const push = transport.push.bind(transport);
  transport.push = async (records) => {
    const result = await push(records);
    io.stores.transactions[0] = { id: 'a', v: 2 };
    return result;
  };
  await runSync({ io, transport, dek, keyPaths: KEY_PATHS });
  transport.push = push;
  assert.deepEqual(io.stores.transactions, [{ id: 'a', v: 2 }]);

  await runSync({ io, transport, dek, keyPaths: KEY_PATHS });
  const other = fakeIo();
  await runSync({ io: other, transport, dek, keyPaths: KEY_PATHS });
  assert.deepEqual(other.stores.transactions, [{ id: 'a', v: 2 }]);
});

test('the newer edit wins even when the older one syncs last', async () => {
  const transport = fakeTransport();
  const dek = await dekFor();
  const laptop = fakeIo({ transactions: [{ id: 'a', amount: -100 }] });
  await runSync({ io: laptop, transport, dek, keyPaths: KEY_PATHS, now: 1000 });
  const phone = fakeIo();
  await runSync({ io: phone, transport, dek, keyPaths: KEY_PATHS, now: 1000 });

  // Monday, offline: the laptop's edit is stamped when it is saved.
  laptop.stores.transactions[0] = { id: 'a', amount: -200 };
  await stampEdits({ io: laptop, keyPaths: KEY_PATHS, now: 2000 });
  // Tuesday: the phone edits the same row and syncs.
  phone.stores.transactions[0] = { id: 'a', amount: -300 };
  await stampEdits({ io: phone, keyPaths: KEY_PATHS, now: 3000 });
  await runSync({ io: phone, transport, dek, keyPaths: KEY_PATHS, now: 3000 });
  // Wednesday: the laptop comes back online.
  await runSync({ io: laptop, transport, dek, keyPaths: KEY_PATHS, now: 4000 });

  assert.deepEqual(laptop.stores.transactions, [{ id: 'a', amount: -300 }]);
});

test('a delete is stamped when it happens, not when it syncs', async () => {
  const transport = fakeTransport();
  const dek = await dekFor();
  const laptop = fakeIo({ transactions: [{ id: 'a', v: 1 }] });
  await runSync({ io: laptop, transport, dek, keyPaths: KEY_PATHS, now: 1000 });
  const phone = fakeIo();
  await runSync({ io: phone, transport, dek, keyPaths: KEY_PATHS, now: 1000 });

  laptop.stores.transactions = [];
  await stampEdits({ io: laptop, keyPaths: KEY_PATHS, now: 2000 });
  phone.stores.transactions[0] = { id: 'a', v: 2 };
  await stampEdits({ io: phone, keyPaths: KEY_PATHS, now: 3000 });
  await runSync({ io: phone, transport, dek, keyPaths: KEY_PATHS, now: 3000 });
  await runSync({ io: laptop, transport, dek, keyPaths: KEY_PATHS, now: 4000 });

  // The phone's later edit beats the laptop's earlier delete.
  assert.deepEqual(laptop.stores.transactions, [{ id: 'a', v: 2 }]);
});

test('a ledger bigger than one push goes up in batches', async () => {
  const transport = fakeTransport();
  const dek = await dekFor();
  const rows = Array.from({ length: 2500 }, (_, i) => ({ id: `t${i}`, amount: -i }));
  const io = fakeIo({ transactions: rows });
  const result = await runSync({ io, transport, dek, keyPaths: KEY_PATHS });

  assert.equal(result.pushed, 2500);
  assert.ok(transport.pushes.every((batch) => batch.length <= PUSH_BATCH));
  assert.equal(transport.held.size, 2500);
});

// What signOut leaves behind: the account goes, the edit times stay.
const signOutOf = (io) => {
  for (const key of Object.keys(io.meta)) if (key !== 'edits') delete io.meta[key];
};
const syncAt = (io, transport, dek, now) => runSync({ io, transport, dek, keyPaths: KEY_PATHS, now });

test('signing out and back in does not undo a newer edit from the other device', async () => {
  const transport = fakeTransport();
  const dek = await dekFor();
  const phone = fakeIo({ transactions: [{ id: 'a', v: 1 }] });
  await syncAt(phone, transport, dek, 1000);
  const laptop = fakeIo();
  await syncAt(laptop, transport, dek, 1000);
  laptop.stores.transactions[0] = { id: 'a', v: 9 };
  await syncAt(laptop, transport, dek, 2000);

  signOutOf(phone);
  await syncAt(phone, transport, dek, 3000);
  await syncAt(laptop, transport, dek, 4000);
  assert.deepEqual(phone.stores.transactions, [{ id: 'a', v: 9 }]);
  assert.deepEqual(laptop.stores.transactions, [{ id: 'a', v: 9 }]);
});

test('an edit made while signed out is kept when signing back in', async () => {
  const transport = fakeTransport();
  const dek = await dekFor();
  const phone = fakeIo({ transactions: [{ id: 'a', v: 1 }] });
  await syncAt(phone, transport, dek, 1000);
  signOutOf(phone);
  phone.stores.transactions[0] = { id: 'a', v: 2 };
  await stampEdits({ io: phone, keyPaths: KEY_PATHS, now: 2000 });
  await syncAt(phone, transport, dek, 3000);
  assert.deepEqual(phone.stores.transactions, [{ id: 'a', v: 2 }]);
});

test('a received row keeps the time it was edited, not the time it arrived', async () => {
  const transport = fakeTransport();
  const dek = await dekFor();
  const laptop = fakeIo({ transactions: [{ id: 'a', v: 1 }] });
  await syncAt(laptop, transport, dek, 1000);
  const phone = fakeIo();
  await syncAt(phone, transport, dek, 5000);
  await stampEdits({ io: phone, keyPaths: KEY_PATHS, now: 5001 });

  // Edited on the laptop before the phone received the old one, sent after.
  laptop.stores.transactions[0] = { id: 'a', v: 2 };
  await stampEdits({ io: laptop, keyPaths: KEY_PATHS, now: 4000 });
  await syncAt(laptop, transport, dek, 6000);
  signOutOf(phone);
  await syncAt(phone, transport, dek, 7000);
  assert.deepEqual(phone.stores.transactions, [{ id: 'a', v: 2 }]);
});

test('a device signing in for the first time takes the account\'s version of what both hold', async () => {
  const transport = fakeTransport();
  const dek = await dekFor();
  const phone = fakeIo({ settings: [{ key: 'split', value: 'mine' }] });
  await syncAt(phone, transport, dek, 1000);
  const fresh = fakeIo({
    settings: [{ key: 'split', value: 'default' }], transactions: [{ id: 'only-here', v: 1 }],
  });
  await syncAt(fresh, transport, dek, 2000);
  await syncAt(phone, transport, dek, 3000);
  for (const io of [phone, fresh]) {
    assert.deepEqual(io.stores.settings, [{ key: 'split', value: 'mine' }]);
    assert.deepEqual(io.stores.transactions, [{ id: 'only-here', v: 1 }]);
  }
});

test('an edit beats the version it replaced even when that came from a fast clock', async () => {
  const transport = fakeTransport();
  const dek = await dekFor();
  const fast = fakeIo({ transactions: [{ id: 'a', v: 1 }] });
  await syncAt(fast, transport, dek, 1000);
  fast.stores.transactions[0] = { id: 'a', v: 2 };
  await syncAt(fast, transport, dek, 900000);
  const phone = fakeIo();
  await syncAt(phone, transport, dek, 2000);
  phone.stores.transactions[0] = { id: 'a', v: 3 };
  await syncAt(phone, transport, dek, 3000);
  await syncAt(fast, transport, dek, 900001);
  assert.deepEqual(fast.stores.transactions, [{ id: 'a', v: 3 }]);
});

test('an edit made during a sync survives the other device\'s version arriving', async () => {
  const transport = fakeTransport();
  const dek = await dekFor();
  const laptop = fakeIo({ transactions: [{ id: 'a', v: 1 }, { id: 'b', v: 1 }] });
  await syncAt(laptop, transport, dek, 1000);
  const phone = fakeIo();
  await syncAt(phone, transport, dek, 1000);
  laptop.stores.transactions = [{ id: 'a', v: 9 }];
  await syncAt(laptop, transport, dek, 900000); // its clock runs ahead

  const pull = transport.pull.bind(transport);
  transport.pull = async (since) => {
    const result = await pull(since);
    phone.stores.transactions = [{ id: 'a', v: 2 }, { id: 'b', v: 2 }];
    return result;
  };
  await syncAt(phone, transport, dek, 3000);
  transport.pull = pull;
  assert.deepEqual(phone.stores.transactions, [{ id: 'a', v: 2 }, { id: 'b', v: 2 }]);

  await syncAt(phone, transport, dek, 4000);
  await syncAt(laptop, transport, dek, 5000);
  assert.deepEqual(laptop.stores.transactions, [{ id: 'a', v: 2 }, { id: 'b', v: 2 }]);
});

for (const lost of ['the pull', 'the reply to the push']) {
  test(`a change made after ${lost} fails is not undone by the next sync`, async () => {
    const transport = fakeTransport();
    const dek = await dekFor();
    const io = fakeIo({ transactions: [{ id: 'a', v: 1 }, { id: 'b', v: 1 }] });
    await syncAt(io, transport, dek, 1000);
    io.stores.transactions = [{ id: 'a', v: 1 }, { id: 'b', v: 2 }, { id: 'new', v: 1 }];
    const { push, pull } = transport;
    if (lost === 'the pull') transport.pull = async () => { throw new Error('offline'); };
    else transport.push = async function send(records) { await push.call(this, records); throw new Error('offline'); };
    await assert.rejects(syncAt(io, transport, dek, 2000), /offline/);
    Object.assign(transport, { push, pull });

    // The new row is deleted again and the edit put back.
    io.stores.transactions = [{ id: 'a', v: 1 }, { id: 'b', v: 1 }];
    await syncAt(io, transport, dek, 3000);
    const other = fakeIo();
    await syncAt(other, transport, dek, 4000);
    for (const device of [io, other]) {
      assert.deepEqual(device.stores.transactions, [{ id: 'a', v: 1 }, { id: 'b', v: 1 }]);
    }
  });
}
