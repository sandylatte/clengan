import {
  DEFAULT_CATEGORIES, DEFAULT_INCOME_CATEGORIES, DEFAULT_SPLIT, DEFAULT_FUNDS,
  TRANSFER_CATEGORY,
} from './budget.js';

// Deliberately still 'moneytrack' after the app was renamed to Clengan. This
// string is the key to every transaction already on the device: change it and
// a user's ledger is not migrated, it is simply no longer found. The name is
// internal and nobody sees it, so there is nothing to gain by touching it.
const DB_NAME = 'moneytrack';
const DB_VERSION = 9;

// The stores that sync, and the field each one is keyed by. A record's sync
// identity is `store:key`, which is what the server addresses it as and what
// is authenticated into its ciphertext.
//
// `sync` is deliberately absent. It holds this device's session token and pull
// cursor, which are local facts about one device and must never be uploaded.
export const SYNCABLE = {
  transactions: 'id',
  accounts: 'id',
  categories: 'name',
  funds: 'name',
  settings: 'key',
  recurring: 'id',
};

// On disk a transaction references its account by `account_id`, a UUID that
// never changes. In memory every row above this module carries `account`, the
// account's current NAME, because that is what the List shows, what the search
// box matches, what the Excel column holds and what the editor's select is
// populated with.
//
// The translation happens here and only here. That is the whole point of v8:
// renaming an account used to rewrite every transaction row, because the name
// WAS the reference. Now it rewrites one row and every reader sees the new
// name on its next read, for free.
//
// On a write the NAME wins. A row handed back from the editor carries a stale
// `account_id` alongside the account the user just picked, so the id is
// re-derived from the name rather than trusted.

let dbPromise = null;
// Pinned by the first call. A reconnect must reopen THIS database: test.html
// points the module at a throwaway one and then clears its stores, so falling
// back to DB_NAME would clear the user's real ledger.
let dbName = null;

// name is only honoured on the very first call in the module's lifetime —
// dbPromise is memoised at module scope, so a later call with a different
// name silently returns the already-open database, or reopens the first one.
export function openDb(name = DB_NAME) {
  if (dbPromise) return dbPromise;
  dbName ??= name;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, DB_VERSION);
    // Each version's block falls through to the next, so a v1 database and a
    // fresh one both arrive at the same schema by the same path. Seeding
    // happens here because a versionchange transaction is the only point
    // where "the store is new" is knowable without a separate read.
    request.onupgradeneeded = (event) => {
      const database = request.result;
      if (event.oldVersion < 1) {
        const txns = database.createObjectStore('transactions', { keyPath: 'id' });
        txns.createIndex('date', 'date');
        txns.createIndex('account', 'account');
        txns.createIndex('transfer_id', 'transfer_id');
        database.createObjectStore('accounts', { keyPath: 'name' });
      }
      if (event.oldVersion < 2) {
        const categories = database.createObjectStore('categories', { keyPath: 'name' });
        // Seeded WITH a position, because the authored order of
        // DEFAULT_CATEGORIES is meaningful and the store keys on name, so
        // getAll would otherwise hand them back alphabetically and lose it.
        DEFAULT_CATEGORIES.forEach((category, index) => categories.add({ ...category, position: index }));
        const settings = database.createObjectStore('settings', { keyPath: 'key' });
        settings.add({ key: 'split', value: DEFAULT_SPLIT });
      }
      if (event.oldVersion < 3) {
        // keyPath is the name, so getAll returns funds alphabetically and the
        // seed order below is not preserved. That is fine for a list of six,
        // and cheaper than an order field that has to stay in sync. A rename
        // is a delete plus an add, same as categories.
        const funds = database.createObjectStore('funds', { keyPath: 'name' });
        for (const fund of DEFAULT_FUNDS) funds.add(fund);
      }
      if (event.oldVersion < 4) {
        // Income categories were free text until the Add form became a
        // select, at which point an unlisted category is unenterable. `put`
        // rather than `add` so a name the user already created by typing it
        // is adopted into the income bucket instead of colliding.
        const categories = request.transaction.objectStore('categories');
        for (const category of DEFAULT_INCOME_CATEGORIES) categories.put(category);
      }
      if (event.oldVersion >= 1 && event.oldVersion < 5) {
        migrateBucketsOntoRows(request.transaction);
      }
      if (event.oldVersion < 6) {
        stampPositions(request.transaction);
      }
      if (event.oldVersion < 7) {
        // Seeded empty. A recurring rule describes a commitment only the user
        // knows about, so guessing one — even a plausible "Rent" — would put a
        // payment they never agreed to in front of them to approve.
        database.createObjectStore('recurring', { keyPath: 'id' });
      }
      // No `oldVersion >= 1` guard, unlike the v5 data migration above. This
      // one changes the SHAPE of the store, so a fresh database needs it as
      // much as an upgraded one — and running it on an empty store costs
      // nothing while keeping every database on one path to the same schema.
      if (event.oldVersion < 8) {
        giveAccountsIds(database, request.transaction);
      }
      if (event.oldVersion < 9) {
        // Local sync bookkeeping: this device's pull cursor, the hash snapshot
        // the outbox is derived from, the stored identity and its session
        // token. None of it syncs — see SYNCABLE.
        database.createObjectStore('sync', { keyPath: 'key' });
      }
    };
    request.onsuccess = () => {
      const database = request.result;
      // iOS Safari closes a backgrounded web app's connection on its own, and
      // another tab opening a newer version asks this one to step aside. Either
      // way the memoised connection is dead, so forget it and let the next
      // call open a fresh one instead of failing every save until a restart.
      database.onclose = () => forget(database);
      database.onversionchange = () => { database.close(); forget(database); };
      current = database;
      resolve(database);
    };
    request.onerror = () => {
      dbPromise = null;
      // Another tab upgraded the database past this page's code. Nothing was
      // written; only a reload brings the code that can read the new shape.
      if (request.error?.name !== 'VersionError') { reject(request.error); return; }
      const error = new Error('A newer version of the app updated your data. Close and reopen the app, then try again.');
      error.name = 'VersionError';
      reject(error);
    };
  });
  return dbPromise;
}

