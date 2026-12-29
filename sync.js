// The sync engine. Step 4 of ARCHITECTURE-SYNC.md.
//
// The outbox is DERIVED, not maintained. Every sync reads the local stores,
// hashes each record, and compares against the hashes from last time: changed
// or new goes up, present-then-missing becomes a tombstone.
//
// The alternative was hooking every write path in db.js to append to a queue.
// There are about fifteen of them and some open their own transaction, so one
// missed hook means a record that lives on one device forever with nothing on
// screen to say so. A derived outbox cannot miss a write path because it does
// not know write paths exist. The cost is reading the ledger on each sync,
// which is what the Summary already does on every repaint.
//
// Push happens before pull, always. The server resolves last-write-wins as it
// accepts a push, so pushing first means the pull that follows brings back the
// merged truth rather than clobbering local edits that never left.

import { encryptRecord, decryptRecord } from './vault.js';
import {
  SYNCABLE, readStoreRaw, putRaw, deleteRaw, getSyncMeta, putSyncMeta, clearSyncMeta, onWrite,
} from './db.js';
import {
  createIdentity, authVerifierFor, unlock, unlockWithRecoveryCode,
} from './vault.js';
import { DEVICE_KEYS } from './prefs.js';

const utf8 = new TextEncoder();

// Settings that describe this device rather than the ledger. When this phone
// last exported a backup says nothing about the other one: synced, an export
// on one phone would silence the reminder on both. They neither leave nor
// arrive. Marked `device: true` in prefs.js.
const deviceOnly = (store, key) => store === 'settings' && DEVICE_KEYS.has(key);

// -- pure core ---------------------------------------------------------------
// Everything below this line to the transport section is deterministic and
// tested under plain node.

/**
 * A record's address on the server: the store name, and the record's key put
 * through an HMAC under a key derived from the DEK.
 *
 * The key cannot travel in the clear. The server needs SOMETHING stable to
 * address a record by, and the first version of this used `store:key`
 * directly — which is fine for transactions and accounts, keyed by UUIDs that
 * mean nothing, and a genuine leak for categories, funds and settings, which
 * are keyed by NAME. A category list is a sketch of someone's private life and
 * it was arriving at the server in plain text.
 *
 * HMAC rather than a plain hash so the mapping is not enumerable: names come
 * from a small, guessable space, and SHA-256("Groceries") is the same value for
 * everyone. Under a per-account key the server sees an opaque token it cannot
 * reverse or compare across users.
 *
 * The store name is still visible, and that is intended — it is structural
 * metadata, not the user's.
 */
export async function deriveIdKey(dek) {
  const raw = await globalThis.crypto.subtle.exportKey('raw', dek);
  const material = await globalThis.crypto.subtle.importKey('raw', raw, 'HKDF', false, ['deriveBits']);
  const bits = await globalThis.crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(16), info: utf8.encode('clengan/syncid/v1') },
    material,
    256,
  );
  return globalThis.crypto.subtle.importKey(
    'raw', bits, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
}

