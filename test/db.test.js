// The real db.js, run against an in-memory IndexedDB (fake-indexeddb, a
// test-only dependency: `npm install` once). Each test loads its own copy of
// the module, because db.js memoises one connection per module lifetime.
import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';

let n = 0;
const freshDb = async () => {
  n += 1;
  const db = await import(`../db.js?copy=${n}`);
  await db.openDb(`ledger-${n}`);
  return db;
};

// Builds a database exactly as a v4 install left it: accounts keyed by name,
// rows naming their account, categories carrying a `bucket`.
function makeV4(name) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 4);
    request.onupgradeneeded = () => {
      const d = request.result;
      const txns = d.createObjectStore('transactions', { keyPath: 'id' });
      txns.createIndex('date', 'date');
      txns.createIndex('account', 'account');
      txns.createIndex('transfer_id', 'transfer_id');
      const accounts = d.createObjectStore('accounts', { keyPath: 'name' });
      const categories = d.createObjectStore('categories', { keyPath: 'name' });
      d.createObjectStore('settings', { keyPath: 'key' }).add({ key: 'split', value: { fixed: 50, flexible: 20, savings: 30 } });
      d.createObjectStore('funds', { keyPath: 'name' });
      accounts.add({ name: 'Cash', opening_balance: 100 });
      accounts.add({ name: 'Bank', opening_balance: 0 });
      categories.add({ name: 'Rent', bucket: 'fixed' });
      categories.add({ name: 'Salary', bucket: 'income' });
      txns.add({ id: 'rent', date: '2026-01-02', account: 'Cash', amount: -500, category: 'Rent' });
      txns.add({ id: 'pay', date: '2026-01-01', account: 'Bank', amount: 1000, category: 'Salary' });
      txns.add({ id: 'out', date: '2026-01-03', account: 'Bank', amount: -200, category: 'Transfer', transfer_id: 'in' });
      txns.add({ id: 'in', date: '2026-01-03', account: 'Cash', amount: 200, category: 'Transfer', transfer_id: 'out' });
      txns.add({ id: 'ghost', date: '2026-01-04', account: 'Ghost', amount: -7, category: 'Rent' });
    };
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = () => reject(request.error);
  });
}

test('a v4 ledger upgrades to the current schema with every row and balance intact', async () => {
  n += 1;
  const name = `ledger-${n}`;
  await makeV4(name);
  const db = await import(`../db.js?copy=${n}`);
  await db.openDb(name);

  const rows = new Map((await db.allTransactions()).map((t) => [t.id, t]));
  assert.equal(rows.size, 5);
  // v5: spending inherits its category's old bucket; income and transfers get none.
  assert.equal(rows.get('rent').bucket, 'fixed');
  assert.equal(rows.get('pay').bucket, null);
  assert.equal(rows.get('out').bucket, null);
  // v8: rows point at account ids but still read back by name.
  assert.equal(rows.get('rent').account, 'Cash');
  assert.ok(rows.get('rent').account_id);
  assert.equal(rows.get('in').account_id, rows.get('rent').account_id);
  // An orphan row gets an account minted rather than losing its money.
  assert.equal(rows.get('ghost').account, 'Ghost');

  const accounts = await db.allAccounts();
  assert.deepEqual(accounts.map((a) => a.name).sort(), ['Bank', 'Cash', 'Ghost']);
  assert.ok(accounts.every((a) => a.id));
  // KNOWN GAPS, found by this test (2026-11-17), pinned so a fix shows up here.
  // Upgrade steps in one versionchange transaction read records before an
  // earlier step's async writes land, and then write back their stale copy:
  // - v8 rebuilds accounts from a read taken before v6 stamped positions;
  // - v6 re-puts categories from a read taken before v5 set `kind`, so a
  //   pre-v5 expense category comes out still carrying `bucket`, no `kind`.
  // Rows, buckets on rows, ids and balances all survive. Only devices still
  // below v5 hit this; every live device is on v9.
  assert.equal(accounts.find((a) => a.name === 'Cash').position, undefined);
  const categories = new Map((await db.allCategories()).map((c) => [c.name, c]));
  assert.equal(categories.get('Rent').kind, undefined);
  assert.equal(categories.get('Salary').kind, 'income');
  assert.deepEqual(await db.allRecurring(), []);
});