// The live connection, so a late close event from an old one cannot throw
// away a newer one.
let current = null;

function forget(database) {
  if (current === database) { current = null; dbPromise = null; }
}

// Every transaction starts here. `body` runs synchronously with the new
// transaction, the same as the inline Promise executors it replaced.
//
// iPhone Safari can drop the page's storage connection at any moment
// ("Connection to Indexed Database server lost"). It shows up three ways: the
// open fails, transaction() throws, or a running transaction aborts. Retrying
// is only data-safe where nothing could have been written: the open, a
// transaction() that threw (no transaction exists, none of `body` ran), and a
// readonly transaction. A failed readwrite transaction is never replayed here,
// because a dropped connection can lose the acknowledgement of a commit that
// did land — replaying it is how a ledger doubles. addRows handles the one
// write that can be replayed safely.
function begin(stores, mode, body, retried = false) {
  return openDb().catch((error) => {
    if (retried || error.name === 'VersionError') throw friendly(error);
    retried = true;
    return openDb().catch((again) => { throw friendly(again); });
  }).then((database) => {
    let transaction;
    try {
      transaction = database.transaction(stores, mode);
    } catch (error) {
      if (retried || error.name !== 'InvalidStateError') throw friendly(error);
      forget(database);
      return begin(stores, mode, body, true);
    }
    if (mode === 'readwrite') {
      transaction.addEventListener('complete', () => writeListeners.forEach((listener) => listener(stores)));
    }
    return new Promise((resolve, reject) => {
      // onerror and onabort both fire for one failure; act once.
      let failed = false;
      body(transaction, resolve, (error) => {
        // A request's AbortError only says its transaction is aborting; the
        // abort event that always follows carries the reason.
        if (failed || error?.name === 'AbortError') return;
        failed = true;
        // The connection may be the thing that broke, so the next call opens
        // a fresh one. close() waits for anything still running on it.
        forget(database);
        database.close();
        if (mode === 'readonly' && !retried) resolve(begin(stores, mode, body, true));
        else reject(friendly(error));
      });
    });
  });
}

const LOST = 'Lost touch with the phone\'s storage. Refresh the page, then check List before entering this again — it may already be saved.';

// Safari's own wording for a lost connection says only "Refresh the page",
// which invites re-entering a save that may have landed.
function friendly(error) {
  return error?.name === 'UnknownError' ? Object.assign(new Error(LOST), { name: 'ConnectionLost', cause: error }) : error;
}

// Adds brand-new rows, retrying once if the write fails. Safe only because
// the ids are made once, outside the retry, and written with add(): if the
// first attempt landed and just lost its acknowledgement, the replay hits a
// ConstraintError on the existing id and writes nothing, which means saved.
function addRows(rows, value) {
  const write = () => run('transactions', 'readwrite', (store) => {
    for (const row of rows) store.add(row);
    return { value };
  });
  return write().catch((error) => {
    if (error?.name === 'ConstraintError') throw error;
    return write().then(() => value, (again) => {
      if (again?.name === 'ConstraintError') return value;
      throw again;
    });
  });
}

// Told after every committed write, with the stores it touched. Every write
// goes through begin(), so a listener cannot miss one. Sync uses it to stamp
// when an edit was made (watchEdits in sync.js).
const writeListeners = new Set();
export function onWrite(listener) {
  writeListeners.add(listener);
  return () => writeListeners.delete(listener);
}