export async function syncId(idKey, store, key) {
  const mac = await globalThis.crypto.subtle.sign('HMAC', idKey, utf8.encode(`${store}:${key}`));
  const hex = [...new Uint8Array(mac)].slice(0, 16)
    .map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${store}:${hex}`;
}

/** Only the store survives the trip. The key is recovered from the ciphertext. */
export function storeOf(id) {
  const at = String(id).indexOf(':');
  return at < 1 ? null : id.slice(0, at);
}

// Stable across key order, because IndexedDB hands records back with whatever
// property order they were written in and a reordered object is not an edit.
// Numbers and strings are distinguished so 1 and "1" do not collide.
export function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
}

export async function hashRecord(value) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', utf8.encode(canonical(value)));
  return [...new Uint8Array(digest)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Hash every local record. `stores` is {name: [records]}, `keyPaths` is {name: field}. */
/**
 * {syncId: {hash, store, key}} for every local record.
 *
 * The store and key are kept beside the hash, not for comparison but for
 * deletion: a record that has been deleted locally is by definition no longer
 * in the database to look up, and the sync id is an HMAC that cannot be
 * reversed. The snapshot is the only remaining record of what the grave is for.
 */
export async function snapshot(stores, keyPaths, idKey) {
  const out = {};
  for (const [store, records] of Object.entries(stores)) {
    const keyPath = keyPaths[store];
    for (const record of records) {
      const key = record[keyPath];
      // Left out of the snapshot, so never pushed and never tombstoned, and a
      // grave for one from elsewhere finds nothing here to dig (see plan).
      if (deviceOnly(store, key)) continue;
      out[await syncId(idKey, store, key)] = { hash: await hashRecord(record), store, key };
    }
  }
  return out;
}

/**
 * What to push. `baseline` is the snapshot as of the last successful sync.
 *
 * A record missing from `current` but present in `baseline` was deleted here,
 * and becomes a tombstone rather than simply vanishing: a hard delete lets a
 * device that was offline at the time push the row straight back on its next
 * sync.
 */
export function outbox(current, baseline) {
  const changed = [];
  const deleted = [];
  for (const [id, entry] of Object.entries(current)) {
    if (baseline[id]?.hash !== entry.hash) changed.push(id);
  }
  for (const id of Object.keys(baseline)) {
    if (!(id in current)) deleted.push(id);
  }
  return { changed, deleted };
}

/**
 * What a pull means for the local database.
 *
 * Anything the server sends wins: it is the merge point, and this runs after
 * our own push, so its version already accounts for what we sent. A record we
 * have never seen and that arrives as a tombstone is dropped rather than
 * written — there is nothing here to delete and storing it would resurrect a
 * grave on every device that ever syncs.
 */
export function plan(records, localIds) {
  const writes = [];
  const tombstones = [];
  for (const record of records) {
    const store = storeOf(record.id);
    if (!store) continue;
    if (record.deleted) {
      // Only if we actually hold it. Otherwise this is a grave being dug on a
      // device that never had the row, and every device that ever syncs would
      // keep one.
      if (localIds.has(record.id)) tombstones.push({ store, id: record.id, blob: record });
      continue;
    }
    writes.push({ store, id: record.id, blob: record });
  }
  return { writes, tombstones };
}

// Well under the server's MAX_RECORDS_PER_PUSH, and small enough that a batch
// of the largest records stays under its body limit.
export const PUSH_BATCH = 500;

// -- edit times --------------------------------------------------------------

const editKey = (store, key) => JSON.stringify([store, key]);

/**
 * Notes the time each record was first seen in its current form, as
 * {[store, key]: {hash, at}} in the local `edits` meta; a deleted record keeps
 * an entry with a null hash. Run after every local write (watchEdits) and at
 * the start of every sync, so `at` is when the user made the change, not when
 * the device next got a network. The server keeps the version with the later
 * `at`, so an edit stamped at sync time would let Monday's offline edit beat
 * Tuesday's just by syncing on Wednesday.
 *
 * On a device that has never stamped, nothing says how old its records are, so
 * they get 0 and lose to whatever the account already holds: a new phone's
 * default settings must not replace the real ones.
 *
 * A new stamp is always later than the one it replaces, so an edit still wins
 * over a version that came from a device whose clock runs ahead.
 *
 * Keyed by the plain store and key, not the sync id: this never leaves the
 * device, and the sync id needs the DEK, which is only in memory while unlocked.
 */
export async function stampEdits({ io, keyPaths, now = Date.now() }) {
  const known = await io.getMeta('edits', null);
  const edits = { ...known };
  const stamp = (at) => (known ? Math.max(now, (edits[at]?.at ?? 0) + 1) : 0);
  const seen = new Set();
  for (const [store, records] of Object.entries(await io.readAll())) {
    if (!(store in keyPaths)) continue;
    for (const record of records) {
      const key = record[keyPaths[store]];
      if (deviceOnly(store, key)) continue;
      const at = editKey(store, key);
      seen.add(at);
      const hash = await hashRecord(record);
      if (edits[at]?.hash !== hash) edits[at] = { hash, at: stamp(at) };
    }
  }
  // shortcut: one entry per record ever deleted on this device stays forever;
  // prune null entries once pushed if the map ever grows large enough to notice.
  for (const at of Object.keys(edits)) {
    if (!seen.has(at) && edits[at].hash !== null) edits[at] = { hash: null, at: stamp(at) };
  }
  await io.setMeta('edits', edits);
  return edits;
}

// -- transport ---------------------------------------------------------------

export class Transport {
  constructor(base, token = null) {
    this.base = String(base).replace(/\/+$/, '');
    this.token = token;
  }

  async call(method, path, body) {
    const response = await fetch(`${this.base}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(payload.error || `sync failed (${response.status})`);
      error.status = response.status;
      throw error;
    }
    return payload;
  }

  salt = (email) => this.call('GET', `/salt?email=${encodeURIComponent(email)}`);
  signup = (email, identity) => this.call('POST', '/signup', { email, identity });
  login = (email, authVerifier) => this.call('POST', '/login', { email, authVerifier });
  pull = (since) => this.call('GET', `/pull?since=${Number(since) || 0}`);
  push = (records) => this.call('POST', '/push', { records });
  putIdentity = (identity) => this.call('POST', '/identity', { identity });
  deleteAccount = () => this.call('POST', '/account/delete');
}