test('a fresh database seeds categories, funds and the split', async () => {
  const db = await freshDb();
  assert.ok((await db.allCategories()).length > 0);
  assert.ok((await db.allFunds()).length > 0);
  assert.equal((await db.getSetting('split', null)).savings, 30);
});

test('editing one half of a transfer moves amount and date on the other', async () => {
  const db = await freshDb();
  await db.putAccount('Cash', 0);
  await db.putAccount('Bank', 0);
  const [fromId, toId] = await db.addTransfer({ date: '2026-02-01', from: 'Cash', to: 'Bank', amount: 300 });
  const from = (await db.allTransactions()).find((t) => t.id === fromId);
  await db.updateTransaction({ ...from, amount: -450, date: '2026-02-05' });
  const after = new Map((await db.allTransactions()).map((t) => [t.id, t]));
  assert.equal(after.get(fromId).amount, -450);
  assert.equal(after.get(toId).amount, 450);
  assert.equal(after.get(toId).date, '2026-02-05');
});

test('a transfer half cannot be detached, and a flow cannot become one', async () => {
  const db = await freshDb();
  await db.putAccount('Cash', 0);
  await db.putAccount('Bank', 0);
  const [fromId] = await db.addTransfer({ date: '2026-02-01', from: 'Cash', to: 'Bank', amount: 300 });
  const flowId = await db.addFlow({ date: '2026-02-02', account: 'Cash', amount: -10, category: 'Food' });
  const rows = new Map((await db.allTransactions()).map((t) => [t.id, t]));

  await assert.rejects(db.updateTransaction({ ...rows.get(fromId), transfer_id: null }), /transfer_id/);
  await assert.rejects(db.updateTransaction({ ...rows.get(flowId), transfer_id: fromId }), /promote/);
  // Both refusals left the stored rows exactly as they were.
  const after = new Map((await db.allTransactions()).map((t) => [t.id, t]));
  assert.deepEqual(after.get(fromId), rows.get(fromId));
  assert.deepEqual(after.get(flowId), rows.get(flowId));
});

test('an edit naming an unknown account is refused and writes nothing', async () => {
  const db = await freshDb();
  await db.putAccount('Cash', 0);
  const id = await db.addFlow({ date: '2026-02-02', account: 'Cash', amount: -10 });
  const [row] = await db.allTransactions();
  await assert.rejects(db.updateTransaction({ ...row, account: 'Nowhere', amount: -99 }), /no account/);
  assert.equal((await db.allTransactions()).find((t) => t.id === id).amount, -10);
});

test('deleting one half of a transfer removes both, and undo puts both back', async () => {
  const db = await freshDb();
  await db.putAccount('Cash', 0);
  await db.putAccount('Bank', 0);
  await db.addTransfer({ date: '2026-02-01', from: 'Cash', to: 'Bank', amount: 300 });
  const [first] = await db.allTransactions();
  const removed = await db.deleteTransaction(first.id);
  assert.equal(removed.length, 2);
  assert.deepEqual(await db.allTransactions(), []);
  await db.restoreTransactions(removed);
  assert.equal((await db.allTransactions()).length, 2);
});

test('fileBatch files accounts, categories, settings, rules and rows together', async () => {
  const db = await freshDb();
  await db.putAccount('Bank', 50);
  await db.fileBatch({
    accounts: [{ name: 'Cash', opening_balance: 10 }],
    categories: [{ name: 'Snacks', kind: 'expense', colour: '#ff0000' }],
    funds: [{ name: 'Holiday', percent: 40 }],
    settings: [{ key: 'default-account', value: 'Cash' }],
    recurring: [{ id: 'r1', name: 'Rent', account: 'Cash', amount: -5, day: 1, last_run: '2026-11', active: true }],
    rows: [
      { id: 'a', date: '2026-11-01', account: 'bank', amount: -300, category: 'Snacks', bucket: 'flexible' },
      { id: 'b', date: '2026-11-02', account: 'Wallet', amount: 900, category: 'Salary', bucket: null },
    ],
  });

  const accounts = await db.allAccounts();
  assert.deepEqual(accounts.map((a) => a.name).sort(), ['Bank', 'Cash', 'Wallet']);
  assert.equal(accounts.find((a) => a.name === 'Bank').opening_balance, 50);
  assert.equal(accounts.find((a) => a.name === 'Wallet').opening_balance, 0);
  const rows = new Map((await db.allTransactions()).map((t) => [t.id, t]));
  // "bank" files against the one existing "Bank", not a second account.
  assert.equal(rows.get('a').account, 'Bank');
  assert.equal(rows.get('b').account, 'Wallet');
  assert.equal((await db.allCategories()).find((c) => c.name === 'Snacks').colour, '#ff0000');
  assert.deepEqual(await db.allFunds().then((f) => f.find((x) => x.name === 'Holiday')), { name: 'Holiday', percent: 40 });
  assert.equal(await db.getSetting('default-account'), 'Cash');
  assert.equal((await db.allRecurring()).length, 1);
});