// v5. Fixed and flexible stopped being a property of the category and became
// a property of the spend. Every existing row was bucketed THROUGH its
// category, so removing that link without doing anything else would blank the
// budget history: months already reconciled would report their whole spend as
// unbucketed.
//
// So the old category bucket is stamped onto the rows first, then the
// categories are rewritten to carry only expense-or-income. Every past row
// therefore lands exactly where it landed before, and no figure on any
// closed month moves.
//
// Both cursors run inside the versionchange transaction the caller passes in.
// If either fails the whole upgrade aborts and the database stays on v4 —
// there is no state where the rows are half-stamped and the categories have
// already forgotten what the buckets were.
// v6. Categories and accounts became orderable, so every record needs a
// position. Only records missing one are touched: a fresh database seeds its
// own positions from the authored order, and re-stamping those would replace
// a deliberate arrangement with an alphabetical one.
//
// The starting order is the one the lists were already displayed in, so
// turning ordering on changes nothing visible until the user moves something.
function stampPositions(transaction) {
  const assign = (storeName, compare) => {
    const store = transaction.objectStore(storeName);
    const request = store.getAll();
    request.onsuccess = () => {
      const rows = request.result;
      if (rows.every((row) => Number.isFinite(row.position))) return;
      [...rows].sort(compare).forEach((row, index) => {
        if (!Number.isFinite(row.position)) store.put({ ...row, position: index });
      });
    };
  };

  // Expenses before income, alphabetical inside each — exactly what
  // renderCategories was already sorting by.
  const kindRank = (row) => (row.kind === 'income' ? 1 : 0);
  assign('categories', (a, b) => kindRank(a) - kindRank(b) || a.name.localeCompare(b.name));
  assign('accounts', (a, b) => a.name.localeCompare(b.name));
}

// v8. Accounts were keyed by name and every transaction referenced that name
// as a string, so there was no identity underneath a rename — `renameAccount`
// had to rewrite every row across three stores to keep the ledger consistent.
//
// A keyPath cannot be altered in place, so the store is read, dropped and
// rebuilt on `id` inside the same versionchange transaction. If any step
// throws, the whole upgrade aborts and the database stays on v7: there is no
// state where the accounts have ids and the rows still point at names.
//
// A row naming an account that has no record gets one minted for it rather
// than a null id. Orphans should not exist — the Add form picks from a select
// and both importers go through ensureAccount — but a hand-edited Excel file
// can produce one, and nulling it would drop real money out of every
// per-account total with nothing on screen to say so.
function giveAccountsIds(database, transaction) {
  const request = transaction.objectStore('accounts').getAll();
  request.onsuccess = () => {
    const rows = request.result;

    database.deleteObjectStore('accounts');
    const accounts = database.createObjectStore('accounts', { keyPath: 'id' });
    // Names stay unique, now as an index rather than as the key. The
    // case-insensitive rule in matchAccountName still sits above this; the
    // index only catches an exact duplicate.
    accounts.createIndex('name', 'name', { unique: true });

    const idByName = new Map();
    for (const row of rows) {
      const id = crypto.randomUUID();
      idByName.set(row.name, id);
      accounts.put({ ...row, id });
    }

    const txns = transaction.objectStore('transactions');
    txns.deleteIndex('account');
    txns.createIndex('account_id', 'account_id');

    const cursor = txns.openCursor();
    cursor.onsuccess = () => {
      const at = cursor.result;
      if (!at) return;
      const { account, ...rest } = at.value;
      let id = idByName.get(account);
      if (id === undefined) {
        id = crypto.randomUUID();
        idByName.set(account, id);
        accounts.put({ name: account, opening_balance: 0, position: idByName.size - 1, id });
      }
      at.update({ ...rest, account_id: id });
      at.continue();
    };
  };
}

function migrateBucketsOntoRows(transaction) {
  const categories = transaction.objectStore('categories');
  const oldBuckets = new Map();

  const walk = categories.openCursor();
  walk.onsuccess = () => {
    const cursor = walk.result;
    if (cursor) {
      const category = cursor.value;
      oldBuckets.set(category.name, category.bucket);
      // 'income' is the only bucket that was ever a kind. Everything else was
      // a spending bucket, which makes it an expense.
      cursor.update({ name: category.name, kind: category.bucket === 'income' ? 'income' : 'expense' });
      cursor.continue();
      return;
    }
    // The map is only complete once the cursor is exhausted, so the rows are
    // not touched until here.
    const rows = transaction.objectStore('transactions').openCursor();
    rows.onsuccess = () => {
      const rowCursor = rows.result;
      if (!rowCursor) return;
      const txn = rowCursor.value;
      const inherited = oldBuckets.get(txn.category);
      const needsBucket = txn.bucket !== 'fixed' && txn.bucket !== 'flexible';
      // Transfer halves and income rows are not charged to a bucket and must
      // not acquire one here.
      const chargeable = !txn.transfer_id && txn.amount < 0;
      if (needsBucket && chargeable && (inherited === 'fixed' || inherited === 'flexible')) {
        rowCursor.update({ ...txn, bucket: inherited });
      } else if (txn.bucket === undefined) {
        rowCursor.update({ ...txn, bucket: null });
      }
      rowCursor.continue();
    };
  };
}