// -- the run -----------------------------------------------------------------

/**
 * One sync. `io` is the seam the tests replace:
 *
 *   readAll()                     -> {store: [records]}
 *   write(store, record, before)  -> whether it wrote
 *   remove(store, key, before)    -> whether it removed
 *   getMeta(key, fallback)        -> value
 *   setMeta(key, value)           -> void
 *
 * `before` is the record as this sync read it, undefined if there was none.
 * write and remove must leave the disk alone unless it still holds exactly
 * that: anything else was saved during the sync, and goes up on the next one.
 *
 * Returns a summary rather than throwing on a partial result, because a sync
 * that pushed but failed to pull is a real and recoverable state and the UI
 * has to be able to say which half happened.
 */
export async function runSync({ io, transport, dek, keyPaths, now = Date.now() }) {
  const idKey = await deriveIdKey(dek);
  const edits = await stampEdits({ io, keyPaths, now });
  const editedAt = (store, key) => edits[editKey(store, key)]?.at ?? now;
  const [baseline, cursor] = await Promise.all([
    io.getMeta('snapshot', {}),
    io.getMeta('cursor', 0),
  ]);

  const stores = await io.readAll();
  const current = await snapshot(stores, keyPaths, idKey);
  const { changed: differs, deleted } = outbox(current, baseline);

  // On a first sync the account may already hold a record whose age here is
  // unknown (see stampEdits). The account's version stands: not sent, and the
  // pull below brings it.
  const undated = (id) => editedAt(current[id].store, current[id].key) === 0;
  const held = cursor === 0 && differs.some(undated)
    ? new Set((await transport.pull(0)).records.map((record) => record.id)) : new Set();
  const changed = differs.filter((id) => !(held.has(id) && undated(id)));

  // Indexed once so a changed record can be found without rescanning. The
  // baseline stores the key alongside the hash so a DELETED record — which by
  // definition is no longer in `stores` — can still say what to remove.
  const byId = new Map();
  for (const [store, records] of Object.entries(stores)) {
    for (const record of records) {
      byId.set(await syncId(idKey, store, record[keyPaths[store]]), { store, record });
    }
  }

  const payload = [];
  for (const id of changed) {
    const blob = await encryptRecord(dek, id, byId.get(id).record);
    payload.push({ ...blob, updatedAt: editedAt(current[id].store, current[id].key) });
  }
  for (const id of deleted) {
    // The tombstone carries the store and key INSIDE its ciphertext. It has to:
    // the sync id is an HMAC now and cannot be reversed, so a receiving device
    // has no other way to learn which local record the grave belongs to.
    const gone = baseline[id];
    const blob = await encryptRecord(dek, id, {
      deleted: true, store: gone?.store ?? storeOf(id), key: gone?.key,
    });
    payload.push({ ...blob, updatedAt: editedAt(gone?.store, gone?.key), deleted: true });
  }

  // Noted before sending, because a sync that fails from here on may still have
  // reached the server. A null hash matches nothing, so the next sync sends the
  // record again, or a tombstone if it was deleted in the meantime.
  if (changed.length) {
    const sending = { ...baseline };
    for (const id of changed) sending[id] = { ...current[id], hash: null };
    await io.setMeta('snapshot', sending);
  }

  // The server refuses more than 2,000 records in one push (and bodies over
  // 8 MB), so a first sync of a long ledger goes up in batches. A batch that
  // fails stops the run before the baseline settles, and the next sync resends
  // everything; the server takes an identical updatedAt again, so that is safe.
  for (let start = 0; start < payload.length; start += PUSH_BATCH) {
    await transport.push(payload.slice(start, start + PUSH_BATCH));
  }

  const pulled = await transport.pull(cursor);
  const { writes, tombstones } = plan(pulled.records, new Set(Object.keys(current)));

  // The new baseline is built from what this sync actually sent and received,
  // never from a fresh read of the database: a row the user saved while the
  // push was on the network was never sent, and a re-read would file it as
  // synced, leaving it on this device alone with nothing to say so.
  const settled = { ...baseline };
  for (const id of changed) settled[id] = current[id];
  for (const id of deleted) delete settled[id];

  // Received records keep the time they were edited, not the time they landed.
  // Noted even when a save made during the sync stops the write: that save is
  // then stamped later than the version it has to beat.
  const received = {};
  const before = (id) => byId.get(id)?.record;

  let applied = 0;
  let skipped = 0;
  let removed = 0;
  for (const item of writes) {
    // A record from a store this version has never heard of — an older client
    // meeting data written by a newer one. Skipping keeps it syncing instead of
    // crashing, and the cursor still advances past it, so this device will not
    // see that record again. A version that later adds the store recovers it by
    // resetting the cursor to 0 and re-pulling, which is cheap and exact.
    if (!(item.store in keyPaths)) { skipped += 1; continue; }
    const value = await decryptRecord(dek, item.id, item.blob);
    // Only a client from before device-only settings would have sent one.
    const key = value[keyPaths[item.store]];
    if (deviceOnly(item.store, key)) { skipped += 1; continue; }
    const hash = await hashRecord(value);
    settled[item.id] = { hash, store: item.store, key };
    // The echo of our own push, or a version we already hold. Writing it would
    // only overwrite an edit made since the sync read the database.
    if (current[item.id]?.hash === hash) continue;
    received[editKey(item.store, key)] = { hash, at: item.blob.updatedAt };
    if (await io.write(item.store, value, before(item.id))) applied += 1;
  }
  for (const item of tombstones) {
    if (!(item.store in keyPaths)) { skipped += 1; continue; }
    const marker = await decryptRecord(dek, item.id, item.blob);
    if (marker.key === undefined) continue;
    delete settled[item.id];
    const store = marker.store ?? item.store;
    received[editKey(store, marker.key)] = { hash: null, at: item.blob.updatedAt };
    if (await io.remove(store, marker.key, before(item.id))) removed += 1;
  }

  await io.setMeta('edits', { ...(await io.getMeta('edits', {})), ...received });

  await io.setMeta('snapshot', settled);
  await io.setMeta('cursor', pulled.seq ?? cursor);

  return {
    pushed: changed.length,
    tombstoned: deleted.length,
    applied,
    skipped,
    removed,
    cursor: pulled.seq ?? cursor,
  };
}