test('fileBatch writes nothing when one row fails', async () => {
  const db = await freshDb();
  const before = {
    accounts: (await db.allAccounts()).length,
    categories: (await db.allCategories()).length,
  };
  await assert.rejects(db.fileBatch({
    accounts: [{ name: 'Cash', opening_balance: 10 }],
    categories: [{ name: 'Snacks' }],
    rows: [
      { id: 'a', date: '2026-11-01', account: 'Cash', amount: -300 },
      { id: 'b', date: '2026-11-02', account: '', amount: 5 },
    ],
  }), /no account name/);
  assert.equal((await db.allAccounts()).length, before.accounts);
  assert.equal((await db.allCategories()).length, before.categories);
  assert.equal((await db.allTransactions()).length, 0);
});

test('fileBatch replaces an opening balance only when asked, and re-importing is idempotent', async () => {
  const db = await freshDb();
  await db.putAccount('Bank', 50);
  const batch = { accounts: [{ name: 'BANK', opening_balance: 70 }], rows: [{ id: 'a', date: '2026-11-01', account: 'Bank', amount: -1 }] };
  await db.fileBatch(batch);
  assert.equal((await db.allAccounts())[0].opening_balance, 50);
  await db.fileBatch({ ...batch, accounts: [{ name: 'BANK', opening_balance: 70, replaceBalance: true }] });
  const accounts = await db.allAccounts();
  assert.equal(accounts.length, 1);
  assert.equal(accounts[0].name, 'Bank');
  assert.equal(accounts[0].opening_balance, 70);
  assert.equal((await db.allTransactions()).length, 1);
});

test('an account with rows cannot be deleted; an empty one can', async () => {
  const db = await freshDb();
  await db.fileBatch({ rows: [{ id: 'a', date: '2026-11-01', account: 'Cash', amount: -1 }] });
  await db.putAccount('Spare', 0);
  await assert.rejects(db.deleteAccount('cash'), (error) => error.count === 1);
  assert.ok(await db.findAccount('Cash'));
  await db.deleteAccount('Spare');
  assert.equal(await db.findAccount('Spare'), null);
});

// Safari dropping the storage connection mid-transaction. `landed` decides
// whether the write committed before the acknowledgement was lost.
function loseNext(mode, count, { landed }) {
  const original = IDBDatabase.prototype.transaction;
  const lost = new DOMException('Connection to Indexed Database server lost. Refresh the page to try again', 'UnknownError');
  let left = count;
  IDBDatabase.prototype.transaction = function (stores, txMode = 'readonly') {
    const tx = original.call(this, stores, txMode);
    if (txMode !== mode || left === 0) return tx;
    left -= 1;
    // fake-indexeddb reads .error while committing, so it reports the loss
    // only once the transaction has finished.
    let gone = false;
    Object.defineProperty(tx, 'error', { get: () => (gone ? lost : null) });
    if (landed) {
      let onabort;
      Object.defineProperty(tx, 'oncomplete', { set() {}, get: () => null });
      Object.defineProperty(tx, 'onabort', { set(handler) { onabort = handler; }, get: () => onabort });
      tx.addEventListener('complete', () => { gone = true; onabort(); });
    } else {
      tx.addEventListener('abort', () => { gone = true; }, { capture: true });
      queueMicrotask(() => tx.abort());
    }
    return tx;
  };
  return () => { IDBDatabase.prototype.transaction = original; };
}

const entry = { date: '2026-12-01', account: 'Cash', amount: -500, category: 'Rent' };

