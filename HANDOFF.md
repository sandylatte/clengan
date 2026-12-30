# Handoff

Written 4 November 2026, updated 30 December (v159). Check the live `sw.js` and the Updates page
on a phone before telling anyone a change is on their device.

Read [README.md](README.md) for how to run it, [DESIGN.md](DESIGN.md) for the
design system (it is machine-checked — see the traps below), and
[ARCHITECTURE-SYNC.md](ARCHITECTURE-SYNC.md) for the encrypted-sync design,
which is the largest thing in the repo and the least finished.

## Next, in order (2026-11-16)

1. **See v142–v147 on a real phone, in both tones.** Checked only in the
   pane at 390×844. On the phone: open the App version tile and confirm
   `clengan-v150` once pushed; swipe a row in Rose and read "Delete" easily; Year and All
   are easy to tap; every screen's content sits 16px in from each edge with the
   title bar still edge to edge; with no backup yet, Add shows the one-line reminder; the
   Settings rail reads Money / Budget / Privacy / Data / About at 13px with
   nothing cut off. Needs the owner's phone.
2. **Open design items from the 2026-11-10 critique** (owner's call, none
   broken): savings funds drawn in six shades of one colour; the category ring
   in greens while the List uses each category's own colour; "Net, last 6
   months" has no labels; Summary is ~2,300px with Balances last; two or three
   eye toggles per screen; Add's Account placeholder truncates.
3. **The older real-device list** under "What is not done" (v127 background
   reconnect, Argon2id unlock time, v129–v136 on the iPhone) still stands.

4. **Architecture review, 2026-11-16**: all three done 2026-11-17 — (a) v148,
   (b) v149, (c) db tests (see below). Original notes: (a) one
   pure dashboard model in place of `refresh()` + each card's own derivation —
   `periodBuckets` runs twice per refresh (`renderBudget`, `renderFunds`) and
   they agree only by copying; fold in the `Number.isInteger(t.amount)` split
   repeated in 5 places; (b) one settings module owning keys, defaults, shape
   repair and the export list (month-plan shape check runs only in `refresh()`);
   (c) a ledger interface with an in-memory adapter so migrations and
   `updateTransaction` get tests. The owner picked recurring first (v146–v147);

5. **Architecture review, 2026-11-30**: the owner approved three, in this
   order. (a) **done, v150**: imports file in one transaction. (b) **done, v151**:
   one `draftToRow` rule for the Add form (app.js ~328), the edit dialog
   (editor.js ~136) and the recurring form (app.js ~2062); they each sign the
   amount and pick a bucket their own way with different messages. **It also
   fixes a real bug**: a new rule's `last_run` uses `toISOString()` (UTC,
   app.js ~2100), so one saved before 7am Jakarta on the 1st is stamped last
   month and is due at once. (c) **built 2026-12-29 on
   branch `list-model`, ships in v159**: a pure `listModel` beside `dashboardModel`
   for the List view's filter, transfer folding, empty states and label
   (`renderList` ~597; the label repeats `netLabel`, `MONTH_ABBR` is defined
   twice). Seen but not picked: privacy eyes + PIN as one module; one data
   read per `refresh()`.
   For (c), 567 mixes of month, period, search and filters on sample data drew
   the same rows, totals and messages before and after.

6. **Chat input and automatic capture, being designed (2026-12-29).** Nothing
   built. Terms are in [GLOSSARY.md](GLOSSARY.md), the lasting decisions in
   [docs/adr](docs/adr). The owner also agreed: for the owner only at first,
   everyone else keeps the app as it is; Chat becomes the main Add screen with
   the form behind "Fill in by hand"; the first version only records; chat is
   built first, capture second. Round 2 agreed: Haiku 5.5, tested on made-up
   Indonesian messages and receipts before anything else, Sonnet 5.6 if it
   misreads them; a missing account or date uses the default account and today
   and is marked as a guess; a missing amount is asked for; no new accounts or
   categories are created; a receipt is one draft for its total unless asked to
   split; a top-up between two of the owner's own accounts is a transfer.
   The owner is on iOS 27 and opens Clengan **in Safari**, which deletes a
   site's storage after 7 days without a visit; home-screen apps are exempt but
   hold separate records (webkit.org/tracking-prevention). Back up before any
   move. Round 3 agreed: the owner moves to the home screen first, keeping the
   Safari copy until the totals match; a Shortcut on the phone saves bank
   notifications to a file and one tap in Clengan brings them in, with no
   server and no email access; that Shortcut is tried on the phone for a few
   days before anything is built on it; Clengan reads bank messages by fixed
   rules, never the AI; one-time codes are kept out by the Shortcut and
   rejected again by Clengan; a possible duplicate is marked, never removed; a
   draft is corrected by tapping it or typing, which sends that draft back to
   the AI; a clickable mock-up comes before the build. iOS 27 Shortcuts can
   react to a notification, but only third-party guides say its text is passed
   on.

   Round 4 agreed: the Stack layout (message box on top, every unsaved draft in
   one list below); a draft takes the Type last used for its category, or
   Flexible, worked out on the phone and shown on the draft; chat marks "maybe
   already recorded" too; drafts from this visit show their amounts, older ones
   follow the eye and PIN; the model is tested with made-up messages before the
   screen is built. **Where it stands:** `chat-prototype.html` (uncommitted,
   throwaway, never ship) holds the layouts, Stack is `#b`. The Shortcut test and
   the home-screen move are with the owner; a developer-forum report says the
   trigger can skip notifications, so count what arrives against the bank's own
   list. When hiding long numbers in a message, do not swallow the amount after
   one ("1234567890123 20rb").

7. **v155 (2026-12-29).** Recurring expenses were saved with no Type and counted
   against neither budget. The form now has one, and rules without one are asked
   about at launch and not offered as due until answered; rows already filed
   are untouched. `vendor/fira-sans.woff2` was the Cyrillic subset (its only
   Latin letter was "A"), so it is gone and the UI uses the device's font.
   v154's sync changes ship with it. **Checked the same day:** an Excel backup
   restored onto an empty copy in the pane brought back all 241 rows,
   balances, categories, funds, settings and rules. Account order is not kept,
   and the PIN and tone are not in the file. Not tried in Safari.

   **Chat, v156 (2026-12-29), live; the site matched the commit:**
   `chat.js` holds the prompt, reply check, number hiding and draft rules;
   `chatui.js` the Stack screen on Add and the key in Settings > Money. Off
   without a key. **Checked 2026-12-29:** Haiku 5.5 at medium effort got 64 of
   64 in three runs (`node test/chat-eval.mjs`, about $0.02 a run; `npm test`
   skips it). In the pane at phone size, with made-up AI answers: a draft
   tapped twice or left over from a crash saves once, transfers balance, edit,
   undo, photo resend, removing the key and both tones work. **Not tried:** a
   real key in the app, iPhone Safari, and photographs of real paper receipts
   (the test ones are drawn). `chat-prototype.html` must not ship. The server
   tests (34) and the sync integration run (14) pass on it. The owner enters
   the key in the home-screen copy, after the move: Safari's copy is separate.