// -- wiring to the real database ---------------------------------------------
//
// From here down the module touches IndexedDB, so it runs in a browser only.
// Everything above is pure or transport-shaped and is what the node suite
// exercises.

const stillIs = (before) => (stored) => canonical(stored) === canonical(before);

export const dbIo = {
  keyPaths: SYNCABLE,
  async readAll() {
    const entries = await Promise.all(
      Object.keys(SYNCABLE).map(async (store) => [store, await readStoreRaw(store)]),
    );
    return Object.fromEntries(entries);
  },
  write: (store, record, before) => putRaw(store, record, stillIs(before)),
  remove: (store, key, before) => deleteRaw(store, key, stillIs(before)),
  getMeta: (key, fallback) => getSyncMeta(key, fallback),
  setMeta: (key, value) => putSyncMeta(key, value),
};

/**
 * The account this device is signed into, or null. The DEK is deliberately NOT
 * part of it: an unlocked key is held in memory for the session and never
 * written down, so closing the app re-locks the vault.
 */
export async function session() {
  const [identity, token, email] = await Promise.all([
    getSyncMeta('identity'), getSyncMeta('token'), getSyncMeta('email'),
  ]);
  return identity && token ? { identity, token, email } : null;
}

async function remember(transport, email, identity, token) {
  await Promise.all([
    putSyncMeta('identity', identity),
    putSyncMeta('token', token),
    putSyncMeta('email', email),
  ]);
  transport.token = token;
}

