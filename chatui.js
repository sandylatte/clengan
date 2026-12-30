// The Chat tab, and its key in Settings.
//
// Kept out of app.js for the reason syncui.js is: it can fail for reasons
// outside the device (no signal, a refused key, a spent limit) and every one
// of those has to become a sentence on screen that leaves the message intact.
// The rules for what a reply may turn into are in chat.js.

import * as db from './db.js';
import { applyReply, chatRequest, isReady, maybeRecorded, readReply } from './chat.js';
import { CHAT_DRAFTS_KEY, readSetting } from './prefs.js';
import { confirmDialog } from './dialog.js';

const $ = (id) => document.getElementById(id);

// -- the key and the AI ------------------------------------------------------

const KEY = 'clengan-ai-key';
const readKey = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

// Plain fetch rather than Anthropic's library: this is one request, and the
// library would be downloaded by everyone for a feature that starts off.
// The version is the one test/chat-eval.mjs ran against.
async function api(path, { key, body }) {
  let response;
  try {
    response = await fetch(`https://api.anthropic.com/v1/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        'content-type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2026-10-21',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: body && JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(45_000),
    });
  } catch (error) {
    throw new Error(error.name === 'TimeoutError' ? 'The AI took too long to answer.' : 'No connection to the AI.');
  }
  const payload = await response.json().catch(() => null);
  if (response.ok && payload) return payload;
  const reason = payload?.error?.message ?? '';
  if (response.status === 401 || response.status === 403) throw new Error('Your AI key was not accepted. Check it in Settings.');
  if (/credit balance|usage limit/i.test(reason)) throw new Error('Your AI credit or monthly limit has run out.');
  if (response.status === 429 || response.status >= 500) throw new Error('The AI is busy. Try again in a minute.');
  throw new Error(`The AI could not answer (${response.status}). ${reason}`.trim());
}

// -- photos ------------------------------------------------------------------

// Redrawn at a size the AI reads in full. That also leaves behind whatever the
// camera wrote into the file, such as where it was taken.
const LONG_EDGE = 2000;
async function readPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, LONG_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const shown = canvas.toDataURL('image/jpeg', 0.85);
    return { mediaType: 'image/jpeg', data: shown.slice(shown.indexOf(',') + 1), shown };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// -- the screen --------------------------------------------------------------

const icon = (path) => `<svg class="tile__icon" viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
const TICK = icon('<path d="M20 6 9 17l-5-5"/>');
const PENCIL = icon('<path d="M21.2 5.8a2.82 2.82 0 0 0-4-4L3.5 15.5 2 22l6.5-1.5ZM15 4l5 5"/>');
const NEXT = icon('<path d="m9 18 6-6-6-6"/>');
const CROSS = icon('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>');

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

/**
 * `app` is what app.js lends it:
 *   data()          -> { accounts, categories, txns, defaultAccount }, names in order
 *   today()         -> 'YYYY-MM-DD' by the phone's clock
 *   plain(cents)    -> an amount as text; masked(cents) -> the same, behind the eye
 *   dayName(iso)    -> how a date reads in a line
 *   edit(draft)     -> open a draft in the form
 *   saved(draft)    -> after a draft's rows are written; refreshes the app
 *   failure(error)  -> the sentence for a save that failed
 *   spoke()         -> chat's line now says something else
 *   changed(active) -> show or hide the Chat tab
 */
export async function initChat(app) {
  let drafts = await readSetting(db.getSetting, CHAT_DRAFTS_KEY).catch(() => []);
  // Drafts made since the app opened show their amounts; older ones follow the
  // eye, so opening the app shows nobody a figure it would otherwise hide.
  const fresh = new Set();
  // Draft id -> its receipt. In memory only, and gone with its last draft.
  const photos = new Map();
  let photo = null;
  let busy = false;
  let lastAction = null;

  const status = $('chat-status');
  const say = (message, className = '') => { app.spoke(); status.className = className; status.textContent = message; };
  const warn = (message) => say(message, 'budget-note__warning');

  async function keep(next) {
    drafts = next;
    for (const id of photos.keys()) if (!drafts.some((d) => d.id === id)) photos.delete(id);
    paint();
    try {
      await db.putSetting(CHAT_DRAFTS_KEY, drafts);
    } catch (error) {
      warn(`${error.message} Save these drafts before closing the app.`);
    }
  }

  function row(draft, { accounts, txns }, spotlight) {
    const show = fresh.has(draft.id) ? app.plain : app.masked;
    const guess = (field, text) => (draft.guess.includes(field) ? el('span', 'chat__guess', `${text} (guess)`) : text);
    const item = el('li', spotlight ? 'card chat__spotlight' : 'chat__draft');

    const open = el('button', 'chat__open');
    open.type = 'button';
    const line = el('span', 'chat__line');
    const sign = { expense: 'out', income: 'in', transfer: 'move' }[draft.kind];
    const amount = el('span', `amount amount--${sign}`);
    const cents = (draft.amount ?? 0) * 100;
    amount.append(draft.amount === null ? 'Amount?' : guess('amount', show(draft.kind === 'expense' ? -cents : cents, draft.kind)));
    line.append(el('span', 'row__title', draft.name || draft.category || 'No name'));
    const account = (name) => (accounts.includes(name) ? name : 'Which account?');
    const transfer = draft.kind === 'transfer';
    const fields = [[transfer ? 'From' : 'Account', guess('account', account(draft.account))]];
    if (transfer) fields.push(['To', account(draft.to_account)]);
    else fields.push(['Category', draft.category || 'No category']);
    if (draft.kind === 'expense') fields.push(['Type', draft.type === 'fixed' ? 'Fixed' : 'Flexible']);
    fields.push(['Date', app.dayName(draft.date)]);

    if (spotlight) {
      line.insertAdjacentHTML('beforeend', PENCIL);
      const facts = el('span', 'chat__facts');
      for (const [label, value] of fields) {
        const fact = el('span', 'chat__fact');
        const detail = el('span');
        detail.append(value);
        fact.append(el('span', '', label), detail);
        facts.append(fact);
      }
      open.append(line, amount, facts);
    } else {
      line.append(amount);
      const meta = el('span', 'row__meta');
      fields.forEach(([, value], i) => {
        if (i) meta.append(transfer && i === 1 ? ' → ' : ' · ');
        meta.append(value);
      });
      open.append(line, meta);
      open.insertAdjacentHTML('beforeend', NEXT);
    }
    if (maybeRecorded(draft, txns, drafts)) open.append(el('span', 'chat__twice', 'Maybe already recorded'));
    open.addEventListener('click', () => app.edit(draft));

    item.append(open);
    if (!spotlight) return item;

    const button = (className, html, label, act) => {
      const node = el('button', className);
      node.type = 'button';
      node.innerHTML = html;
      node.append(label);
      node.setAttribute('aria-label', `${label} ${draft.name}`);
      node.addEventListener('click', (event) => {
        // A double tap can land on the next draft as it moves into this spot.
        if (lastAction?.label === label && event.timeStamp - lastAction.time < 450) return;
        lastAction = { label, time: event.timeStamp };
        act();
      });
      return node;
    };
    const save = button('primary chat__save', TICK, 'Save', async () => {
      save.disabled = true;
      await saveDraft(draft);
      save.disabled = false;
    });
    save.disabled = !isReady(draft, accounts);
    const actions = el('div', 'chat__actions');
    actions.append(button('ghost chat__drop', CROSS, 'Discard', () => discard(draft)), save);
    item.append(actions);
    return item;
  }

  function paint() {
    const data = app.data();
    const on = Boolean(readKey());
    const hasAccount = data.accounts.length > 0;
    $('chat-setup').hidden = hasAccount;
    $('chat-account-notice').hidden = hasAccount;
    $('chat-form').hidden = !on || !hasAccount;
    const count = drafts.length;
    $('chat-count').textContent = count ? `${count} unsaved` : '';
    $('chat-badge').hidden = !count;
    $('chat-badge').textContent = count > 99 ? '99+' : String(count);
    $('chat-badge').parentElement.setAttribute('aria-label', count ? `Chat, ${count} unsaved` : 'Chat');
    $('chat-heading').hidden = !count;
    $('chat-hint').textContent = !hasAccount ? ''
      : !on ? 'Chat is off. You can still edit and save your drafts.'
      : !count ? 'Try “kopi 25rb” or add a receipt photo. Check each draft before you save it.' : '';
    $('chat-drafts').replaceChildren(...[...drafts].reverse().map((draft, i) => row(draft, data, i === 0)));
    app.changed(on || count > 0);
    $('chat-photo').hidden = !photo;
    if (photo) $('chat-thumb').src = photo.shown; else $('chat-thumb').removeAttribute('src');
    $('chat-key-form').hidden = on;
    $('chat-key-remove').hidden = !on;
    $('state-chat').textContent = on ? `On, key ending ${readKey().slice(-4)}` : 'Off';
  }

  async function saveDraft(draft) {
    const { id, toId, date, account, to_account: to, name, category, note } = draft;
    const cents = draft.amount * 100;
    try {
      if (draft.kind === 'transfer') await db.addTransfer({ id, toId, date, from: account, to, amount: cents, name, note });
      else {
        const expense = draft.kind === 'expense';
        await db.addFlow({ id, date, account, amount: expense ? -cents : cents, name, category, bucket: expense ? draft.type : null, note });
      }
    } catch (error) {
      // Its id is already in the ledger: saved once, then the app stopped
      // before the draft was cleared away.
      if (error?.name !== 'ConstraintError') { warn(app.failure(error)); return; }
      await keep(drafts.filter((d) => d.id !== id));
      say(`${name || 'That one'} was already saved. Check List.`);
      return;
    }
    await finish(draft);
  }

  /** A draft's rows are written, from here or from the form. */
  async function finish(draft) {
    await keep(drafts.filter((d) => d.id !== draft.id));
    say(`Saved ${draft.name || 'it'}.`, 'is-ok');
    await app.saved(draft);
  }

  function discard(draft) {
    const at = drafts.findIndex((d) => d.id === draft.id);
    keep(drafts.filter((d) => d.id !== draft.id));
    say(`Discarded ${draft.name || 'it'}.`);
    const undo = el('button', 'ghost status__undo', 'Undo');
    undo.type = 'button';
    undo.addEventListener('click', () => {
      lastAction = null;
      // Back where it was, among whatever has arrived or gone since.
      const next = [...drafts];
      next.splice(Math.min(at, next.length), 0, draft);
      say('');
      keep(next);
    });
    status.append(undo);
  }

  // -- sending --

  async function ask(text, sent, again = null) {
    const { accounts, categories } = app.data();
    const request = chatRequest({
      text, accounts, categories, drafts: sent, today: app.today(),
      photo: again?.photo ?? photo, photoOf: again?.id ?? null, onHand: sent.map((d) => d.id).filter((id) => photos.has(id)),
    });
    const response = await api('messages', { key: readKey(), body: request });
    try {
      return readReply(response, { accounts, categories, drafts: sent });
    } catch {
      throw new Error('The AI gave an answer Clengan could not use.');
    }
  }

  async function send() {
    const text = $('chat-text').value.trim();
    if (busy) return;
    if (!text && !photo) {
      $('chat-empty').hidden = false;
      $('chat-text').focus();
      return;
    }
    $('chat-empty').hidden = true;
    busy = true;
    $('chat-send').disabled = true;
    // Read-only rather than disabled, which would close the phone's keyboard.
    $('chat-text').readOnly = true;
    say('Reading…');
    const sent = drafts;
    let used = photo;
    try {
      let result = await ask(text, sent);
      // shortcut: with several receipts waiting this fetches the newest one;
      // have the AI name the draft if people keep more than one open.
      const last = sent.findLast((d) => photos.has(d.id));
      if (result.needsPhoto && !used && last) {
        used = photos.get(last.id);
        result = await ask(text, sent, { id: last.id, photo: used });
      }
      const { accounts, txns, defaultAccount } = app.data();
      const known = new Set(drafts.map((d) => d.id));
      const next = applyReply(drafts, result.drafts, {
        accounts, txns, defaultAccount, today: app.today(), made: Date.now(), newId: () => crypto.randomUUID(),
      });
      for (const d of next) {
        const arrived = !known.has(d.id);
        if (arrived || result.drafts.some((r) => r.id === d.id)) fresh.add(d.id);
        if (arrived && used) photos.set(d.id, used);
      }
      $('chat-text').value = '';
      photo = null;
      // The AI's own words would claim a change applyReply had to drop.
      if (result.drafts.some((r) => r.id !== null && !known.has(r.id))) warn('That one was saved or discarded before the answer came, so it was not changed. Check List.');
      else say(result.reply || (next.length > drafts.length ? 'Check these, then save them.' : 'Nothing changed.'));
      await keep(next);
    } catch (error) {
      warn(`${error.message} Your message is still here: send it again, or fill it in by hand.`);
    } finally {
      busy = false;
      $('chat-send').disabled = false;
      $('chat-text').readOnly = false;
    }
  }

  $('chat-form').addEventListener('submit', (event) => { event.preventDefault(); send(); });
  $('chat-text').addEventListener('input', () => { $('chat-empty').hidden = true; });
  $('chat-text').addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    send();
  });
  $('chat-file').addEventListener('change', async (event) => {
    const [file] = event.target.files;
    // Cleared so choosing the same photo again still counts as a change.
    event.target.value = '';
    if (!file) return;
    try {
      photo = await readPhoto(file);
      $('chat-empty').hidden = true;
      say('');
    } catch {
      warn('That photo could not be opened. Try a screenshot of it.');
    }
    paint();
  });
  $('chat-photo-remove').addEventListener('click', () => { photo = null; paint(); });

  // -- the key, in Settings --

  const keyStatus = $('chat-key-status');
  const sayKey = (message, ok) => { keyStatus.className = ok ? 'is-ok' : 'budget-note__warning'; keyStatus.textContent = message; };

  $('chat-key-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const key = $('chat-key').value.trim();
    if (!/^sk-ant-(?!admin)\S+$/.test(key)) { sayKey('That does not look like a Claude API key. It starts with sk-ant-.'); return; }
    $('chat-key-save').disabled = true;
    sayKey('Checking…', true);
    try {
      // Lists the models, which is free and answers only to a working key.
      await api('models?limit=1', { key });
      localStorage.setItem(KEY, key);
      $('chat-key').value = '';
      sayKey('Chat is on. Tap Chat next to Add.', true);
      paint();
    } catch (error) {
      sayKey(error.message.replace(' Check it in Settings.', ''));
    } finally {
      $('chat-key-save').disabled = false;
    }
  });

  $('chat-key-remove').addEventListener('click', async () => {
    const waiting = drafts.length ? ' Drafts you have not saved stay in the Chat tab.' : '';
    const ok = await confirmDialog({
      title: 'Remove the key and turn chat off',
      body: `The key is erased from this device, and nothing more is sent to the AI.${waiting} To use chat again you will need to enter a key.`,
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!ok) return;
    localStorage.removeItem(KEY);
    sayKey('The key is gone and chat is off.', true);
    paint();
  });

  paint();
  return {
    paint,
    finish,
    discard,
    /** The form's version of a draft, when the person goes back without saving. */
    replace: (draft) => keep(drafts.map((d) => (d.id === draft.id ? draft : d))),
    drop: (draft, message) => { say(message); return keep(drafts.filter((d) => d.id !== draft.id)); },
  };
}