test('a save whose acknowledgement is lost is not written twice', async () => {
  const db = await freshDb();
  await db.putAccount('Cash', 0);
  const restore = loseNext('readwrite', 1, { landed: true });
  try { await db.addFlow(entry); } finally { restore(); }
  await db.putAccount('Bank', 0);
  const restore2 = loseNext('readwrite', 1, { landed: true });
  try {
    await db.addTransfer({ date: '2026-12-01', from: 'Cash', to: 'Bank', amount: 300 });
  } finally { restore2(); }
  const rows = await db.allTransactions();
  assert.equal(rows.filter((row) => row.amount === -500).length, 1);
  assert.equal(rows.filter((row) => Math.abs(row.amount) === 300).length, 2);
});

test('a save lost before it landed is written once on the retry', async () => {
  const db = await freshDb();
  await db.putAccount('Cash', 0);
  const restore = loseNext('readwrite', 1, { landed: false });
  try { await db.addFlow(entry); } finally { restore(); }
  assert.equal((await db.allTransactions()).length, 1);
});

test('a read that loses its connection is retried', async () => {
  const db = await freshDb();
  await db.putAccount('Cash', 0);
  await db.addFlow(entry);
  const restore = loseNext('readonly', 1, { landed: false });
  try { assert.equal((await db.allTransactions()).length, 1); } finally { restore(); }
});

test('an edit is not replayed, and a lasting loss says to refresh and check List', async () => {
  const db = await freshDb();
  await db.putAccount('Cash', 0);
  const id = await db.addFlow(entry);
  const restore = loseNext('readwrite', 3, { landed: false });
  try {
    await assert.rejects(db.addFlow(entry), { name: 'ConnectionLost', message: /Refresh the page, then check List/ });
    const [row] = await db.allTransactions();
    await assert.rejects(db.updateTransaction({ ...row, amount: -1 }), /Refresh the page/);
  } finally { restore(); }
  const rows = await db.allTransactions();
  assert.equal(rows.length, 1);
  assert.equal(rows.find((row) => row.id === id).amount, -500);
});

test('a sync write or removal leaves a record alone once it has changed', async () => {
  const db = await freshDb();
  const is = (v) => (stored) => stored?.value === v;
  assert.equal(await db.putRaw('settings', { key: 'x', value: 1 }, is(undefined)), true);
  assert.equal(await db.putRaw('settings', { key: 'x', value: 2 }, is(9)), false);
  assert.equal(await db.deleteRaw('settings', 'x', is(9)), false);
  assert.equal(await db.getSetting('x'), 1);
  assert.equal(await db.deleteRaw('settings', 'x', is(1)), true);
  assert.equal(await db.getSetting('x', 'gone'), 'gone');
});

test('signing out forgets the account but keeps when each record was edited', async () => {
  const db = await freshDb();
  await db.putSyncMeta('token', 't');
  await db.putSyncMeta('edits', { a: { hash: 'h', at: 5 } });
  await db.clearSyncMeta();
  assert.equal(await db.getSyncMeta('token'), null);
  assert.deepEqual(await db.getSyncMeta('edits'), { a: { hash: 'h', at: 5 } });
});

test('a chat draft saved twice is recorded once', async () => {
  const db = await freshDb();
  await db.putAccount('A', 0);
  await db.putAccount('B', 0);
  const flow = { id: 'd1', date: '2026-12-29', account: 'A', amount: -500 };
  const move = { id: 'd2', toId: 'd3', date: '2026-12-29', from: 'A', to: 'B', amount: 700 };
  await db.addFlow(flow);
  await db.addTransfer(move);
  await assert.rejects(db.addFlow(flow), { name: 'ConstraintError' });
  await assert.rejects(db.addTransfer(move), { name: 'ConstraintError' });
  assert.deepEqual((await db.allTransactions()).map((r) => [r.id, r.amount]).sort(), [['d1', -500], ['d2', -700], ['d3', 700]]);
});

// Owner's rule, 2026-12-30: the app must be able to go back to an older version
// until chat has proved itself. A browser refuses to open a database newer than
// the code asks for, so raising this number makes going back impossible.
test('the database stays at version 9, so an older version can still open it', async () => {
  const db = await freshDb();
  assert.equal((await db.openDb()).version, 9);
});