export async function signUp(transport, email, password) {
  const { identity, recoveryCode } = await createIdentity(password);
  const { token } = await transport.signup(email, identity);
  await remember(transport, email, identity, token);
  // Returned once and never stored. Writing it down anywhere on this device
  // would make it a second copy of the key sitting beside the first.
  return { recoveryCode, dek: await unlock(password, identity) };
}

export async function signIn(transport, email, password) {
  const pre = await transport.salt(email);
  const verifier = await authVerifierFor(password, pre);
  const { token, identity } = await transport.login(email, verifier);
  await remember(transport, email, identity, token);
  return { dek: await unlock(password, identity) };
}

export async function signInWithRecoveryCode(transport, email, code) {
  const pre = await transport.salt(email);
  // Recovery proves possession of the DEK, not of the password, so there is no
  // verifier to send. The server cannot be asked for the wrapped key without a
  // login — which is why this only works on a device already signed in, and
  // why the UI has to route a forgotten password through setting a new one.
  const existing = await session();
  if (!existing) throw new Error('a recovery code needs a device that is already signed in');
  return { dek: await unlockWithRecoveryCode(code, { ...existing.identity, kdf: pre.kdf }) };
}

/**
 * Forget the account on THIS device. Local records are untouched — the ledger
 * was always local first and signing out of sync is not a reason to delete it.
 * The cursor and snapshot go, so signing back in re-syncs from scratch rather
 * than trusting a baseline from a previous session. The edit times stay (see
 * clearSyncMeta), so that sync does not undo newer edits from other devices.
 */
export async function signOut(transport) {
  try {
    await transport.call('POST', '/logout');
  } catch {
    // An expired or unreachable session still gets forgotten locally.
  }
  transport.token = null;
  await clearSyncMeta();
}

/**
 * Stamps edits shortly after every local write while an account is signed in,
 * and after signing out of one, so an edit made offline or signed out carries
 * the time it was made. Writes to the `sync` store are this module's own
 * bookkeeping and are ignored, or stamping would trigger itself forever.
 */
export function watchEdits() {
  let timer = null;
  return onWrite((stores) => {
    if ([].concat(stores).every((store) => store === 'sync')) return;
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (await session() || await getSyncMeta('edits')) {
        await stampEdits({ io: dbIo, keyPaths: SYNCABLE }).catch(() => {});
      }
    }, 1000);
  });
}

export async function syncNow(transport, dek) {
  return runSync({ io: dbIo, transport, dek, keyPaths: SYNCABLE });
}