8. **Stay backward compatible until the owner says they are confident**
   (owner's word, 2026-12-30). No raised `DB_VERSION`, no renamed or removed
   stored fields or backup columns, new fields optional, and the Add form stays
   beside Chat. Two tests pin the version and the columns. **Checked that day:**
   v150, v153 and v155 each shared one database with v156 and with the
   `list-model` branch, and backups restored in both directions; in Chrome,
   v153 updated to v156, went back to v155 and v153, then forward, with every
   row, the List and the Summary identical. Not tried in iPhone Safari. To go
   back for real, publish the older version's files. One thing behaves
   differently since v155: a recurring expense with no Type is not offered when
   due until its Type is chosen.

9. **v158, built on `list-model` and approved for release 2026-12-30.**
   The owner chose Spotlight, the third phone design. Chat sits after Add when
   there is a key or an unsaved draft. This replaces the rejected Form / Chat
   switch in the unpublished v157. Add is the usual form. Chat shows the newest
   draft in full above compact older drafts. Tap any draft to edit. Leaving
   keeps edits in Chat and restores the previous hand entry in Add, so a
   draft cannot be saved again as a manual entry. A double tap on Save or
   Discard no longer acts on the next draft. Keep the earlier `listModel` and
   format tests. Database version 9 and backup columns are unchanged.
   All 425 tests passed. Chromium with sample data and simulated AI replies
   passed the v156 update, v155 rollback and return to v158. Both themes
   checked at 320, 375, 390, 768 and 1440 px. Backup exchanges passed against
   v150, v153, v155 and v156. Still untested on iPhone Safari, with a live
   AI key or with real receipts.

10. **v159, 2026-12-30.** Settings → Updates replaces About. Show the
    release date and plain-language changes, with older notes folded below.
    No device diagnostics or technical details on this page. v158 was a
    local commit, so the v159 notes include Spotlight.

Sync and the Play Store stay on hold by the owner's word.

## Where the project actually is

**v150 (30 November) is 2026-11-30 candidate (a), commit 4d30904.**
`db.fileBatch({ accounts, categories, funds, settings, recurring, rows })`
writes all six stores in ONE transaction; the xlsx import, the planner
import and Load sample data each make one call, so a bad row leaves no
accounts or categories behind and "Nothing changed" is true. Accounts match
in any casing; `replaceBalance: true` (backup restore only) replaces an
opening balance, otherwise an existing account keeps its own. A row naming
an unknown account creates it at zero; a blank name aborts the lot. A
backup naming "Bank" onto a device with "bank" now updates that one account
instead of making a second. `db.deleteAccount` now refuses while rows are
filed under the account (count and delete in one transaction; the error
carries `count`), so Remove sample data can no longer skip the check
Settings did alone. Four tests in `test/db.test.js`; 383 pass. Pane check:
sample remove (236 rows, 4 accounts), sample load onto a lowercase "cash"
(rows filed there, its balance kept), delete refused with rows. **Not
seen: the xlsx and planner imports with a real file.**

**v149 + db tests (17 November) are candidates (b) and (c).** `prefs.js`
holds every settings-store key in one table: fallback, read-side shape repair
(never written back), and `device: true` for the backup-reminder pair.
app.js reads through `setting(key)`; export uses `EXPORT_KEYS` (raw values,
same four keys as before); sync uses `DEVICE_KEYS`. (c) became tests rather
than an adapter, on the owner's choice: `test/db.test.js` runs the real
`db.js` on `fake-indexeddb` (dev-only, `npm install` once). **It found two
upgrade gaps**, pinned in that test: from a pre-v5 database, v6 re-puts
categories from a read taken before v5 set `kind`, and v8 rebuilds accounts
from a read taken before v6 stamped positions. Rows and money survive; only
devices below v5 hit it and none are live. Fix only if an old device turns up.

**v148 (17 November) is architecture candidate (a).** `dashboard.js` exports
`dashboardModel(txns, opts)` (every Summary figure in cents, pure),
`splitValid` (the one valid/invalid amount split) and `netLabel`. app.js
builds the model once in `refresh()` and the card renderers only draw; the
budget and funds cards read the same `buckets`. Tests in
`test/dashboard.test.js`. Pane check on 236 sample rows, amounts shown:
every Summary figure for Month and Year identical before and after. Not
seen: chart account/bucket filters, an older month, All.

**v146–v147 (16 November) came from an architecture review.** v146:
`offerDueRecurring` took today from `toISOString` (UTC), so before 7am in
Jakarta a rule for today was a day late; it now uses `toISO(new Date())` like
`state.month`, with a TZ=Asia/Jakarta test in `test/recurring.test.js`. v147:
`db.fileRecurring(rows, stamps)` writes the rows and the rules' `last_run` in
ONE transaction over both stores (`begin([...])`), replacing
`putTransactions` + `markRecurringRun` (deleted). A put that throws aborts the
whole transaction. A failure now shows "Recurring payments not added" instead
of nothing. Checked in the pane on sample data: a bad key rolls back the
earlier row, a missing account is refused, a good save writes both, and the
real due dialog files and stamps. The error dialog itself was not seen.

**v144–v145 (10 November) came from two design critiques.** v144: with no
account, Add opens with a one-line card (`#add-setup`, same look as the
backup nudge) whose button picks Settings → Money (`settingsNav.select
('accounts')`); the old hint under Category is gone. v145: in Rose the swipe
"Delete" label takes `--color-foreground` (6.5:1; Rose's red is 4.60:1 even on
the bare page, 3.4:1 on its tint), and `.seg__button` has `min-width: 44px`.
Card hiding once an account exists was not exercised (code unchanged).

**v143 (9 November) moved the side gutter from 12px to 16px** on the owner's
word: one `--gutter` token in `styles.css`, used by `.view` and the sticky
title bar's bleed. Pane check at 390×844, both tones, all four views and all
five Settings pages: content 16..374, no sideways scroll. Lists with real rows
were not seen (the pane's data was empty).

**v142 (9 November) closed the two buildable critique items.** Before the
first backup, the reminder on Add is the one-line form (`lastBackup === null`
counts as compact in `renderBackupState`); the full card only appears for a
due backup after at least one export and before any "Later". The Settings
rail names are 13px on a phone, and the Look page is now "Privacy & look",
short name "Privacy". All five names fit the 64px rail at 390px.

**v137–v141 (the 4–5 November session) worked through the 2026-11-04
critique.** v137: backup card one line after "Later"; budget edits live only
in Settings → Budget. v138: amounts can open shown (Settings → Privacy,
per device, forced hidden under a PIN); a transfer pair lists as one row;
Settings has five rail pages. v139: ring steps hold 3:1 on the card in both
tones (`--ring-1..4`, `--ring-other` per tone), Other drawn thinner with an
outlined swatch. v140: the title-bar eye has a **mixed** state
(`aria-pressed="mixed"`, open eye in subtle) when any section eye disagrees;
its tap then hides everything. v141: Settings → Budget copy halved, fund
list above its form. Re-critique after v138 scored 31/40 again; snapshot in
`.impeccable/critique/` (gitignored).

**v127–v136 (the 3–4 November session) started from a real bug on the
owner's iPhone:** "Failed to execute 'transaction' on 'IDBDatabase': The
database connection is closing." iOS Safari closes a backgrounded app's
connection and the memoised one was reused forever; every transaction now
goes through `begin()` in `db.js`, which reopens (see Traps). Then: weekly
backup reminder, sync step 6 finished (still hidden), font and date-field
polish, and two impeccable critiques of the whole app — **25/40, then 31/40**
after tap-safety (44px targets, Delete away from Save, Undo after delete), a
deeper pink primary with a 3:1 edge, and named dialogs. Snapshots are in
`.impeccable/critique/`. The owner's standing rule from this session: **never
risk ledger data, and keep backup/redundancy in place.**

Clengan is a local-first PWA money tracker, in rupiah. It works, it is
deployed, it is installable, and it is in daily use by two people. The last two
sessions were driven by what they hit using it, not by a roadmap.

**v126 did the three buildable items from the last "What is not done"
list.** Per-category monthly limits on the Budget card (see "Category limits"
below); sync no longer carries the backup reminder's two device-only
settings; and the vault derives keys with Argon2id instead of PBKDF2 (see
"Argon2id" below). Only the first is visible to anyone; sync is still hidden.

**Encrypted sync is built and hidden.** Five of six build steps are done:
schema v8, `vault.js`, `server/`, `sync.js`, and a Sync tile. The tile now
carries `hidden` in `index.html` (`516e8ef`), because there is no hosted server
and a feature that does nothing is worse than no feature. All the code is
still there; removing the attribute brings the tile back. With it hidden,
`privacy.html` ("no account, no server") is true again.

**The Play Store is parked by the owner.** "Skip Google Play for now." The
domain-root asset-links file it needs now exists (see below) but still holds
placeholders. Nothing else moved.

**The planner import is now layout-independent.** It was the thing that kept
breaking, because the workbook it reads is edited by hand. See the planner
section below before touching `planner.js`.

**Amounts are private by default (`6a53303`, `0c6284e`).** Every figure shows
as `Rp •••••` until the eye in a title bar is tapped, and hides again on every
launch and whenever the app leaves the screen. See the privacy section below
before adding anything that displays money.

**v117–v120 (this session) were one round of owner feedback**, in three
commit groups: polish and motion, sample data plus a Summary redesign chosen
from rendered options, and List filters, finer hide toggles and a PIN. See
"v117–v120" below. **v121–v122** followed: every button now has a style
(primary buttons had silently lost their font and corners), and DESIGN.md's
radius scale and component sizes were brought back in line with
`styles.css`. See "v121–v122".

**The UI was reworked in `bb4fa4f`.** Settings is a rail of pages, every
dropdown is the app's own, the List spans months, and the Summary leads with
its chart. The layout was chosen by the owner from three rendered options; it
is recorded in DESIGN.md (`settings-rail`, `select`, `date-field`). See the UI
section below before adding a setting or a dropdown.

## What shipped since the last handoff

| Commit | |
| --- | --- |
| `516e8ef` | Sync tile hidden until there is a server |
| `c771c92` | "Backup" tile renamed **Import & export** — the import button was unfindable |
| `6754e21` | Planner import finds tables wherever they sit (see below) |
| `680afd6` `a50c1be` | Date picker stays open when paging months |
| `fbb8c5e` | Per-month budget: a percent split or rupiah caps, for one month only |
| `ecff77b` | `navigator.storage.persist()` on launch; backup reminder card on Add |
| `5f6b236` | Planner amounts read as rupiah (`10.000` is ten thousand); Indonesian headings and month names |
| `7fabf67` | Add form keeps its date after a save; Spending by category moved to second on Summary; **Remove sample data**; account delete fixed |
| `d480882` | Auto-reload onto a new version as soon as it takes over |
| `26c8005` | Handoff updated |
| `bb4fa4f` | Settings rail with search; own dropdowns and month picker; List Month / Year / All; Done key; chart first on Summary; month plans listed in Settings |
| `d000f37` | Handoff updated for v114 |
| `6a53303` | **Privacy:** every amount masked by default behind an eye in each title bar (v115) |
| `0c6284e` | Title bars show this month's net; Balance back on top of Summary; spending chart is a ring with percentages; filters as pills; muted mask dots; closed-eye icon (v116) |

| `1682991` | Kind radio dots hidden; every tab slides the same way (Settings' extra fades removed); budget chips aligned; popovers and month changes animate (v117) |
| `2acde75` | Sample data: six varied months, four accounts, 236 rows (v118) |
| `8f5a3b6` | One-hue spending ring with an Other slice; answer-first budget card (v119) |
| `992eff2` | List category / account filters; List net follows what is listed; per-section eyes; optional PIN (v120) |
| `b6fcac2` | `button.secondary` and `button.ghost`; primary buttons get Fira Sans and rounded corners back (v121) |
| `f1192e3` `15907de` | DESIGN.md radius scale matches the stylesheet, plus `pill`; the List's tag rail uses `--radius-xs` (v122) |
| `e752ed6` `e4988f8` | DESIGN.md field heights (40 / 60px), tab items (48px) and tab bar clearance match the stylesheet (docs only) |
| `4faaf71` | Savings by fund redesigned: one bar for the split, then a this-period / this-year table (owner picked option B of 3) (v123) |
| `8f44f04` | Settings rail marks the open page quietly (no box); calendar month and year jump straight to a month or year grid (v124) |
| `7ed2631` | Three more category colours, Azure, Mauve, Slate, chosen by measured distance; a test keeps every pair apart (v125) |
| `6e69313` | App version shows the release date and what's new, from `changelog.js` (v125) |
| `aaa30be` | Sync keeps `last-backup` and `backup-snooze` on the device that wrote them (`DEVICE_SETTINGS` in `sync.js`) |
| `3977fa3` | Vault KDF is Argon2id (19 MiB, t=2, p=1) from a new `argon2.js`; the server's fake answer for an unknown email names it too |
| `8030849` | **Category limits**: a monthly limit per spending category, on the Budget card and in Settings → Budget split (v126) |
| `790f95b` | After saving spending under a limited category, the Add screen says what is left of that month's limit (v127) |
| `1018bd7` | Saves reconnect when iOS closes the backgrounded database (`begin()` in `db.js`); backup reminder every 7 days, "Later" 3 days (v127) |
| `f0d154c` | A reconnect reopens the database the first call named, never the default (test pages clear their stores); `clearAll` rejects on abort; VersionError reads as "close and reopen"; `test.html` 31 (v128) |
| `896dee6` | Row meta lines in Fira Sans; figures inside them (`.row__figure`) stay Fira Code; ring caption in the UI face (v129) |
| `315bc29` | Sync: baseline from what was sent and received (a mid-sync save was filed as synced), skip our own echo, edits stamped when made via `onWrite` + `stampEdits` (v130) |
| `4b02790` | Sync pushes in batches of 500 under the server's 2,000 cap; Delete sync account button (v131). Sync step 6 done |
| `e64a28f` | Limits dialog "No limit" placeholder in the UI face (v132) |
| `bb6c255` | Edit dialog uses the app's calendar, not `<input type=date>`; calendar opens upward inside a dialog when it would be clipped (v133) |
| `bd1e01e` | 44px targets; editor Delete far left (a `.dialog__actions button` margin rule had overridden it); Undo for 8 s after a delete via `restoreTransactions` (v134) |
| `38f822e` | Peach primary #CF9F94 with a 1px `--color-primary-edge` #A26A5B at 3:1; the owner asked for pink, so a cocoa fill was tried and reverted (v135) |
| `60fb33e` | Every dialog named by its title (`appendNamed` in `dialog.js`); reorder arrows 44px, account name basis 6rem so rows stay on one line (v136) |
| `af9eaf8` | Backup card one line after Later; ring steps apart; budget edits live in Settings (v137) |
| `d4ce8ba` | Amounts can open shown; one row per transfer; Settings in five pages (v138) |
| `11ad71f` | Ring steps hold 3:1 per tone; Other thinner (v139) |
| `662966b` | Title-bar eye mixed state (v140) |
| `8a6689d` | Shorter Settings → Budget copy; fund list above its form (v141) |
| `9f7e22d` | Backup reminder one line until first backup; rail names 13px, Privacy page (v142) |
| `285f15f` | 16px side gutter on every screen (v143) |
| `054fc3e` | Account warning on top of Add (v144); Rose Delete contrast, 44px seg buttons (v145) |
| `3b898b5` | Recurring payments use the local date, not UTC (v146) |
| `50c4408` | Recurring rows and stamps in one transaction; error if it fails (v147) |
| `94a9899` | Agent skills setup: `CLAUDE.md`, `docs/agents/` (GitHub issues, triage labels) |

`680afd6`–`ecff77b` came from a separate cloud session on 1 October. They were
pulled in and audited, not written here.

Outside this repo: **`sandylatte/sandylatte.github.io`** was created (`b2d4ad5`)
to serve `https://sandylatte.github.io/.well-known/assetlinks.json` from the
domain root, with `.nojekyll`. It returns 200 `application/json`. The file is
the template from `twa/` with `package_name` and the fingerprint still
`REPLACE_WITH_…`; PWABuilder produces the finished file when the owner makes
the signing key, and it replaces this one wholesale.

## The planner import

`planner.js` reads a hand-kept "FINANCIAL PLANNER" workbook. The old parser
required headings exactly `Date, Category, Amount, Note` side by side and tabs
named like `2026_SEPT`; any rearranging broke it. Now:

- **A table is any heading row** naming a category-like column and an
  amount-like one (`ROLE_WORDS`, English and Indonesian, matched on the
  heading's first or last word). Date, Note, a description and a Type column
  are optional. Unrecognised headings (`Percent`, `Paid?`) sit inside a table
  without breaking it. A blank heading cell or a repeated role splits two
  tables side by side; a heading row containing a number is never a heading.
- **Bucket** comes from the nearest heading above a table within its columns
  (`Fixed`/`Tetap`, `Flexible`/`Variable`), or a per-row Type column. When no
  table in a sheet has a label, the old positional rule stands: first fixed,
  second flexible.
- **Skipped on purpose:** tables under a `Savings`/`Tabungan` heading, `Total`
  lines, and the dashboard's own **per-category summary** — an undated table
  whose categories all appear in the dated ones. The old parser missed that
  summary by accident; the new one would have imported it and **counted every
  expense twice** until it was taught to recognise it.
- **Month** comes from the tab name in any spelling, else a title cell in the
  top six rows, else the most common month in the rows' own dates (and then
  nothing is refiled). A tab naming a month without a year borrows the year
  most other tabs name.
- **Cells are read as values** (`raw: true` in `xlsx-io.js`), not display text.
  A `#,##0` format would otherwise round 10.50 to "11", and `d-mmm` would drop
  the year. Dates therefore usually arrive as Excel serials.
- **Amounts are rupiah.** A run of three-digit groups is thousands whichever
  mark separates them; with both present, the last mark is the decimal point.

**The regression check that matters:** the real workbook must import exactly as
the old parser did. Run the old parser (`git show ad33900:planner.js`, fed
display text) and the new one (fed raw values) over
`~/Documents/docs/keuangan/FINANCIAL PLANNER (DRAFT).xlsx` and compare rows, categories and
problems. As of `5f6b236` they are identical: 14 rows across 2026-09 and
2026-10, 4 categories, 4 refile notes. The workbook stays out of git.

The partner's **revised** workbook — the one that prompted all this — was never
received. The parser has only been proven on the old file and on synthetic
layouts in `test/planner.test.js`.

## Category limits (v126)

"Food: Rp 2.000.000 a month", watched on the Summary's Budget card. A limit
is a line to stay under. **It allocates nothing**: the fixed / flexible /
savings figures still come from income and a limit never moves them.

- **Stored** as one setting, `category-limits`: category → month → cents,
  `null` meaning "no limit from this month". It rides in the backup's settings
  sheet and syncs like `month-budgets`.
- **A limit runs from the month it was set until a later month sets its
  own** (`limitFor` in `budget.js`). So lowering Food in November leaves
  October judged by October's limit: the same reason month plans exist. The
  cost: a one-off month (December's bigger food budget) carries into January
  until January is set back. The other model, a standing limit plus per-month
  overrides, handles one-offs in one edit but rewrites past months whenever the
  standing limit changes. Chosen for the owner's earlier complaint; not asked.
- `setLimit` writes only real changes: an entry that repeats what the months
  before already say is not stored, and a category with no entries left is
  dropped. The editor compares each field with the stored value and skips
  untouched ones, so saving the dialog unchanged writes nothing.
- **Shown** in the Month view only, below the Budget card's note: the same
  dials as the buckets, in the user's category order. Spent is counted by
  `spendingBreakdown`, so it always agrees with the chart's legend. A zero limit
  reads "no spending planned" and fills red at the first rupiah. The figures
  are inside the Budget card's `inScope('budget')`, so the card's eye governs
  them.
- **Set** in one dialog (`limitsDialog` in `dialog.js`) listing every
  spending category, from the card's Category limits chip (month on screen) or
  Settings → Budget split → Set limits from this month (calendar month). A
  limit on a since-deleted category is still listed, so it can be cleared. An
  empty field is "no limit".
- **On the Add screen (v127).** After saving spending in a category with a
  limit that month, the line under Save says "Saved. Rp 893.000 left of this
  month's Food & Drinks limit." (or "… over …", the over part red). It uses
  the row's own month, not today's: a November row names "the Food & Drinks
  limit for November 2026", and a month with no limit says plain "Saved.".
  `lastSaved` and `paintSaved()` in `app.js` redraw it on every refresh, so it
  follows the eye and any later edit; `addWarning()` clears it, so an error
  is never painted over by an old "Saved.".
- **Not built:** limits in the Year view (summing monthly limits needs a rule
  for months not yet started, and nobody asked).

Verified in the agent pane at 375×812: set three limits through the real
dialog; the card's figures matched an independent sum over the raw rows
(Food 50% of Rp 2.000.000, Rp 993.000 left; Transportation 138%, Rp 191.000
over; Shopping zero, Rp 380.000 over); a November edit left October intact and
carried into December; Year view and September showed no limits; Settings
search "limit" lands on the Budget page; dismissing saved nothing. The pane's
limits were removed afterwards. **Not seen on a phone.**

## Argon2id (v126)

`argon2.js` is Argon2id (RFC 9106, v0x13) and BLAKE2b in plain JS, about 340
lines, no dependency. Chosen over a vendored WASM build because an opaque
blob does not suit a privacy app whose argument is "read the code", and
because downloading one needed the owner's say-so. Correctness is not taken on
trust: `test/argon2.test.js` pins the RFC 9106 vector and four OpenSSL 3.5.4
answers (`openssl kdf ... ARGON2ID`), one at the shipped parameters, and
during the build 150 random cases (1–4 lanes, 1–4 passes, odd tag lengths,
secret and associated data) all matched OpenSSL. BLAKE2b matched `b2sum` on
91 cases.

- `KDFS['argon2id-19mib-t2']` = 19 MiB, two passes, one lane: OWASP's floor
  for Argon2id. It is `CURRENT_KDF`. PBKDF2-600k stays in `KDFS` so an
  identity made under it still opens, and a password change moves it on.
- **About 0.3 s per derivation on this desktop**, in node and in Chromium
  alike, against 0.06 s for native PBKDF2. It runs on the main thread. A phone
  is slower and has not been measured; if the unlock freeze shows, move it
  into a Worker (the `ponytail:` note in `argon2.js`).
- **The server's made-up identity for an unknown email must name the current
  KDF** (`FAKE_KDF` in `server/store.py`), or a pbkdf2 answer for fake
  accounts beside an argon2id one for real ones says which emails exist.
  `test/vault.test.js` reads `store.py` and fails if they differ.

## Privacy masking (v115–v116)

**Every displayed amount goes through `formatIDR` / `formatAmount` in
`app.js`, which are wrappers.** The real formatters are imported as
`plainIDR` / `plainAmount` from `money.js`. The wrappers format the real value
first (so a corrupt amount still throws exactly as before), then return
`Rp •••••` unless `state.reveal` is true. A row keeps its `+`/`-`; a balance
does not. **Anything new that displays money must use the wrappers**, or it
leaks while hidden. `plainIDR` is used only where the user is typing the
figure: the month-plan dialog's live line and the account-clash dialog.

- `state.reveal` starts `false`, is **never persisted**, and is reset to false
  on `visibilitychange` → hidden. Toggling calls `refresh()` to re-render.
- One `.privacy-toggle` button per `<h1>` (four), all painted together by
  `paintPrivacy()`. Icons are `#i-eye` (showing) and `#i-eye-closed` (hidden).
- **Muted dots** come from `dimMasks()` plus a `MutationObserver` on `body`:
  any text node containing the mask is split and the dots wrapped in
  `span.mask`. Inside an SVG it must be a `tspan` — an HTML span is not drawn
  there, which made the donut's masked total read as a bare "Rp".
- **Not masked, on purpose:** inputs (the edit dialog shows the real amount),
  pie slice sizes and percentages, budget bar lengths, category names. It hides
  figures from someone glancing at the screen; it is not an app lock.
- Exports and backups are unaffected.

Verified in headless Chromium: a full DOM walk (text, `aria-label`, `title`,
input values) finds no digit groups while hidden, on all four views.

## v117–v120

**Motion.** All four views take the same `view-in` slide and nothing else on
arrival. `compose()` in `app.js` restarts `is-entering`; it runs on arrival
and on a month or period change (never on a save). A Settings page picked
from the rail gets `is-opening` for one `page-in`, set only by a pick and
removed on `animationend`/`animationcancel` — **never key an animation on
`.setting:not([hidden])`**: that replays whenever the Settings view itself
appears and stacks inside the view slide, which was the reported glitch.

**Spending ring** (owner picked option 2 of 3): one hue from
`--color-active`, top four categories plus one grey Other (`chartSlices` in
`rollup.js`). Category colours no longer appear on the ring. Slices are
dashes on one stroked circle (`pathLength="100"`), parted by gaps, no
outlines, no on-ring percentages. The legend lost its background bars and
`--color-bar` is gone from both tones.

**Budget card** (owner picked option C of 3): `.dials`, one row per bucket,
a dial for used and the left/over amount as the big figure. In the peach
tone the normal dial (`--color-active`) and the over dial
(`--color-destructive`) are close in colour; the red figure and "over" carry
the difference there.

**Sample data** is six months ending on the month in view (like before, the
current month's rows run to the 28th, so some are future-dated), seeded so
each month is deterministic, with a fourth account, Bank Jago.

**List.** Category and account filters (`filterRows` in `rollup.js`) narrow
the period or the search. The title-bar net is now `rowsNet` of exactly what
is listed — this reverses the v116 decision below, at the owner's request.
The Add title bar still shows the calendar month's net.

**Finer hide toggles.** `state.reveal` is the master (every title bar's eye).
`state.sections` holds one override per section (`list`, `balance`,
`spending`, `budget`, `funds`, `balances`), `null` meaning "follow the
master"; tapping the master resets them all. Rendering wraps each section in
`inScope(scope, paint)` and `formatIDR` / `formatAmount` read the ambient
scope, so **a new figure inside a section must be formatted inside that
section's `inScope`**, or it follows the master instead of its section's eye.

**PIN** (`pin.js`, tested). Optional, four digits, PBKDF2 hash plus salt in
**localStorage** (`clengan-pin`), lockout state in `clengan-pin-lock` (five
free tries, then 30 s doubling to 30 min). Deliberately not in the settings
store, so sync would never upload it and backups never carry it. Frequency:
every reveal (default), once until the app is left, or at most every X
minutes (1–240). "Forgot the PIN?" removes it after an hour; the right PIN or
"Keep the PIN" cancels. It is a privacy screen: exports still carry every
figure.

Verified in the agent pane at 375×812: a DOM walk with everything hidden
finds no digit groups on any view; every PIN path (set, mismatch, wrong
tries, lockout refusing the right PIN, expiry, each frequency, change,
forgot, keep, remove) was driven through the real dialogs. **Screenshots
work in the pane now, but not of an open `<dialog>`** (top layer), so dialog
layout was checked by measurement only.

## v121–v122

**Buttons.** A `<button>` with no class renders as the browser's grey box,
and five did: Remove sample data, Copy diagnostics, Sync's Create account
and Sign out, and the in-row `.ghost` actions (Edit on a month plan, Delete
on a recurring rule), which had a class but no rule. Now there are two
styles: `button.secondary`, the second action on a page (primary's size and
shape, the dialogs' Cancel look), and `button.ghost`, a word inside a list
row. **Every button takes one of primary, secondary, ghost, chip or a
component class.** In the pane, a filter on `getComputedStyle(b).borderStyle
=== 'outset'` over every button finds any that slipped through; it found
none after the fix.

**Primary buttons had no font or radius since `ee3094e` (6 Sep).** That
commit split `button.primary` out of `input, select, button.primary` to keep
44px when fields went to 40px, and dropped `font: inherit` and the radius
with it, so every primary button ("Save", "Load sample data") rendered in
Arial 13.3px with square corners for a month. v121 restores DESIGN.md's
spec: Fira Sans 13px, weight 600, `--radius-md`. If a primary button ever
looks wrong again, check that rule first — buttons inherit neither font nor
radius.

**DESIGN.md now matches the stylesheet** where it had drifted: the rounded
scale is xs 3 / sm 8 / md 12 / lg 16 / xl 20 / pill 999px (it said
2 / 6 / 8 / 12); text and amount fields are `rounded.sm`, 40px and 60px (it
said md, 44 and 64); the amount field is Fira Sans 300 with
`inputmode="numeric"`; tab items are 48px (it said 56); `body` clears the
tab bar with `calc(58px + env(safe-area-inset-bottom))` (it said 88px).
The impeccable design hook checks literal radii against that scale, which
is why `pill` was added rather than waived.

## The UI as of v116

**Title bars** (List changed in v120, see above). Add and List show **this calendar month's net** (income minus
spending since the 1st, transfers excluded), labelled with the month: `Oct
+Rp …`. `renderHeadNet()` writes both. It is always the *calendar* month, never
the month a picker is on. This replaced the all-time balance on Add and the
listed-rows total on List — **the List no longer shows a total for a search or
a year**; the owner was told and has not asked for it back.

**Summary order:** Balance, Net, Income / Spent first, then Spending by
category, Budget, Funds, trend, Balances. The Net label is `netLabel()`: "Net
this month", "Net in Sep 2026", "Net this year", "Net in 2025".

**Spending chart** is a ring (`R = 46`, `HOLE = 28`): the hole shows "Spent in
Oct" and the total in compact Indonesian form (`compactIDR`, "Rp 6,9 jt")
because the exact figure overflows the hole. Slices of 7% or more carry their
percent with a halo (`paint-order: stroke`); the legend rows carry a share
column (`sharePercent`, "<1%" for slivers). SVG `font-size` is set as an
attribute in viewBox units, deliberately not in `styles.css`, so it stays out
of the type ramp check. The filters are `.filters--compact` pills with
visually-hidden labels; the old "Rp X across 2026-10." scope line is gone.

**`state.month` starts from local time** (`toISO(new Date())`). It used
`toISOString()`, which is UTC and opened the previous month in Jakarta until
07:00 on the 1st.

## The UI as of v114

**Settings** (`settings.js`). Each section is a `<section class="setting"
data-short="…">` with a `.setting__head` holding its icon, `<h2>` and state
line. The rail on the right is built from those sections at load, so **adding a
setting is adding a section** — nothing else to register. `data-short` is the
one-word rail label on a phone; the `<h2>` is the label from 640px. A section
marked `setting--off` (Sync) is left out of the rail. Only one section is
visible at a time (`hidden` on the rest); the last one opened is kept in
`localStorage` under `clengan-setting`. The search reads each section's
`textContent` plus placeholders, `aria-label`s and its `data-short`, dims rail
items that do not match (never removes them), opens the first match, and
outlines the smallest matching elements on the page with `.is-hit`.

**Dropdowns** (`picker.js`). `enhanceAllSelects()` wraps every `<select>` in
`.pick` and draws a button and a list over it, and a MutationObserver does the
same for any select added later (the edit dialog builds three). **The real
`<select>` stays and is the source of truth**: keep reading `.value`, keep
listening for `change`, keep rebuilding `<option>`s — the button follows. Its
`value`/`selectedIndex` setters are patched per element so a programmatic set
updates the button; form `reset`, option changes and `disabled`/`hidden` are
observed. It is invisible but not `display:none`, so a `required` select still
blocks a submit and shows its bubble. A list with no room below opens upward
(`is-up`).

**Month fields** are `attachMonthPicker()` in `picker.js`: a button, a hidden
`<input>` holding `YYYY-MM` that fires `change`, and a `.calendar` popup with
twelve months. `list-month` and `summary-month` share `state.month` and are
kept in step through `monthPickers`; `plan-month` opens the month-plan editor.

**List range** is `state.listPeriod` (`month` / `year` / `all`), separate from
the Summary's `state.filter.period`. The two segmented controls are scoped by
`#list-period` and `#summary-period`; a bare `.seg__button` selector would
bind both.

**Month plans** are edited by one function, `editMonthPlan(month)`, from the
Summary's Budget card and from Settings → Budget split, which lists every
month in `month-budgets`. The Summary's **Default split** chip calls
`settingsNav.select('split')`.

**The Done key.** `app.js` gives every text-like `<input>` `enterkeyhint="done"`
(at load and on focus, so dialog fields get it too). On a coarse pointer, Enter
in such a field blurs it and does nothing else; a handler that already called
`preventDefault` (the prompt dialog's own field) wins. Enter on a desktop
still submits.

## Traps. Read these before touching anything

- **iPhone Safari drops the storage connection (v153).** It surfaces as
  "Connection to Indexed Database server lost". `begin` in db.js retries the
  open and readonly transactions once, and only `addFlow`/`addTransfer` replay a
  write (`addRows`: same ids, `add()`, a ConstraintError on replay means it
  already landed). Never replay any other readwrite transaction: a lost
  connection can lose the acknowledgement of a commit that did land. A
  `ConnectionLost` error's message replaces the screen's own "nothing changed"
  wording on Add and List (`saveFailure` in app.js). Known side effect: when a
  commit lands but its acknowledgement is lost, sync's edit stamp
  (`watchEdits`) is taken at the next write or sync instead, so the row can
  look slightly newer in a two-device conflict. Accepted; no data is lost.

These have each cost real debugging time. They are not hypothetical.

**Never break code on purpose with `test.html` open on the real origin.**
Proving the reconnect test could fail, a deliberately broken `db.js` reopened
the default `moneytrack` database and the test page's clears wiped the pane's
236 sample rows. The dbName pin now prevents that path; break things in node
tests or a private window, never against a database someone uses.

**Every transaction goes through `begin()` in `db.js`.** iOS Safari closes a
backgrounded web app's IndexedDB connection, sometimes without a close event;
the old memoised connection then failed every save with "The database
connection is closing" until a restart. `begin()` reopens and retries once,
and only when `database.transaction()` itself throws `InvalidStateError` —
then nothing was read or written. Never retry after a transaction has started:
part of a write may have run. Do not call `database.transaction()` directly.

**`DB_NAME` is `'moneytrack'` and must never change.** The app was renamed to
Clengan; the database was not. That string is the key to every transaction on
every device that has ever installed this. Renaming it does not migrate
anything — the ledger is simply no longer found. Same for the
`moneytrack-theme` localStorage key.

**Bump `CACHE` in `sw.js` on any change to a file in `SHELL`.** Still true with
auto-reload. The worker is cache-first and only evicts caches whose name
differs; auto-reload only fires when a *new* worker takes over, and a worker is
only new if `sw.js` changed. Skip the bump and nothing reloads, ever. **And
add the new version to the top of `changelog.js`** (date and plain-language
notes): Settings → App version shows it, and `test/changelog.test.js` fails
until it is there.

**Auto-reload (`d480882`) only helps from v113 on.** Any device still on v112
or older runs code without it and needs one manual **Settings → App version →
Fetch the latest version**. When someone says a fix "isn't there", ask for the
version on that tile before debugging — twice this cycle a reported bug (the
date picker, the per-month budget) was already fixed and the device was simply
a version behind.

**Unregister the service worker before every check during development.** A
`CACHE` bump alone is not enough. The worker re-registers on reload and will
serve you the shell from before your edit, and the suite will pass against code
that is no longer on disk. `test.html` imports `db.js` through the worker, so a
stale cache makes new db functions look missing. When a result surprises you,
check the schema version or the file bytes directly rather than trusting the
score.

**GitHub Pages needs the repo public.** On 1 October `clengan` was switched to
private and the site went 404 for four days, because Pages on a private repo
needs a paid plan. It was made public again on 5 October, after auditing the
new commits for personal data, and Pages was re-enabled by API (it does not
come back on by itself). Changing visibility is the owner's call; if it goes
private again, the site goes down with it.

**Accounts are keyed by `id`, not name, since v8.** Anything that deletes or
looks up an account by name must resolve it first (`findAccount`,
`db.deleteAccount`). The Settings delete passed the name straight to
`store.delete` and silently did nothing from v8 until `7fabf67`.

**`node --test test/` silently runs nothing useful.** It reports 1 test, 1 fail.
Use bare `node --test` from the repo root.

**`node --check app.js` passes code the browser rejects.** It exited 0 on an
`app.js` with two `const total` in one function, which would have stopped
the whole app loading. Parse it as the module it is instead:
`node --experimental-vm-modules -e "new (require('vm').SourceTextModule)(require('fs').readFileSync('app.js','utf8'))"`
throws on that. Loading the page and reading the console is the real check.

**`DESIGN.md` is machine-checked.** `test/tokens.test.js` asserts every
`font-size` in `styles.css` appears in the DESIGN.md ramp. A new size fails the
suite until the doc moves with it. This is a feature; do not add an exception.

**The agent browser pane: what works and what does not.** Page loads from
`localhost:8124` work, and so do `test.html` and driving the app with
`javascript_tool` — this session's checks of the calendar, saving, sample
removal, account delete and auto-reload were all run there. What fails is a
page's `fetch` **GET** to a *different* local port (POST gets through), so the
sync pull path still cannot be verified there; `server/test_integration.mjs`
covers it from node. Screenshots come back black (the pane runs hidden), so
check state with `javascript_tool` or `read_page`, never by looking.
(v126: screenshots worked, but at 375×812 the screenshot is scaled, so a
click by page coordinates lands somewhere else. One landed on a dialog's
backdrop and dismissed it. Click by `ref`.) The pane's synthetic **Backspace
and Escape fire `keydown` but do nothing by default**: no character is
deleted, even in a bare `<input>`, and no dialog closes. Clear a field by
setting its value and dispatching `input`; close a dialog with its button.

**A new script file must go in `SHELL`.** `test/` has a check that every file
the page loads is listed; it caught `picker.js` missing. Without it the app
breaks offline.

**`test.html` refuses to run while a service worker controls it.** It reports
"Not run" rather than a score. Unregister first (or Settings → App version →
Fetch the latest version), then reload it.

**Testing auto-reload** needs a version that actually changes. Load the app
(controlled), change `CACHE` on disk to a throwaway name, call
`registration.update()` from the page, and check the page navigated and the
App version tile names the throwaway. Put `CACHE` back before committing.

**Sync uploads the whole `settings` store, except `DEVICE_SETTINGS`.** That
set in `sync.js` holds `last-backup` and `backup-snooze`: they are left out of
the snapshot (so never pushed or tombstoned) and skipped if one ever arrives.
**A new setting that describes the device rather than the ledger must join
that set**, or it syncs. Preferences kept per device in `localStorage` (theme,
PIN, last Settings page) never reach the store at all.

**Never point `test.html` at the real database.** It uses `moneytrack-test`.
`migration-test.html` uses its own throwaway name and deletes it afterwards.

**Git identity is not set globally on this machine.** `clengan` and
`sandylatte.github.io` each have it in their local config. A new repo will
refuse to commit until it is set there too.

## Running and testing

```bash
python3 serve.py 8124              # dev server, sends no-store
node --test                        # 357 pure-logic tests (about 3 s: some run real Argon2id)
python3 server/test_server.py      # 34 HTTP tests for the sync backend
node server/test_integration.mjs   # 14 end-to-end, spawns the server itself
```

Two suites need a browser, and both need the service worker unregistered first:

```
http://localhost:8124/test.html            # 30, the IndexedDB layer
http://localhost:8124/migration-test.html  # 17, the v7 → v8 migration
```

Run for v127: `node --test` 357/357 after the last edit. The reconnect was
driven in the pane against 236 stored rows: a forced `close()` (no close
event, as on iOS) then a save, and a simulated versionchange then a save; both
landed and every row read back. The weekly reminder is covered by
`test/backup.test.js`; the 3-day snooze has no test. Before that, the limit line: the Add screen driven in the pane at
375×812 (under, over, income, an error surviving the eye, a September row
with no limit, a November row on October's carried limit; the figures matched
an independent sum). No unit test: the line is display over `limitTotals`,
which is tested.

Run for v126: `node --test` 357/357, `test.html` 30/30,
`server/test_server.py` 34/34 and `server/test_integration.mjs` 14/14, all
after the last edit. `migration-test.html` was not touched and not re-run.

Run in v117–v122: `node --test` at 337/337 after every commit
(12 tests added: `chartSlices`, `filterRows`, `rowsNet`, `pin.js`, sample
coverage), and `test.html` at 30/30 before the push. Before that,
v115–v116 added no tests (display-only) and re-ran `node --test` at 325/325. The two server
suites and `migration-test.html` were not touched and not re-run. The v114 UI
was checked in the agent pane at desktop width and at 375×812 with a touch
emulation: every Settings page fits its column with no horizontal scroll, the
rail fits without scrolling, dropdowns open inside the edit dialog unclipped,
and a simulated Enter on a touch screen closes the field without saving.

`python3 server/app.py` runs the sync backend. Stdlib only — no pip, no venv.

## What is not done

**From the 2026-11-04 critiques:** the gutter went to 16px in v143. The 2026-11-10 critique items are listed under "Next". Sync and the Play Store are on hold by the owner's
word.

**The planner import test is skipped** — the owner said it is not needed.

**Every device needs one manual update to v113.** See the auto-reload trap.
From v113 on, v114 arrives by itself.

**Not yet seen on a real phone:** v142–v147 (checked only in the pane at 390×844, both tones), the v127 reconnect after the app really sits in the background (simulated on the live site in the pane with a forced `close()`: saved), v129–v136's look on the iPhone itself, and Argon2id's
unlock time. The v126–v132 checklist (limits, Add line, weekly reminder, fonts) was driven on the live site at 390×844 in the pane and passed (sync is hidden, so no one meets the second yet). Before that, everything in v117–v122 (the slides on Add and
List, the new ring and budget card, the filters, the section eyes, the PIN
dialog and its number pad, and the restyled buttons — the Save button on Add
now looks different from what the owner is used to). Also the v114 Settings rail, the dropdowns, the
Done key, and everything in v115–v116 (the eye, masked dots, the ring chart,
the title-bar net). v115–v116 were checked only in headless Chromium at
375×812. The keyboard's return-key label comes from the platform; Android
Chrome and iOS Safari both honour `enterkeyhint`, but only a real device shows
what it actually says. Animations were only partly watched: the pane renders
screenshots now, but a frame caught mid-slide is all it shows of motion.

**Sync needs a host before it can be switched on.** All six build steps are
done (see ARCHITECTURE-SYNC.md). Last-write-wins is still **lossy** by design:
two devices editing the same record offline keep the later edit, now by when
it was made rather than when it synced. A CRDT if it ever becomes shared.

**Play Store, when the owner resumes it.** Run PWABuilder against
`https://sandylatte.github.io/clengan/`, keep and back up the signing key, and
replace `.well-known/assetlinks.json` in `sandylatte.github.io` with the file
PWABuilder produces. `privacy.html` still has a blank contact line, left
deliberately rather than filling in an address nobody agreed to publish. See
[twa/README.md](twa/README.md).

## Open questions, for the owner

**Should sync ship at all?** It was built because it was asked for, but the
honest position from the design doc still stands: local-only is a *stronger*
privacy guarantee than end-to-end encryption, because E2E asks users to trust
that the operator will not ship a malicious client build, and local-only asks
them to trust nothing. Running a server also means holding other people's
financial metadata, a privacy policy that covers it, GDPR obligations, and a
deletion path. None of that exists yet.

**If it ships, where does it run, and who pays?** There is no hosting, no
domain, no TLS, and no backup of the blob table — losing that table loses every
user's ledger, encrypted or not.

**Public or private repo?** Public is what keeps the site up for free. If the
private switch on 1 October was deliberate, the alternatives are GitHub Pro or
hosting elsewhere.

**The Sync tile's UI direction was never chosen.** Moot while it is hidden.
Three were offered; only the recovery-code presentation differs (~40 lines).

**The Settings tile transition** was reworked once and not re-judged on real
hardware. Same for the type ramp. Both were verified at 375×812 in a pane that
cannot render animation.

## Things that are not mine to do

Recorded so the next session does not quietly cross them.

- Store packaging, developer accounts, signing keys, payments. These belong to
  the owner and must not pass through a machine they do not control.
- Repository visibility. It was changed on 5 October only on the owner's
  explicit instruction, after an audit of everything committed since the last
  one.
- The C2 logo mark is not to be redrawn. Icons may be rescaled — that is how the
  maskable variants were made — but the three bars stay as they are.
- `FINANCIAL PLANNER (DRAFT).xlsx` is real personal financial data. `.gitignore`
  blocks `*PLANNER*.xlsx` and `planner-fixture.xlsx`. History was audited before
  the repo was first made public and again before it was made public on
  5 October; nothing but code and tests has ever been committed. Keep it that
  way — the planner tests use invented figures, and so should any new ones.
- `server/*.db` is gitignored. It would hold other people's ciphertext and live
  session tokens and is never a repo artifact.