function run(store, mode, work) {
  return begin(store, mode, (transaction, resolve, reject) => {
    const result = work(transaction.objectStore(store));
    transaction.oncomplete = () => resolve(result.value);
    transaction.onerror = (event) => reject(event.target.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

function readAll(store) {
  return run(store, 'readonly', (objectStore) => {
    const result = { value: [] };
    const request = objectStore.getAll();
    request.onsuccess = () => { result.value = request.result; };
    return result;
  });
}

// Hydrated: every row comes back carrying `account`, the account's current
// name, alongside the `account_id` it is actually stored under. See the note
// at the top of the file — the rest of the app works in names.
export async function allTransactions() {
  const [rows, accounts] = await Promise.all([readAll('transactions'), readAll('accounts')]);
  const nameById = new Map(accounts.map((account) => [account.id, account.name]));
  return rows.map((row) => ({ ...row, account: nameById.get(row.account_id) ?? '' }));
}

export const allAccounts = () => readAll('accounts');
export const allCategories = () => readAll('categories');
export const allFunds = () => readAll('funds');
export const allRecurring = () => readAll('recurring');

export function putRecurring(rule) {
  return run('recurring', 'readwrite', (store) => {
    store.put(rule);
    return { value: undefined };
  });
}

export function deleteRecurring(id) {
  return run('recurring', 'readwrite', (store) => {
    store.delete(id);
    return { value: undefined };
  });
}

export function putFund(name, percent) {
  return run('funds', 'readwrite', (store) => {
    store.put({ name, percent });
    return { value: undefined };
  });
}

export function deleteFund(name) {
  return run('funds', 'readwrite', (store) => {
    store.delete(name);
    return { value: undefined };
  });
}

// Merges rather than replaces. A plain put here would silently wipe a
// category's colour every time its kind changed, and its position every time
// it was recoloured — the fields are edited from three different controls
// and each one only knows about its own.
//
// A category that does not exist yet is appended, so a new one lands at the
// end of the list rather than jumping to wherever its name sorts.
// ONE getAll, and the existing record is found in its result.
//
// This previously issued store.get(name) AND store.getAll(), then read the
// getAll result inside the get callback. IndexedDB runs requests in the order
// they are made, so at that moment the getAll had not finished and reading
// .result threw InvalidStateError — which broke saving a category, saving an
// account, and loading the sample data.
export function putCategory(name, changes) {
  return run('categories', 'readwrite', (store) => {
    const all = store.getAll();
    all.onsuccess = () => {
      const rows = all.result;
      const current = rows.find((row) => row.name === name);
      if (current) {
        store.put({ ...current, ...changes, name });
        return;
      }
      store.put({ kind: 'expense', colour: null, ...changes, name, position: nextPosition(rows) });
    };
    return { value: undefined };
  });
}

// A new record goes to the end of the list rather than sorting itself into
// the middle by name.
function nextPosition(rows) {
  return rows.reduce(
    (max, row) => (Number.isFinite(row.position) ? Math.max(max, row.position) : max),
    -1,
  ) + 1;
}

// Writes the given order onto the named records. Names not present are
// skipped rather than created, so a list that raced with a delete cannot
// resurrect the deleted row.
function reorder(storeName, names) {
  return run(storeName, 'readwrite', (store) => {
    names.forEach((name, index) => {
      const request = store.get(name);
      request.onsuccess = () => {
        if (request.result) store.put({ ...request.result, position: index });
      };
    });
    return { value: undefined };
  });
}

export const reorderCategories = (names) => reorder('categories', names);

// Accounts cannot use `reorder` any more: it does store.get(name), and since
// v8 the key is the id. The list the UI hands back is still names, because
// that is what it displays.
export function reorderAccounts(names) {
  return run('accounts', 'readwrite', (store) => {
    const all = store.getAll();
    all.onsuccess = () => {
      const rows = all.result;
      names.forEach((name, index) => {
        const current = rows.find((row) => row.name === name);
        if (current) store.put({ ...current, position: index });
      });
    };
    return { value: undefined };
  });
}

// Deleting a category leaves its past rows alone. They keep the name they
// were filed under and surface as `unbucketed` in the budget, which is the
// honest reading: the money was spent, we just no longer classify it.
export function deleteCategory(name) {
  return run('categories', 'readwrite', (store) => {
    store.delete(name);
    return { value: undefined };
  });
}

export function getSetting(key, fallback) {
  return run('settings', 'readonly', (store) => {
    const result = { value: fallback };
    const request = store.get(key);
    request.onsuccess = () => { if (request.result) result.value = request.result.value; };
    return result;
  });
}

export function putSetting(key, value) {
  return run('settings', 'readwrite', (store) => {
    store.put({ key, value });
    return { value: undefined };
  });
}

// "bank" and "Bank" are distinct keys to IndexedDB and the same account to a
// reader, and one real account split across two of them is unrecoverable
// without editing rows by hand. The check lives here rather than on the form
// because accounts are also created by the Excel import and the planner
// import, and guarding only the form left both of those able to mint a
// casing variant.
// Pure, and exported so it can be tested. Everything else in this module
// needs a live IndexedDB, which node has none of; keeping the rule itself
// separate from the read means the rule is the part under test.
export function matchAccountName(accounts, name) {
  const wanted = String(name ?? '').trim().toLowerCase();
  if (wanted === '') return null;
  return accounts.find((a) => String(a.name).trim().toLowerCase() === wanted) ?? null;
}

export async function findAccount(name) {
  return matchAccountName(await allAccounts(), name);
}

// Every write path resolves the name the caller gave into the id the row is
// stored under. Refusing an unknown name rather than writing a null id is
// deliberate: a row filed under no account is money that disappears from every
// per-account total. Both importers call ensureAccount first, so the name is
// already real by the time it reaches here.
async function idForAccount(name) {
  const account = await findAccount(name);
  if (!account) throw new Error(`there is no account named "${name}"`);
  return account.id;
}

// Refuses to create a second casing of an account that already exists.
// Returns the name actually written, which is the existing spelling when one
// was found, so callers file rows against a single account.
export async function ensureAccount(name, openingBalance = 0) {
  const existing = await findAccount(name);
  if (existing) return existing.name;
  await putAccount(name, openingBalance);
  return name;
}

// One row, since v8. The account's id is the reference and it does not change,
// so no transaction is touched and nothing has to be kept consistent across
// stores — which is what the whole v8 migration bought.
//
// The default-account setting still stores a name, because it is written into
// the Excel settings sheet where a UUID would mean nothing to a reader and it
// is compared against the values of a select built from names. That is one
// more row in the same transaction, not a walk over the ledger.
export function renameAccount(from, to) {
  const wanted = String(to ?? '').trim();
  if (!wanted) return Promise.reject(new RangeError('an account needs a name'));

  return begin(['accounts', 'settings'], 'readwrite', (transaction, resolve, reject) => {
    const accounts = transaction.objectStore('accounts');
    let failure = null;
    const fail = (message) => { failure = new Error(message); transaction.abort(); };

    const all = accounts.getAll();
    all.onsuccess = () => {
      const rows = all.result;
      const current = rows.find((row) => row.name === from);
      if (!current) { fail(`there is no account named "${from}"`); return; }

      // Same rule as creating one: two accounts differing only in casing are
      // one account to a reader and unrecoverable once rows are split.
      const clash = matchAccountName(rows.filter((row) => row.id !== current.id), wanted);
      if (clash) { fail(`"${clash.name}" already exists`); return; }
      if (wanted === from) { resolve(); return; }

      // Keyed by id now, so this is a put over the same record rather than a
      // delete plus an add. Position and opening balance ride along untouched.
      accounts.put({ ...current, name: wanted });

      const settings = transaction.objectStore('settings');
      const preference = settings.get('default-account');
      preference.onsuccess = () => {
        if (preference.result && preference.result.value === from) {
          settings.put({ key: 'default-account', value: wanted });
        }
      };
    };

    transaction.oncomplete = () => resolve();
    transaction.onerror = (event) => reject(failure || event.target.error);
    transaction.onabort = () => reject(failure || transaction.error);
  });
}

// The unguarded write. Replacing an account's opening balance is a real
// operation, but it is destructive and silent, so every caller reaching for
// it has to have decided that on purpose — the Settings form confirms with
// the user first.
export function putAccount(name, openingBalance) {
  return run('accounts', 'readwrite', (store) => {
    const all = store.getAll();
    all.onsuccess = () => {
      const rows = all.result;
      const current = rows.find((row) => row.name === name);
      // Keep the position an existing account already has. Replacing its
      // opening balance is a deliberate act; sending it to the bottom of the
      // list at the same time is not.
      if (current) {
        store.put({ ...current, name, opening_balance: openingBalance });
        return;
      }
      store.put({ id: crypto.randomUUID(), name, opening_balance: openingBalance, position: nextPosition(rows) });
    };
    return { value: undefined };
  });
}

// A chat draft brings its own `id`, so one saved twice (a crash between the
// save and clearing the draft) fails with a ConstraintError instead of doubling.
//
// `bucket` is the row's own answer to fixed-or-flexible and overrides its
// category's. Null means "no answer here", which sends the row back to the
// category — the behaviour every row written before this field had.
export async function addFlow({ id = crypto.randomUUID(), date, account, amount, name = '', category = '', bucket = null, note }) {
  if (!Number.isInteger(amount)) throw new TypeError('amount must be integer cents');
  if (amount === 0) throw new RangeError('amount must not be zero');
  if (bucket !== null && bucket !== 'fixed' && bucket !== 'flexible') {
    throw new RangeError('bucket must be fixed, flexible, or null');
  }
  const accountId = await idForAccount(account);
  return addRows([{ id, date, account_id: accountId, amount, name, category, bucket, transfer_id: null, note }], id);
}

// Both rows are written inside one IndexedDB transaction. If either put
// fails the transaction aborts and neither row lands, so a transfer can
// never exist as a single orphaned half.
export async function addTransfer({ id: fromId = crypto.randomUUID(), toId = crypto.randomUUID(), date, from, to, amount, name = '', note }) {
  if (!Number.isInteger(amount)) throw new TypeError('amount must be integer cents');
  if (amount <= 0) throw new RangeError('transfer amount must be positive');
  if (from === to) throw new RangeError('cannot transfer to the same account');
  const [fromAccount, toAccount] = await Promise.all([idForAccount(from), idForAccount(to)]);
  // Resolved names can collide where the raw strings did not: "bank" and
  // "Bank" are one account, and a transfer from an account to itself is not a
  // transfer, it is two rows that unbalance nothing and mean nothing.
  if (fromAccount === toAccount) throw new RangeError('cannot transfer to the same account');
  return addRows([
    { id: fromId, date, account_id: fromAccount, amount: -amount, name, category: TRANSFER_CATEGORY, bucket: null, transfer_id: toId, note },
    { id: toId, date, account_id: toAccount, amount, name, category: TRANSFER_CATEGORY, bucket: null, transfer_id: fromId, note },
  ], [fromId, toId]);
}

// Enforces the transfer-pair invariant on edits: a transfer half cannot be
// detached from its partner (transfer_id changed/cleared), a plain flow
// cannot be promoted into a transfer half, and an amount edit on one half
// cascades to the partner so the pair keeps summing to zero.
export async function updateTransaction(row) {
  if (!Number.isInteger(row.amount)) throw new TypeError('amount must be integer cents');
  // The row came from allTransactions and then through the editor, so its
  // `account` is whatever the user just picked and its `account_id` is what it
  // was before. The name is the one the user chose, so the name wins.
  const { account, ...rest } = row;
  const txn = account === undefined
    ? rest
    : { ...rest, account_id: await idForAccount(account) };
  return begin('transactions', 'readwrite', (transaction, resolve, reject) => {
    const store = transaction.objectStore('transactions');
    let failure = null;
    const fail = (message) => { failure = new Error(message); transaction.abort(); };

    const request = store.get(txn.id);
    request.onsuccess = () => {
      const existing = request.result;
      if (!existing) { store.put(txn); return; }

      if (existing.transfer_id) {
        if (txn.transfer_id !== existing.transfer_id) {
          fail('cannot change or clear transfer_id on a transfer half');
          return;
        }
        // Amount AND date cascade. Amount was always cascaded, because a pair
        // that stops netting to zero unbalances two accounts permanently.
        // Date was not, and editing became possible today — leaving one half
        // on the 10th and the other on the 12th, which shows the money
        // leaving one account a day before it arrives in the other.
        const sameAmount = txn.amount === existing.amount;
        const sameDate = txn.date === existing.date;
        if (sameAmount && sameDate) { store.put(txn); return; }
        const partnerRequest = store.get(existing.transfer_id);
        partnerRequest.onsuccess = () => {
          const partner = partnerRequest.result;
          if (!partner) { fail('transfer partner is missing'); return; }
          store.put(txn);
          store.put({ ...partner, amount: -txn.amount, date: txn.date });
        };
      } else {
        if (txn.transfer_id) {
          fail('cannot promote a flow into a transfer half via update');
          return;
        }
        store.put(txn);
      }
    };

    transaction.oncomplete = () => resolve();
    transaction.onerror = (event) => reject(failure || event.target.error);
    transaction.onabort = () => reject(failure || transaction.error);
  });
}

// Deleting either side of a transfer deletes both. Leaving one half behind
// would unbalance the two accounts against each other permanently.
// Resolves to the rows exactly as stored, both halves of a transfer, so
// restoreTransactions can put them back unchanged if the user taps Undo.
export function deleteTransaction(id) {
  return run('transactions', 'readwrite', (store) => {
    const result = { value: [] };
    const request = store.get(id);
    request.onsuccess = () => {
      const txn = request.result;
      if (!txn) return;
      result.value.push(txn);
      store.delete(id);
      if (!txn.transfer_id) return;
      const partner = store.get(txn.transfer_id);
      partner.onsuccess = () => {
        if (partner.result) result.value.push(partner.result);
        store.delete(txn.transfer_id);
      };
    };
    return result;
  });
}

// Undo for deleteTransaction: raw rows, ids and account_ids as they were.
export function restoreTransactions(rows) {
  return run('transactions', 'readwrite', (store) => {
    for (const row of rows) store.put(row);
    return { value: undefined };
  });
}

// Bulk and in one transaction, so a removal either happens whole or not at
// all. Callers pass both halves of a transfer; nothing here follows the link.
export function deleteTransactions(ids) {
  return run('transactions', 'readwrite', (store) => {
    for (const id of ids) store.delete(id);
    return { value: undefined };
  });
}

// Accounts are stored under their id since v8, so a delete has to go through
// the name to find it. Deleting by name directly matched nothing and failed
// silently.
//
// Refuses while any row is still filed under the account: a row whose account
// is gone is money that drops out of every per-account total. The count and
// the delete share one transaction, so no row can slip in between them.
// The error carries `count` so the Settings screen can say how many.
export function deleteAccount(name) {
  return begin(['accounts', 'transactions'], 'readwrite', (transaction, resolve, reject) => {
    let failure = null;
    const all = transaction.objectStore('accounts').getAll();
    all.onsuccess = () => {
      const account = matchAccountName(all.result, name);
      if (!account) return;
      const count = transaction.objectStore('transactions').index('account_id').count(account.id);
      count.onsuccess = () => {
        if (count.result > 0) {
          failure = Object.assign(
            new Error(`${account.name} still has ${count.result} transaction${count.result === 1 ? '' : 's'} filed under it`),
            { count: count.result },
          );
          transaction.abort();
          return;
        }
        transaction.objectStore('accounts').delete(account.id);
      };
    };
    transaction.oncomplete = () => resolve();
    transaction.onerror = (event) => reject(failure || event.target.error);
    transaction.onabort = () => reject(failure || transaction.error);
  });
}

const BATCH_STORES = ['accounts', 'categories', 'funds', 'settings', 'recurring', 'transactions'];

// Files a whole import (backup, planner or sample) in ONE transaction: every
// account, category, fund, setting, rule and row lands, or none of it does.
//
// accounts:   [{ name, opening_balance, replaceBalance }]. Matched in any
//             casing; an existing one keeps its own spelling and balance
//             unless replaceBalance, which a backup restore sets.
// categories: [{ name, ...changes }], merged like putCategory.
// rows:       each row's `account` is resolved the same way; one not named
//             anywhere is created with a zero balance. A blank name aborts.
export function fileBatch({ accounts = [], categories = [], funds = [], settings = [], recurring = [], rows = [] }) {
  return begin(BATCH_STORES, 'readwrite', (transaction, resolve, reject) => {
    let failure = null;
    const fail = (error) => { failure = error; transaction.abort(); };
    const accountStore = transaction.objectStore('accounts');
    const categoryStore = transaction.objectStore('categories');

    const accountReq = accountStore.getAll();
    accountReq.onsuccess = () => {
      const categoryReq = categoryStore.getAll();
      categoryReq.onsuccess = () => {
        try {
          const known = accountReq.result;
          const ensure = (name, openingBalance, replaceBalance) => {
            if (String(name ?? '').trim() === '') throw new Error('a row has no account name');
            const found = matchAccountName(known, name);
            if (found) {
              if (replaceBalance && found.opening_balance !== openingBalance) {
                found.opening_balance = openingBalance;
                accountStore.put(found);
              }
              return found;
            }
            const created = { id: crypto.randomUUID(), name, opening_balance: openingBalance, position: nextPosition(known) };
            known.push(created);
            accountStore.put(created);
            return created;
          };
          for (const a of accounts) ensure(a.name, a.opening_balance ?? 0, a.replaceBalance);

          const cats = categoryReq.result;
          for (const { name, ...changes } of categories) {
            const current = cats.find((c) => c.name === name);
            if (current) {
              Object.assign(current, changes, { name });
              categoryStore.put(current);
            } else {
              const created = { kind: 'expense', colour: null, ...changes, name, position: nextPosition(cats) };
              cats.push(created);
              categoryStore.put(created);
            }
          }

          const fundStore = transaction.objectStore('funds');
          for (const f of funds) fundStore.put({ name: f.name, percent: f.percent });
          const settingStore = transaction.objectStore('settings');
          for (const s of settings) settingStore.put({ key: s.key, value: s.value });
          const ruleStore = transaction.objectStore('recurring');
          for (const rule of recurring) ruleStore.put(rule);

          const txnStore = transaction.objectStore('transactions');
          for (const row of rows) {
            if (row.account === undefined) { txnStore.put(row); continue; }
            const { account, ...rest } = row;
            txnStore.put({ ...rest, account_id: ensure(account, 0, false).id });
          }
        } catch (error) {
          // A put that throws (a bad key, a blank account) would otherwise let
          // the earlier puts commit.
          fail(error);
        }
      };
    };
    transaction.oncomplete = () => resolve();
    transaction.onerror = (event) => reject(failure || event.target.error);
    transaction.onabort = () => reject(failure || transaction.error);
  });
}

// Bulk, so the account list is read once rather than once per row — an import
// is thousands of rows and findAccount reads every account each time.
async function withAccountIds(txns) {
  const accounts = await allAccounts();
  return txns.map((txn) => {
    if (txn.account === undefined) return txn;
    const { account, ...rest } = txn;
    const found = matchAccountName(accounts, account);
    if (!found) throw new Error(`there is no account named "${account}"`);
    return { ...rest, account_id: found.id };
  });
}

// Files due recurring rows and stamps their rules' last_run in ONE transaction:
// both land or neither does, so a crash can neither duplicate a month nor
// swallow one.
export async function fileRecurring(txns, stamps) {
  const rows = await withAccountIds(txns);
  return begin(['transactions', 'recurring'], 'readwrite', (transaction, resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = (event) => reject(event.target.error);
    transaction.onabort = () => reject(transaction.error);
    try {
      const txnStore = transaction.objectStore('transactions');
      for (const row of rows) txnStore.put(row);
      const ruleStore = transaction.objectStore('recurring');
      for (const [id, month] of stamps) {
        const request = ruleStore.get(id);
        request.onsuccess = () => {
          if (request.result) ruleStore.put({ ...request.result, last_run: month });
        };
      }
    } catch (error) {
      // A put that throws (a bad key) would otherwise let the earlier puts commit.
      transaction.abort();
      reject(error);
    }
  });
}

export async function putTransactions(txns) {
  const rows = await withAccountIds(txns);
  return run('transactions', 'readwrite', (store) => {
    for (const row of rows) store.put(row);
    return { value: undefined };
  });
}

// -- what sync needs ---------------------------------------------------------
//
// Raw records, exactly as stored. Not allTransactions(), which hydrates a row
// with its account's current NAME for the UI — syncing that would put a
// derived field on the wire and make a rename look like every row changed.

export const readStoreRaw = (store) => readAll(store);

// Both act only if `isCurrent` accepts the stored record (undefined when there
// is none), and resolve to whether they did. The check shares the write's
// transaction so no save can land between the two; it must be synchronous,
// because a transaction closes itself across an await.
export function putRaw(store, value, isCurrent) {
  return run(store, 'readwrite', (objectStore) => {
    const result = { value: false };
    const request = objectStore.get(value[objectStore.keyPath]);
    request.onsuccess = () => {
      if (!isCurrent(request.result)) return;
      objectStore.put(value);
      result.value = true;
    };
    return result;
  });
}

export function deleteRaw(store, key, isCurrent) {
  return run(store, 'readwrite', (objectStore) => {
    const result = { value: false };
    const request = objectStore.get(key);
    request.onsuccess = () => {
      if (!isCurrent(request.result)) return;
      objectStore.delete(key);
      result.value = true;
    };
    return result;
  });
}

export function getSyncMeta(key, fallback = null) {
  return run('sync', 'readonly', (store) => {
    const result = { value: fallback };
    const request = store.get(key);
    request.onsuccess = () => { if (request.result) result.value = request.result.value; };
    return result;
  });
}

export function putSyncMeta(key, value) {
  return run('sync', 'readwrite', (store) => {
    store.put({ key, value });
    return { value: undefined };
  });
}

// Everything but `edits`: those times describe this device's own records, and
// without them signing back in would send every old row as if just edited.
export function clearSyncMeta() {
  return run('sync', 'readwrite', (store) => {
    const request = store.getAllKeys();
    request.onsuccess = () => {
      for (const key of request.result) if (key !== 'edits') store.delete(key);
    };
    return { value: undefined };
  });
}

export function clearAll() {
  return begin(['transactions', 'accounts'], 'readwrite', (transaction, resolve, reject) => {
    transaction.objectStore('transactions').clear();
    transaction.objectStore('accounts').clear();
    transaction.oncomplete = () => resolve();
    transaction.onerror = (event) => reject(event.target.error);
    transaction.onabort = () => reject(transaction.error);
  });
}
