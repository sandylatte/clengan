# Accounts and sync, end-to-end encrypted

Steps 1 to 5 of the build order below are **built and tested**: the account-id
migration, `vault.js`, `server/`, `sync.js`, and the Sync tile. Step 6 —
hardening — is not done, and no server is hosted anywhere, so the tile is inert
until someone points it at one they run.

Clengan today has no server, no account and no network call. That is not an
omission — it is the reason the privacy story fits in one sentence, and it is a
stronger guarantee than anything below. Read [the threat model](#what-this-does-not-protect-against)
before deciding this is worth building.

Four things are true and shape every decision here:

- **The operator must never be able to read a ledger.** Everything else bends
  to this. Where a feature and this rule conflict, the feature loses.
- **A user who forgets their password and loses their recovery code has lost
  their data.** Permanently. That is not a bug to be fixed later; it is the
  same property as the first bullet, seen from the other side.
- **Sync is opt-in and local-only remains the default.** The app already has
  installed users with data. Signing in must be a thing you choose, not a thing
  that happens to you, and the app must stay fully functional having never seen
  a server.
- **The backend is deliberately stupid.** It stores opaque blobs and hands them
  back. It cannot be clever because it cannot read anything, and that is the
  single best property of the design: a full breach of it leaks ciphertext.

## Key hierarchy

```
password
  └─ Argon2id(password, salt) ─────────────► masterKey        never transmitted
       ├─ HKDF(masterKey, info="auth") ────► authVerifier     sent to log in
       └─ HKDF(masterKey, info="enc") ─────► KEK              never transmitted
                                              │
                                              ▼ wraps
                                            DEK               random, 256-bit
                                              │
                                              ▼ AES-GCM
                                            record ciphertext
```

`salt` is 16 random bytes generated at signup, stored server-side and handed to
the client before login. It is not a secret; it exists so that two users with
the same password derive different keys.

**The auth value and the encryption key must be separate derivations.** This is
the mistake that voids most homegrown end-to-end encryption: if the value sent
to the server to log in is also the value that decrypts, the server can read
everything the moment it decides to, and the claim on the marketing page is
false. Two HKDF expansions with different `info` strings, from one Argon2id
output, costs nothing and closes it.

The server stores `authVerifier` *hashed again* server-side with a slow hash.
A dump of the user table then yields neither a login nor a decryption.

### Why a DEK at all

`KEK` never encrypts a record. It wraps a randomly generated `DEK`, which does.

Without that indirection, changing a password means re-encrypting the user's
entire ledger and re-uploading it. With it, a password change re-derives the KEK
and rewrites one wrapped key: a single row, no data touched.

### Recovery

At signup the client generates a 256-bit recovery code, renders it once as
base32, and stores a *second* wrap of the same DEK under a key derived from it.

Two wraps of one DEK, two independent ways in. The server holds both and can
open neither.

This is not optional. Without it, "forgot my password" destroys a user's
financial history, and at any real user count that stops being hypothetical.

### Record encryption

AES-GCM, 256-bit, with a fresh random 96-bit IV per record. An IV is never
reused under the same key — reuse in GCM is catastrophic, not merely weak.

**The record id goes in the AAD.** Without it the server can move a blob from
one record to another and the client will decrypt it happily, which is a silent
data-corruption primitive handed to the party we are defending against.

The store name (`transactions`, `accounts`, …) is **visible** in the address,
and the record's key is not — see the sync id note under step 4. The server can
therefore tell a category from a transaction, and cannot tell which category or
what it is called. That split is deliberate: it needs something stable to
address a blob by, and the store alone is structural rather than personal.

An earlier draft of this paragraph claimed the store name was inside the
ciphertext. It never was, and the claim is corrected rather than quietly
dropped, because a security document that overstates what it hides is worse
than one that admits a gap.

## Prerequisite: accounts need a stable id (schema v8) — done

**Shipped.** What follows is what was built; it diverges from the first draft
of this section in two places, both noted below.

Accounts are keyed by name today, and every transaction stores that name as a
plain string. Locally that is survivable: `renameAccount` rewrites every row
across three stores in one atomic transaction, and it works.

Under sync it stops working. A rename becomes "re-encrypt and re-upload the
entire ledger", and two devices renaming the same account while offline produce
a conflict with no correct resolution — there is no identity underneath the
name to reconcile them by.

What shipped:

- `accounts` is keyed by `id`, a UUID, with `name` as a unique index. A keyPath
  cannot be altered in place, so the store is read, dropped and rebuilt inside
  the same versionchange transaction — if any step throws, the upgrade aborts
  and the database stays on v7.
- `transactions.account` became `account_id`, and the `account` index became
  `account_id`.
- `renameAccount` went from a cursor walk over every row in three stores to a
  single `put`, which was the entire point.

**Divergence 1 — names do not disappear above `db.js`.** The draft had ids
threaded through the whole app. In practice almost every consumer wants a name:
the List renders one, the search box matches one, the Excel column holds one,
the editor's select is built from them. So `allTransactions` hydrates each row
with its account's current name and the write paths resolve a name back to an
id. The translation lives at the storage boundary and nothing above it changed.
On a write the name wins, because a row handed back from the editor carries the
account the user just picked alongside the id it had before.

**Divergence 2 — `settings['default-account']` still stores a name.** It is
written into the Excel settings sheet, where a UUID means nothing to a reader,
and it is compared against the values of a select built from names. A rename
updates that one row, which is not the problem v8 existed to solve.

Two consequences worth stating. The Excel `account` column is still a name, so
backups written before v8 still import and exports stay readable. And writes now
refuse an unknown account name rather than filing a row against nothing — a row
with no account is money missing from every per-account total with nothing on
screen to say so. The migration applies the same rule backwards: a row naming an
account with no record gets one minted for it rather than a null id.

The case-collision rule in `matchAccountName` stays. Two accounts differing
only in casing are still one account to a reader, id or no id.

Covered by `migration-test.html`, which builds a real v7 database — including a
transfer pair and an orphan row — and runs the actual migration against it.

## Sync

### What moves

One encrypted blob per record, for every store except `settings` keys that are
device-local. The client keeps its IndexedDB exactly as it is today and treats
the server as a second, untrusted copy.

### Ordering

The server assigns a monotonic `seq` to every write it accepts. A client pulls
"everything with `seq` greater than the last one I saw" and keeps a per-device
cursor.

Client clocks are not used for ordering. They are wrong, they drift, and in a
multi-user system they are attacker-controlled.

### Conflicts

Last-write-wins per record, on a client-supplied `updated_at` used only as a
tiebreak within a pull.

`updated_at` is when the edit was MADE, not when it synced. `stampEdits()`
runs after every local write (via `onWrite` in `db.js`, which every
transaction passes through) and records the first time each record was seen
in its current form; a delete is stamped the same way. The first version
stamped at sync time, so a laptop's Monday edit, synced on Wednesday, beat
the phone's Tuesday edit of the same row. An edit whose stamp was missed
because the app closed first falls back to sync time.

The stamps survive signing out, and a received record keeps the sender's
stamp. Otherwise signing back in sent every old row as if just edited and undid
newer edits from other devices. A device that has never synced has no stamps:
its records count as undated, and the account's version of anything both hold
stands. A new stamp is always later than the one it replaces, so a device with
a fast clock cannot make its version unbeatable.

This is lossy and the doc should say so plainly: two devices editing the same
transaction while both offline will silently lose one edit. For one person with
a phone and a laptop that is an acceptable v1. It is not acceptable for a shared
ledger, and if shared ledgers are ever wanted, this section gets replaced by a
CRDT rather than patched.

Deletes are tombstones — a record marked deleted, not a row removed. A hard
delete lets a device that was offline during the delete resurrect the row on its
next push.

### Outbox

Writes go to IndexedDB first and to an outbox queue second. The app stays fully
usable with no network; the queue drains when there is one. This is what keeps
the offline-first behaviour the app already has.

## API surface

Six endpoints. All of them move opaque bytes.

| Endpoint | Purpose |
| --- | --- |
| `POST /signup` | salt, authVerifier, wrapped DEK, recovery-wrapped DEK |
| `GET /salt?email=` | the salt, pre-login. Public by necessity |
| `POST /login` | authVerifier in, session token out |
| `GET /pull?since=` | blobs with `seq` greater than the cursor |
| `POST /push` | blobs up, assigned `seq` back |
| `POST /account/delete` | erases everything for the user |

`GET /salt` is unauthenticated and therefore an account-existence oracle. The
standard mitigation is to return a deterministic fake salt derived from the
email for addresses that do not exist, so the response shape is identical either
way.

## Backend

FastAPI and SQLite. Two tables: users, blobs.

It never sees a key, a password, or a plaintext. There is no server-side
processing to write because there is nothing readable to process — which is
also why no server-side LLM feature can ever be built on this. Anything smart
happens client-side, after decryption.

## What this does not protect against

Stated plainly, because a security design that only lists its strengths is
marketing.

- **A malicious or compromised client build.** The app is JavaScript that the
  operator serves. Whoever controls the deployment can ship a version that
  exfiltrates the KEK on next login, and no amount of cryptography below that
  layer helps. This is the fundamental ceiling of web-delivered end-to-end
  encryption. A signed store build raises the cost — review, versioned
  artifacts, a signing key — but the operator is still the publisher.
- **A compromised device.** Decrypted data lives in IndexedDB on the device by
  design. Device encryption and screen lock are the defence, and neither is ours.
- **Metadata.** The server knows an account exists, its email, when it syncs,
  how often, how many records of each KIND it holds and how large they are.
  Record keys are HMAC'd, so it does not learn which record is which or what any
  name-keyed record is called — but it does see that you have, say, fourteen
  categories and four accounts. Activity patterns are visible even though
  content is not.
- **A weak password.** Argon2id raises the cost per guess. It does not rescue
  a password that appears in a wordlist.
- **Traffic analysis.** Sync timing and volume are observable to anyone on the
  path, TLS notwithstanding.

## Build order

Each step is verifiable before the next one starts.

1. **Schema v8** — account ids. No crypto, no network. Existing tests must pass
   and the migration gets its own.
2. ~~**Crypto core**~~ — **done**, as `vault.js` with `test/vault.test.js`. It
   talks to no server and no database, which is what lets it run under plain
   `node --test` rather than only in a browser.

   Two things worth keeping from building it. **Recovery gets its own salt.**
   The first draft derived the recovery key from the password's salt, so a
   password change silently invalidated the code the user wrote down at signup
   — a failure they would discover on the one day it mattered. A password
   change now rotates `salt` and leaves `recoverySalt` alone. **And the three
   rules are each pinned by a test that was verified to fail when the rule is
   broken**, by deliberately breaking each one: collapsing the two derivations
   into one, dropping the record id from the AAD, and fixing the IV. A crypto
   test that cannot fail is decoration.
3. ~~**Backend**~~ — **done**, as `server/`. Stdlib rather than FastAPI: six
   endpoints over SQLite do not need it, and `pip install` on a PEP 668
   distribution means a venv to manage before anything runs. `Store` has no HTTP
   in it, so the move to FastAPI stays mechanical if this ever needs to be
   production-grade.

   34 tests over real HTTP, plus `server/test_integration.mjs`, which spawns the
   server and drives it with real `vault.js` keys — the only place the two
   halves are proven to fit. A second "device" holding nothing but the password
   pulls and decrypts; a password change re-reads the same rows and leaves the
   recovery code working.

   One route ordering worth keeping: the path is matched *before* the session is
   checked, so an unknown endpoint is a 404 rather than a 401. The other order
   hides nothing — the endpoint list is in the client's own source — and sends
   anyone debugging a typo hunting a token problem.
4. ~~**Sync engine**~~ — **done**, as `sync.js` with `test/sync.test.js`.

   **The outbox is derived, not maintained.** Each sync reads the local stores,
   hashes every record, and compares against the hashes from last time: changed
   or new goes up, present-then-missing becomes a tombstone. The alternative was
   hooking the fifteen-odd write paths in `db.js`, where one missed hook means a
   record that lives on one device forever with nothing on screen to say so. A
   derived outbox cannot miss a write path because it does not know write paths
   exist.

   **Push before pull, always.** The server resolves last-write-wins as it
   accepts a push, so pushing first means the pull that follows brings back the
   merged truth rather than clobbering local edits that never left.

   **The sync id is an HMAC, and the first version was a leak.** A record is
   addressed as `store:key`, and `transactions` and `accounts` are keyed by
   UUIDs that mean nothing — but `categories`, `funds` and `settings` are keyed
   by NAME. The plain form put those names on the wire in clear text. A category
   list is a sketch of someone's private life. The key is now HMAC'd under a
   subkey derived from the DEK: HMAC rather than a bare hash because names come
   from a small guessable space and `SHA-256("Groceries")` is the same value for
   everyone. The store name is still visible and is intended to be — it is
   structural, not the user's.

   A consequence worth knowing: an HMAC cannot be reversed, so a tombstone has
   to carry its store and key *inside* its own ciphertext. A receiving device
   has no other way to learn which local record the grave is for.
5. ~~**UI**~~ — **done**, as an eleventh Settings tile plus `syncui.js`.

   The tile reads **Off** until someone chooses otherwise, and nothing about it
   may stop the rest of Settings loading — `initSyncUi()` is called with a
   `.catch()` for exactly that reason. No server address is shipped; the field
   is blank and points at one you run.

   **The recovery code gets a dialog that cannot be dismissed.** No Escape, no
   backdrop, no cancel, and the button stays disabled until the box is ticked —
   the opposite of every other dialog in the app, which are all recoverable.
   This one is not: someone who taps past it and later forgets their password
   has lost their financial history. It is shown BEFORE the first sync, so a
   failure in between cannot leave an account whose only key the user never saw.

   **There is no password reset and the tile says so**, rather than offering a
   link that cannot work. Recovery needs a device already signed in, because the
   wrapped key only comes back from a successful login.

   A note for whoever verifies this next: the agent browser pane blocks GET to a
   local server while allowing POST, so the pull half cannot be exercised there.
   `curl` gets correct GETs with correct CORS headers from the same process, and
   `server/test_integration.mjs` drives real pulls from node. Push, signup, the
   dialog and every UI state are verifiable in the pane; pull is not.
6. **Hardening** — rate limiting, account deletion, conflict behaviour under
   deliberate offline divergence.

   **Conflict behaviour — done.** Two ways to lose an edit, each now pinned by
   a test verified to fail with its fix removed (`test/sync.test.js`, last
   four). **A row saved mid-sync was filed as synced**: the baseline was a
   fresh read of the database after the pull, so it included a save made
   while the push was on the network, and that row never left the device. The
   baseline is now built from what the sync actually sent and received. The
   same test caught a second case: the pull's echo of our own push overwrote
   an edit made during the sync, so a pulled record identical to what we read
   at the start is no longer written. **And edits are stamped when made**
   (see Conflicts).

   A pulled version replaces a record only if the disk still holds what the
   sync read, checked in the write's own transaction. And what is about to be
   sent is noted in the baseline first, with no hash, so a sync that dies
   after reaching the server still knows a later delete needs a tombstone.
   **Not covered:** a record deleted while signed out comes back on signing
   in, because the baseline that would show the delete is gone.

   Still lossy by design: two devices editing the same row
   offline keep the later edit and drop the other.

   **Rate limits** were already handled where the server has them (salt,
   signup, login: a 429 reads "Too many attempts"); push and pull are not
   limited. **The push cap was not:** the server refuses more than 2,000
   records per push, and the engine sent everything at once, so a first sync
   of a long ledger failed every time. It now goes in batches of `PUSH_BATCH`
   (500). **Delete sync account** is a button on the signed-in tile, behind a
   danger confirm; it signs out only after the server confirms, so a failed
   delete leaves the device signed in. Checked in the pane against a real
   local server: the users, blobs and sessions tables came back empty and all
   236 local rows stayed.

## Outside the code

These gate shipping and none of them are engineering.

- A privacy policy at a stable URL. Play requires it before a listing exists.
- A data deletion path a user can actually invoke, and a Play Data Safety
  declaration that matches what the code really does.
- GDPR obligations the moment one EU user signs up. Ciphertext does not exempt
  the metadata.
- Hosting, a domain, a TLS certificate and a backup story for the blob table —
  losing it loses every user's ledger, encrypted or not.

Not legal advice. Flags, not answers.

## Open decisions

- ~~**Argon2id or PBKDF2.**~~ **Settled: Argon2id.** `vault.js` derives with
  Argon2id at OWASP's floor (19 MiB, two passes, one lane; `argon2id-19mib-t2`
  in `KDFS`). No browser ships Argon2, so `argon2.js` implements it, with
  BLAKE2b, in plain JS rather than as a vendored WASM blob: no dependency, no
  build step, and readable. `test/argon2.test.js` holds it to the RFC 9106
  vector and to OpenSSL's output, including the shipped parameters. It costs
  about 0.3 s per unlock on a desktop and runs on the main thread; a phone is
  several times slower and has not been measured. PBKDF2-SHA256 at 600k stays
  in `KDFS` so an identity made under it still opens, and a password change
  moves it to Argon2id. The server's made-up identity for an unknown email
  names the same KDF (`FAKE_KDF` in `server/store.py`), or the difference
  would say which emails have accounts; a test holds the two equal.
- **Email as the account identifier**, which means handling deliverability,
  verification and change-of-address. A username avoids all of it and loses
  password reset by email — though reset is already impossible here by design,
  which weakens the case for email considerably.
- **Whether sync is even the goal.** If the answer is one person across two of
  their own devices, an encrypted file in the user's own cloud drive achieves it
  with no backend, no accounts, and no operator holding anything at all.
