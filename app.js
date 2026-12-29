import * as db from './db.js';
import {
  formatIDR as plainIDR, formatAmount as plainAmount, groupDigits, rupiahToCents, centsToRupiahDigits,
} from './money.js';
import {
  filterMonth, monthlyTotals, groupByDay, searchTransactions,
  filterRows, rowCategory, rowsNet, limitTotals,
} from './rollup.js';
import {
  BUCKETS, CATEGORY_KINDS, CATEGORY_COLOURS, DEFAULT_SPLIT, validateSplit,
  splitBalance, categoryOptions, sortByPosition, normaliseColour, moveTo, UNCATEGORISED,
  categoryCodes, TRANSFER_CATEGORY, MONTH_PLANS_KEY, validateMonthPlan, planBalance,
  CATEGORY_LIMITS_KEY, limitFor, limitsIn, setLimit,
} from './budget.js';
import { reorderButtons, dragHandle, attachDragReorder } from './reorder.js';
import { attachSwipe, closeOpenRow } from './swipe.js';
import { editTransaction } from './editor.js';
import { exportXlsx, importXlsx, importPlanner } from './xlsx-io.js';
import { attachCalendar, toISO, fromISO, formatDate } from './calendar.js';
import { RELEASES } from './changelog.js';
import { dashboardModel, splitValid } from './dashboard.js';
import { draftAmount, localMonth } from './entry.js';
import { SETTINGS, readSetting, EXPORT_KEYS } from './prefs.js';

const setting = (key) => readSetting(db.getSetting, key);
import { attachMonthPicker, enhanceAllSelects } from './picker.js';
import { initSettings } from './settings.js';
import {
  PIN_KEY, PIN_LOCK_KEY, ASK_EVERY, ASK_LEAVE, DEFAULT_MINUTES, FREE_TRIES, RESET_DELAY,
  isPin, hashPin, newSalt, lockFor, pinNeeded, waitText,
} from './pin.js';

// Set once the Settings rail is built, near the end of this file.
let settingsNav = null;
import { dueOccurrences, needsType, occurrenceToRow, runStamps } from './recurring.js';
import {
  confirmDialog, alertDialog, pickColour, promptDialog, monthPlanDialog, limitsDialog, recurringTypesDialog,
} from './dialog.js';
import { initSyncUi } from './syncui.js';
import { initChat } from './chatui.js';
import {
  LAST_BACKUP_KEY, BACKUP_SNOOZE_KEY, SNOOZE_DAYS, backupReminder, backupAgeText, requestPersistence,
} from './backup.js';
import {
  SAMPLE_ACCOUNTS, SAMPLE_COLOURS, SAMPLE_NOTE, sampleMonths, sampleTransactions, sampleRemoval,
} from './sample.js';

// Each tab keeps its own scroll position, the way a native tab bar does.
// Without this the window scroll is shared: scrolling deep into a month of
// transactions and tapping Add landed you at the bottom of a form whose top
// you had never seen, and tapping back to List started you somewhere you had
// not left. Neither view moved — the page under both of them did.
const scrollPositions = new Map();
let currentView = 'add';
// One timer, not one per view. Tapping through three tabs inside a second
// used to leave three pending timeouts, and the first to fire stripped
// is-entering from the view that was still arriving.
let enteringTimer = 0;

// Left to right, the order the tabs are actually in. A view entered by moving
// right along the bar arrives from the right, and going back arrives from the
// left — which is the whole reason this array exists rather than being
// implied by the DOM.
const VIEW_ORDER = ['add', 'list', 'summary', 'settings'];

function showView(name) {
  if (name === currentView) return;
  const back = VIEW_ORDER.indexOf(name) < VIEW_ORDER.indexOf(currentView);
  scrollPositions.set(currentView, window.scrollY);
  currentView = name;

  for (const section of document.querySelectorAll('.view')) {
    section.hidden = section.id !== `view-${name}`;
    section.classList.remove('is-back', 'is-entering');
  }
  const entering = document.getElementById(`view-${name}`);
  entering.classList.toggle('is-back', back);
  // Every view now composes on arrival rather than only the Summary: its
  // contents settle in reading order behind the slide, so a tab reads as a
  // page being laid out instead of a finished block sliding sideways.
  //
  // On arrival and on a change of month or period, never on repaint. Each
  // view re-renders after every save, and re-running the stagger there would
  // animate a screen nobody is looking at — and worse, would restart
  // mid-scroll on the List every time a row changed. Cleared when it ends so
  // the next arrival can start it again.
  compose(entering);

  for (const button of document.querySelectorAll('.tabbar button')) {
    if (button.dataset.view === name) {
      button.setAttribute('aria-current', 'page');
      moveTabMarker(button);
    } else {
      button.removeAttribute('aria-current');
    }
  }

  // 'instant', not the default smooth-if-the-page-says-so: this is a jump
  // between two screens, not a movement within one, and animating it would
  // scroll the incoming view past content the reader never asked to see.
  window.scrollTo({ top: scrollPositions.get(name) ?? 0, behavior: 'instant' });
}

// Restarted rather than just added, because a month change can land while
// the class is still on from the last arrival, and re-adding a class that is
// already there starts nothing.
function compose(view) {
  view.classList.remove('is-entering');
  void view.offsetWidth;
  view.classList.add('is-entering');
  clearTimeout(enteringTimer);
  enteringTimer = setTimeout(() => view.classList.remove('is-entering'), 1000);
}
const composeCurrent = () => compose(document.getElementById(`view-${currentView}`));

// The marker is one element for the whole bar, moved with a transform. A
// ::before on whichever button is current cannot travel between elements, so
// it used to teleport while the view slid. Measured rather than computed: the
// buttons are flexible and the stylesheet does not know their width.
const tabMarker = document.createElement('i');
tabMarker.className = 'tabbar__marker';
tabMarker.setAttribute('aria-hidden', 'true');

function moveTabMarker(button) {
  const bar = button.closest('.tabbar');
  const x = button.offsetLeft + (button.offsetWidth / 2) - (tabMarker.offsetWidth / 2);
  bar.style.setProperty('--marker-x', `${Math.round(x)}px`);
}

const tabbar = document.querySelector('.tabbar');
tabbar.append(tabMarker);
moveTabMarker(tabbar.querySelector('button[aria-current="page"]'));

// The marker holds a pixel position measured from the boxes as they were, so
// it goes stale the moment they move and nothing tells it. A window `resize`
// listener only heard some of those moments: the buttons are flex:1 but capped
// at 155px inside a centred bar, so their positions shift with the leftover
// space — and the bar itself also moves for the on-screen keyboard, a safe-area
// change and browser zoom, none of which reliably fire `resize`. The marker
// then sat pointing at the tab beside the one that was actually current.
//
// Observing the bar catches all of it, because every one of those cases
// changes the box being measured against.
new ResizeObserver(() => {
  const active = tabbar.querySelector('button[aria-current="page"]');
  if (active) moveTabMarker(active);
}).observe(tabbar);

tabbar.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-view]');
  if (button) showView(button.dataset.view);
});

const form = document.getElementById('add-form');
const kindInputs = form.querySelectorAll('input[name="kind"]');
const toWrap = document.getElementById('add-to-wrap');
const categoryWrap = document.getElementById('add-category-wrap');
const accountLabel = document.getElementById('add-account-label');
const status = document.getElementById('add-status');

// The last row saved here, when it was spending in a category. The line under
// the form then also says how much of that category's limit is left, the
// question the Budget card answers, without leaving the form. It is redrawn
// on every refresh (paintSaved), so it follows the eye and any later edit,
// and any other message clears it so a refresh cannot paint over that one.
let lastSaved = null;

// Chat, once started (chatui.js), and the draft of its that the form holds.
let chat = null;
let editing = null;
const backToChat = document.getElementById('add-back');

function showForm(on) {
  document.getElementById('chat').hidden = on;
  form.hidden = !on;
  backToChat.hidden = !on || !chat?.active();
  if (!on) editing = null;
}

// The form takes a draft whole, kind included, because reading a top-up as
// spending is exactly the kind of mistake it has to be able to put right.
function editDraft(draft) {
  editing = draft;
  form.reset();
  form.querySelector(`input[name="kind"][value="${draft.kind}"]`).checked = true;
  syncKind();
  document.getElementById('add-amount').value = draft.amount === null ? '' : groupDigits(String(draft.amount));
  document.getElementById('add-name').value = draft.name;
  document.getElementById('add-category').value = draft.category;
  document.getElementById('add-bucket').value = draft.type;
  document.getElementById('add-note').value = draft.note;
  document.getElementById('add-account').value = draft.account;
  document.getElementById('add-to').value = draft.to_account;
  addDate.set(draft.date);
  lastSaved = null;
  status.textContent = '';
  showForm(true);
  window.scrollTo({ top: 0, behavior: 'instant' });
}

// What the form says now, as the draft. A field that was changed by hand is no
// longer a guess.
function draftInForm() {
  const value = (id) => document.getElementById(id).value;
  const cents = rupiahToCents(value('add-amount'));
  const next = {
    ...editing, kind: selectedKind(), amount: cents > 0 ? cents / 100 : null, name: value('add-name').trim(),
    category: value('add-category'), type: value('add-bucket'), note: value('add-note'),
    account: value('add-account'), to_account: value('add-to'), date: value('add-date'),
  };
  if (next.kind === 'transfer') next.category = ''; else next.to_account = '';
  return { ...next, guess: editing.guess.filter((field) => next[field] === editing[field]) };
}

backToChat.addEventListener('click', () => {
  // Kept as edited: leaving the form is not a way to lose what was typed.
  if (editing) chat.replace(draftInForm());
  showForm(false);
});

function addWarning(message) {
  lastSaved = null;
  status.className = 'budget-note__warning';
  status.textContent = message;
}

const selectedKind = () => form.querySelector('input[name="kind"]:checked').value;

const bucketWrap = document.getElementById('add-bucket-wrap');

function syncKind() {
  const kind = selectedKind();
  const transfer = kind === 'transfer';
  toWrap.hidden = !transfer;
  categoryWrap.hidden = transfer;
  // Only spending is charged to a bucket. Income is what the budget is
  // divided FROM, and a transfer never leaves the user's own money.
  bucketWrap.hidden = kind !== 'expense';
  document.getElementById('add-to').required = transfer;
  accountLabel.textContent = transfer ? 'From account' : 'Account';
  if (state.categories.length) syncCategoryOptions();
}


for (const input of kindInputs) input.addEventListener('change', syncKind);

// A select rather than a datalist, because a datalist offers no visible
// affordance that a list exists and silently accepts anything typed. That is
// what let one real account become two ("bank" and "Bank") and what made the
// category list look broken. Anything offered here is now something that
// exists; new names are created in Settings, deliberately.
function fillSelect(select, names, placeholder, { optional = false } = {}) {
  const previous = select.value;
  const options = [document.createElement('option')];
  options[0].value = '';
  options[0].textContent = placeholder;
  // A disabled placeholder is how a select says "you must choose". Where the
  // empty choice is a real answer it has to stay selectable, or the only way
  // back to "none" is to reload the form.
  options[0].disabled = !optional;
  for (const name of names) {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name;
    options.push(option);
  }
  select.replaceChildren(...options);
  // Keep the selection across a refresh when it still exists, so saving a row
  // does not silently reset the account you are working through.
  select.value = names.includes(previous) ? previous : '';
}

function syncCategoryOptions() {
  const kind = selectedKind();
  fillSelect(
    document.getElementById('add-category'),
    categoryOptions(state.categories, state.usedCategories, kind),
    'No category',
    { optional: true },
  );
}

async function fillPickers() {
  const [accounts, txns] = await Promise.all([db.allAccounts(), db.allTransactions()]);
  const names = sortByPosition(accounts).map((a) => a.name);
  state.accounts = names;
  state.usedCategories = [...new Set(txns.map((t) => t.category).filter(Boolean))];
  const addAccount = document.getElementById('add-account');
  fillSelect(addAccount, names, 'Choose an account');
  fillSelect(document.getElementById('add-to'), names, 'Choose an account');
  // "All accounts" is a real answer here, not a prompt to pick one. A deleted
  // account must not leave the chart filtered to nothing, so a filter naming
  // one that no longer exists falls back to all.
  const pieAccount = document.getElementById('pie-account');
  fillSelect(pieAccount, names, 'All accounts', { optional: true });
  // The List's filters offer what its rows can actually match: every
  // account, and the categories in use in the user's own order, then
  // Transfer, Uncategorised and any imported name Settings does not know.
  // fillSelect keeps a choice that still exists and drops one that does not.
  const listAccount = document.getElementById('list-account');
  fillSelect(listAccount, names, 'All accounts', { optional: true });
  state.listFilter.account = listAccount.value;
  const present = new Set(txns.map(rowCategory));
  const listed = sortByPosition(state.categories).map((c) => c.name).filter((name) => present.delete(name));
  const listCategory = document.getElementById('list-category');
  fillSelect(listCategory, [...listed, ...[...present].sort()], 'All categories', { optional: true });
  state.listFilter.category = listCategory.value;
  if (!names.includes(state.filter.account)) state.filter.account = '';
  pieAccount.value = state.filter.account;
  // Only when nothing is chosen: overriding a selection mid-entry would undo
  // a deliberate choice every time the form refreshed.
  if (!addAccount.value && names.includes(state.defaultAccount)) {
    addAccount.value = state.defaultAccount;
  }
  syncCategoryOptions();
  fillSelect(document.getElementById('recurring-account'), names, 'Choose an account');
  fillSelect(
    document.getElementById('recurring-category'),
    categoryOptions(state.categories, state.usedCategories,
      document.getElementById('recurring-kind').value),
    'No category',
    { optional: true },
  );

  // Without an account nothing can be saved at all, and an empty select with
  // no explanation is a dead end. Name the way out.
  const setup = document.getElementById('add-setup');
  setup.hidden = names.length > 0;
}

// A money field is text, not a number input: type="number" cannot render
// grouping dots, and without them a rupiah figure is a wall of zeros nobody
// can read back. The stepper buttons replace the spinner that choice gives up.
// The caret always lands at the end because reformatting on every keystroke
// invalidates any earlier position, and money is typed left to right anyway.
function attachMoneyInput(input) {
  const reformat = () => {
    const grouped = groupDigits(input.value);
    if (input.value !== grouped) input.value = grouped;
  };
  input.addEventListener('input', reformat);
  input.addEventListener('blur', reformat);
  reformat();
}

for (const input of document.querySelectorAll('.moneyfield')) attachMoneyInput(input);

// Chips add to what is there rather than stepping it. A rupiah amount is
// rarely reached by nudging: it is 50rb, or 3jt plus 250rb. Adding is also
// safe in one direction, so nothing here can drive the field negative and
// contradict the expense/income control.
document.addEventListener('click', (event) => {
  // Only chips that name a field. A chip that is just a small button (the
  // budget card's month-plan one) has neither, and is handled elsewhere.
  const chip = event.target.closest('.chip[data-target], .chip[data-clear]');
  if (!chip) return;
  if (chip.dataset.clear) {
    const target = document.getElementById(chip.dataset.clear);
    target.value = '';
    target.focus();
    return;
  }
  const input = document.getElementById(chip.dataset.target);
  const current = Number(String(input.value).replace(/\D/g, '') || 0);
  input.value = groupDigits(String(current + Number(chip.dataset.add)));
});

const saveButton = form.querySelector('button[type="submit"]');
let submitting = false;

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (submitting) return;
  submitting = true;
  saveButton.disabled = true;
  try {
    const kind = selectedKind();
    const date = document.getElementById('add-date').value;
    const note = document.getElementById('add-note').value;
    const name = document.getElementById('add-name').value.trim();
    const account = document.getElementById('add-account').value.trim();
    const category = document.getElementById('add-category').value.trim();

    const draft = draftAmount(kind, document.getElementById('add-amount').value, document.getElementById('add-bucket').value);
    if (draft.error) {
      addWarning(draft.error);
      return;
    }

    // A chat draft is saved under its own ids, so it can only land once.
    const ids = editing ? { id: editing.id, toId: editing.toId } : {};
    try {
      if (kind === 'transfer') {
        const to = document.getElementById('add-to').value.trim();
        await db.addTransfer({ ...ids, date, from: account, to, amount: draft.amount, name, note });
      } else {
        await db.addFlow({ ...ids, date, account, amount: draft.amount, name, category, bucket: draft.bucket, note });
      }
    } catch (error) {
      if (editing && error?.name === 'ConstraintError') {
        const { id } = editing;
        showForm(false);
        await chat.drop({ id }, 'That one was already saved. Check List.');
        return;
      }
      addWarning(saveFailure('This could not be saved.', error));
      return;
    }

    if (editing) {
      const saved = draftInForm();
      form.reset();
      addDate.set(toISO(new Date()));
      syncKind();
      showForm(false);
      await chat.finish(saved);
      return;
    }

    form.reset();
    // Keep the date: entries are usually logged in a batch for one day, and
    // snapping back to today made every backdated row a second tap.
    addDate.set(date);
    syncKind();
    lastSaved = kind === 'expense' && category ? { category, month: date.slice(0, 7), line: status, said: 'Saved.' } : null;
    status.className = 'is-ok';
    status.textContent = 'Saved.';
    freshen(status);
    await refresh();
  } finally {
    submitting = false;
    saveButton.disabled = false;
  }
});

// "Saved.", and when the row went into a category with a limit that month,
// what is left of it or how far over, counted as the Budget card counts it.
// The row's own month, not today's: a row dated in September answers to
// September's limit.
function paintSaved() {
  if (!lastSaved) return;
  const { category, month, line: status, said } = lastSaved;
  const { valid } = splitValid(state.txns);
  const row = limitTotals(valid, state.limits, month).find((r) => r.category === category);
  if (!row) {
    status.textContent = said;
    return;
  }
  const over = row.remaining < 0;
  const whose = month === currentMonth()
    ? `this month's ${category} limit`
    : `the ${category} limit for ${monthName(month)}`;
  const line = document.createElement('span');
  // Red only once over, as on the Budget card; "left" keeps the line's tone.
  if (over) line.className = 'budget-note__warning';
  line.textContent = `${formatIDR(Math.abs(row.remaining))} ${over ? 'over' : 'left of'} ${whose}.`;
  status.replaceChildren(`${said} `, line);
}

// Every figure the app DISPLAYS goes through these two. Masked, a figure
// keeps its "Rp" and, for a row, its +/− (the row's colour already says which
// way the money went) but loses its digits — and a balance loses its sign too,
// since "in debt" is itself the thing being kept private. The real value is
// still formatted first, so a corrupt amount throws exactly as it did before.
// Fields being typed into are not these, and stay readable.
const MASK = '•••••';

// The dots are a placeholder, not a figure, so they are drawn quieter than
// the text around them. Formatters hand back plain strings that land in
// textContent all over the app; rather than teach forty call sites about a
// span, every masked run that appears in the page is wrapped here.
function dimMasks(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const hits = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.data.includes(MASK) && !node.parentElement?.classList.contains('mask')) hits.push(node);
  }
  for (const node of hits) {
    const parts = node.data.split(MASK);
    const pieces = parts.flatMap((text, i) => {
      if (i === 0) return text ? [text] : [];
      // Inside a chart an HTML span is not drawn at all, which made the donut's
      // masked total read as a bare "Rp". SVG gets its own inline element.
      const dots = node.parentElement?.closest('svg')
        ? document.createElementNS('http://www.w3.org/2000/svg', 'tspan')
        : document.createElement('span');
      dots.setAttribute('class', 'mask');
      dots.textContent = MASK;
      return text ? [dots, text] : [dots];
    });
    node.replaceWith(...pieces);
  }
}
new MutationObserver((records) => {
  for (const record of records) {
    if (record.type === 'characterData') dimMasks(record.target.parentNode ?? document.body);
    for (const added of record.addedNodes) {
      if (added.nodeType === Node.TEXT_NODE) dimMasks(added.parentNode ?? document.body);
      else if (added.nodeType === Node.ELEMENT_NODE && !added.classList.contains('mask')) dimMasks(added);
    }
  }
}).observe(document.body, { childList: true, characterData: true, subtree: true });
// Which eye a figure answers to. Rendering code runs each section inside
// inScope(), and the formatters below read the section from here, so the
// forty call sites never had to learn about sections. Anything painted
// outside a section (title bars, Settings, dialogs) answers to the master.
let paintScope = 'base';
const revealed = (scope = paintScope) => state.sections[scope] ?? state.reveal;
function inScope(scope, paint) {
  const outer = paintScope;
  paintScope = scope;
  try { return paint(); } finally { paintScope = outer; }
}

const formatIDR = (cents) => {
  const text = plainIDR(cents);
  return revealed() ? text : `Rp ${MASK}`;
};
const formatAmount = (cents) => {
  const text = plainAmount(cents);
  return revealed() ? text : `${cents > 0 ? '+' : cents < 0 ? '-' : ''}Rp ${MASK}`;
};

const state = {
  month: localMonth(),
  // Amounts start hidden on every launch and hide again whenever the app
  // leaves the screen. Never persisted: a reveal that survived a relaunch
  // would show the balance to whoever picks the phone up next.
  // `reveal` is the master — the eye in every title bar, all in step.
  // `sections` is each section eye's own answer, or null to follow the
  // master; tapping the master puts every section back to following it.
  reveal: false,
  sections: { list: null, balance: null, spending: null, budget: null, funds: null, balances: null },
  // List-only, like the query: the two filters above the rows.
  listFilter: { category: '', account: '' },
  // Month -> its own budget plan. Loaded on every refresh.
  plans: {},
  // Category -> month -> limit in cents (see budget.js). Loaded with the plans.
  limits: {},
  // List-only, and deliberately not persisted: a search is a question being
  // asked right now, not a setting. Reopening the app to yesterday's query
  // and an apparently half-empty list is the failure this avoids.
  query: '',
  txns: [], accounts: [],
  categories: [], usedCategories: [], funds: [], split: DEFAULT_SPLIT, defaultAccount: '',
  // Chart-only. The month above is global; these narrow the spending chart
  // without touching the budget, which is always the whole month's income.
  filter: { period: 'month', account: '', bucket: '' },
  // List-only: 'month', 'year' (the year of state.month) or 'all'.
  listPeriod: 'month',
  codes: new Map(),
};

// The same month drives the List and the Summary, so it has a control on
// both. One state field, two inputs kept in step — a second month variable
// is how two tabs end up quietly describing different months.
const monthPickers = ['list-month', 'summary-month'].map((id) => {
  const input = document.getElementById(id);
  input.value = state.month;
  return attachMonthPicker({
    button: document.getElementById(`${id}-button`),
    input,
    popup: document.getElementById(`${id}-popup`),
  });
});
for (const id of ['list-month', 'summary-month']) {
  document.getElementById(id).addEventListener('change', (event) => {
    if (!event.target.value) return;
    state.month = event.target.value;
    for (const picker of monthPickers) picker.set(state.month);
    // A different month is a page turning, so it draws in the way the view
    // does on arrival: slices land, bars grow, the List's rows settle.
    composeCurrent();
    refresh();
  });
}

// `input`, not `change`: a search that only answers when you leave the field
// is a form, and this is meant to narrow as you type. The data is already in
// memory, so there is nothing to debounce.
document.getElementById('list-search').addEventListener('input', (event) => {
  state.query = event.target.value;
  renderList(state.txns);
});

// One period control for the Summary. It used to live only on the spending
// chart, which meant the balance, the budget and the funds silently stayed
// monthly while the chart said "whole year" — two answers on one screen.
// The List has its own: how far back it reaches is a question about the
// list, and should not change what the Summary is adding up.
for (const [group, apply] of [
  ['summary-period', (period) => { state.filter.period = period; composeCurrent(); refresh(); }],
  ['list-period', (period) => { state.listPeriod = period; composeCurrent(); renderList(state.txns); }],
]) {
  const buttons = document.querySelectorAll(`#${group} .seg__button`);
  for (const button of buttons) {
    button.addEventListener('click', () => {
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === button));
      apply(button.dataset.period);
    });
  }
}

for (const [id, key] of [['list-category', 'category'], ['list-account', 'account']]) {
  document.getElementById(id).addEventListener('change', (event) => {
    state.listFilter[key] = event.target.value;
    composeCurrent();
    renderList(state.txns);
  });
}

for (const [id, key] of [['pie-account', 'account'], ['pie-bucket', 'bucket']]) {
  document.getElementById(id).addEventListener('change', (event) => {
    state.filter[key] = event.target.value;
    refresh();
  });
}

const WEEKDAY_ABBR = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const TRASH_ICON = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`;

// A CSS rule cannot see textContent change, so a fresh message says so.
// Removed and re-added with a reflow between, or setting the same class twice
// in a row does nothing and the second "Saved." never animates.
function freshen(node) {
  node.classList.remove('is-fresh');
  void node.offsetWidth;
  node.classList.add('is-fresh');
}

function showListStatus(message) {
  const status = document.getElementById('list-status');
  // className is assigned wholesale here, so freshen has to run after it —
  // the other order sets is-fresh and then throws it away.
  status.className = message ? 'budget-note__warning' : '';
  status.textContent = message;
  if (message) freshen(status);
}

const LIST_EMPTY = { month: 'Nothing recorded this month', year: 'Nothing recorded this year', all: 'Nothing recorded yet' };

function inListPeriod(txns) {
  if (state.listPeriod === 'all') return txns;
  if (state.listPeriod === 'year') return txns.filter((t) => t.date.startsWith(state.month.slice(0, 4)));
  return filterMonth(txns, state.month);
}

const NOMATCH_SEARCH = 'Search covers every month, and looks at the name, category, account and note.';

function renderList(txns) {
  const searching = state.query.trim().length > 0;
  const filtering = Boolean(state.listFilter.category || state.listFilter.account);
  // Filters narrow whatever else is chosen: the period, or a search across
  // every month.
  const rows = filterRows(searching ? searchTransactions(txns, state.query) : inListPeriod(txns), state.listFilter);
  inScope('list', () => {
    const list = document.getElementById('list-rows');
    document.getElementById('list-empty').hidden = rows.length > 0 || searching || filtering;
    document.querySelector('#list-empty .empty__title').textContent = LIST_EMPTY[state.listPeriod];
    // A search spans every month, so the month control no longer describes what
    // is on screen. Disabling it says that without a sentence, and gives the
    // month back the moment the query is cleared. "All" has no month either.
    document.getElementById('list-month-button').disabled = searching || state.listPeriod === 'all';
    document.getElementById('list-nomatch').hidden = !(searching || filtering) || rows.length > 0;
    document.getElementById('list-nomatch-body').textContent = searching
      ? `${NOMATCH_SEARCH}${filtering ? ' The filters above narrow it further.' : ''}`
      : 'Nothing in this period matches the filters above.';

    // Date is written once per day rather than on every row, which is what
    // gives the transaction name back the width it was losing.
    // A transfer whose two halves are both listed reads as one row, drawn
    // from its outgoing half. Storage keeps both; a filter that lists one
    // account still shows that account's half on its own, signed.
    const listed = new Map(rows.map((t) => [t.id, t]));
    const items = [];
    for (const day of groupByDay(rows)) {
      items.push(dayHeading(day, searching || state.listPeriod === 'all'));
      for (const txn of day.rows) {
        const partner = txn.transfer_id ? listed.get(txn.transfer_id) : null;
        if (partner && txn.amount > 0) continue;
        items.push(transactionRow(txn, partner));
      }
    }
    list.replaceChildren(...items);
  });

  // The title bar nets exactly what is listed, so it answers for the search
  // and the filters as well as the period. It is the master eye's figure.
  const label = searching || filtering
    ? 'Listed'
    : { month: MONTH_ABBR[Number(state.month.slice(5, 7)) - 1], year: state.month.slice(0, 4), all: 'All time' }[state.listPeriod];
  headNet(document.getElementById('head-list-total'), label, rowsNet(rows),
    'Net of the rows listed: income minus spending, transfers excluded');
}

function dayHeading({ date, net }, withYear = false) {
  const item = document.createElement('li');
  // A day is a node on the List's spine; the transactions under it hang off
  // the same line without nodes of their own, so the line reads as a sequence
  // of days rather than of rows.
  item.className = 'dayhead node';
  const when = document.createElement('b');
  // Built from the parts, never from a Date: a local Date made from a
  // YYYY-MM-DD string lands on the previous day west of Greenwich.
  const [year, month, dayOfMonth] = date.split('-').map(Number);
  const weekday = WEEKDAY_ABBR[new Date(Date.UTC(year, month - 1, dayOfMonth)).getUTCDay()];
  // The year is normally noise — the month control above already fixes it.
  // Search results span months, so there it is the only thing separating
  // last March from this one.
  const stamp = `${weekday} ${String(dayOfMonth).padStart(2, '0')} ${MONTH_ABBR[month - 1]}`;
  when.textContent = withYear ? `${stamp} ${year}` : stamp;
  const rule = document.createElement('i');
  const sum = document.createElement('span');
  sum.className = `dayhead__net amount ${net > 0 ? 'amount--in' : ''}`;
  // A day of nothing but transfers nets zero, and printing "0" there implies
  // a day with no money in it. The rows below say otherwise.
  sum.textContent = net === 0 ? '' : formatAmount(net);
  item.append(when, rule, sum);
  return item;
}

function transactionRow(txn, partner = null) {
  const item = document.createElement('li');
  item.className = 'swipe';

  const under = document.createElement('div');
  under.className = 'swipe__under';
  under.innerHTML = `${TRASH_ICON}<span>Delete</span>`;

  const surface = document.createElement('div');
  surface.className = 'swipe__over';

  const row = document.createElement('div');
  row.className = 'row row--txn';

  const tag = document.createElement('span');
  tag.className = 'tag';
  const category = txn.transfer_id ? TRANSFER_CATEGORY : txn.category;
  const colour = state.categories.find((c) => c.name === category)?.colour;
  if (colour) {
    // One custom property, not two literal declarations. An inline
    // `background` is a shorthand and beats any stylesheet rule, so setting
    // it here made the tag impossible to restyle from CSS — which is exactly
    // what the List needs to do when it draws the tag as a rail instead of a
    // chip. The colour is data; how it is painted belongs in the stylesheet.
    tag.style.setProperty('--tag-colour', colour);
  } else {
    tag.classList.add('tag--plain');
  }
  tag.textContent = state.codes.get(category) ?? '—';
  // The code is meaningless without the colour beside it, so the full name is
  // what assistive tech and a long press both get.
  tag.title = category || UNCATEGORISED;
  tag.setAttribute('aria-label', category || UNCATEGORISED);

  const mid = document.createElement('div');
  mid.className = 'row__main';
  const title = document.createElement('span');
  title.className = 'row__title';
  title.textContent = txn.name || category || UNCATEGORISED;
  const meta = document.createElement('span');
  meta.className = 'row__meta';
  // The category is named here rather than only coded on the tag: on the List
  // the tag is a colour rail, and a colour alone cannot tell ten categories
  // apart for every reader. Skipped when the name is already the title.
  const namedCategory = txn.name && category ? category : '';
  const account = partner ? `${txn.account} → ${partner.account}` : txn.account;
  meta.textContent = [namedCategory, account, txn.bucket === 'fixed' ? 'Fixed' : '',
    txn.note && txn.note !== SAMPLE_NOTE ? txn.note : '']
    .filter(Boolean).join(' · ');
  mid.append(title, meta);

  const amount = document.createElement('span');
  // Money moved between the user's own accounts: no sign, no income or
  // spending colour, because the net did not change.
  amount.className = `amount ${partner ? 'amount--move' : txn.amount > 0 ? 'amount--in' : 'amount--out'}`;
  amount.textContent = partner ? formatIDR(-txn.amount) : formatAmount(txn.amount);

  row.append(tag, mid, amount);
  surface.append(row);
  item.append(under, surface);

  const remove = () => deleteTransaction(txn);
  under.addEventListener('click', remove);
  attachSwipe({ surface, onDelete: remove, onOpen: () => openEditor(txn) });

  return item;
}

async function deleteTransaction(txn) {
  if (!txn || !txn.id) {
    showListStatus('This row has no id, so it cannot be removed here. Export to Excel, delete the row there, and import the file again.');
    return;
  }
  const isTransfer = Boolean(txn.transfer_id);
  // The row's own eye decides whether its amount is spelled out here.
  const amount = inScope('list', () => formatAmount(txn.amount));
  const ok = await confirmDialog({
    title: isTransfer ? 'Delete this transfer' : 'Delete this transaction',
    body: isTransfer
      ? `${amount} on ${formatDate(fromISO(txn.date))}. Both sides of the transfer are removed, so the two accounts stay balanced against each other.`
      : `${amount} on ${formatDate(fromISO(txn.date))}.`,
    confirmLabel: 'Delete',
    danger: true,
  });
  closeOpenRow();
  if (!ok) return;
  let removed;
  try {
    removed = await db.deleteTransaction(txn.id);
  } catch (error) {
    showListStatus(saveFailure('This row was not deleted, and nothing changed.', error));
    return;
  }
  showListStatus('');
  await refresh();
  offerUndo(isTransfer ? 'Transfer deleted.' : 'Deleted.', removed);
}

// A delete beside Save is one slip from losing a row, so for a few seconds
// the List offers it back. The rows return exactly as stored, ids included.
const UNDO_MS = 8000;
let undoTimer = null;
function offerUndo(message, rows) {
  if (!rows?.length) return;
  showListStatus(message);
  const status = document.getElementById('list-status');
  const undo = document.createElement('button');
  undo.type = 'button';
  undo.className = 'ghost status__undo';
  undo.textContent = 'Undo';
  undo.addEventListener('click', async () => {
    clearTimeout(undoTimer);
    try {
      await db.restoreTransactions(rows);
    } catch (error) {
      showListStatus(saveFailure('The row could not be put back.', error));
      return;
    }
    await refresh();
    showListStatus('Restored.');
    // Good news, so not in the warning red the status line uses for failures.
    document.getElementById('list-status').classList.remove('budget-note__warning');
  }, { once: true });
  status.append(' ', undo);
  clearTimeout(undoTimer);
  undoTimer = setTimeout(() => { if (status.contains(undo)) showListStatus(''); }, UNDO_MS);
}

// After a lost connection the app cannot know whether the write landed, so
// the screen's own "not saved / nothing changed" would be a guess.
function saveFailure(prefix, error) {
  return error.name === 'ConnectionLost' ? error.message : `${prefix} ${error.message}`;
}

async function openEditor(txn) {
  const accounts = sortByPosition(await db.allAccounts()).map((a) => a.name);
  const result = await editTransaction({
    txn,
    accounts,
    categories: state.categories,
    usedCategories: state.usedCategories,
  });
  if (result === null) return;
  if (result === 'delete') { await deleteTransaction(txn); return; }
  try {
    await db.updateTransaction(result);
  } catch (error) {
    showListStatus(saveFailure('That change was not saved, and nothing moved.', error));
    return;
  }
  showListStatus('');
  await refresh();
}

const BUCKET_LABELS = { fixed: 'Fixed', flexible: 'Flexible' };

function renderBudget(model) {
  const t = model.buckets;

  // Answer first: what is left (or over) is the big figure, because that is
  // the question the card is opened to answer. How much of the bucket is
  // used is the dial beside it and the percent above it. Rows on hairlines,
  // not pods: a bordered box per bucket inside the card was a card nested
  // in a card, which DESIGN.md rules out.
  const SVG = 'http://www.w3.org/2000/svg';
  const dial = ({ label, detail, figure, unit, used, tone, figureTone }) => {
    const row = document.createElement('div');
    row.className = 'dial';

    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 36 36');
    svg.setAttribute('class', 'dial__ring');
    svg.setAttribute('aria-hidden', 'true');
    const ring = 'M 18 4 a 14 14 0 1 1 0 28 a 14 14 0 1 1 0 -28';
    const track = document.createElementNS(SVG, 'path');
    track.setAttribute('d', ring);
    track.setAttribute('class', 'dial__track');
    svg.append(track);
    // Saturates at a full circle rather than lapping: past 100% the figure
    // beside it, in red, carries the overspend.
    if (used > 0) {
      const value = document.createElementNS(SVG, 'path');
      value.setAttribute('d', ring);
      value.setAttribute('pathLength', '100');
      value.setAttribute('class', `dial__value ${tone ?? ''}`);
      value.setAttribute('stroke-dasharray', used >= 100 ? '100 0' : `${used} 100`);
      svg.append(value);
    }

    const text = document.createElement('div');
    text.className = 'dial__text';
    const head = document.createElement('span');
    head.className = 'dial__label';
    head.textContent = detail ? `${label} · ${detail}` : label;
    const big = document.createElement('span');
    big.className = `dial__figure amount ${figureTone ?? ''}`;
    big.textContent = figure;
    if (unit) {
      const small = document.createElement('small');
      small.textContent = ` ${unit}`;
      big.append(small);
    }
    text.append(head, big);
    row.append(svg, text);
    return row;
  };

  const used = (spent, budget) => (budget > 0 ? Math.round((spent / budget) * 100) : 0);
  const rows = BUCKETS.map((bucket) => {
    const { budget, spent, remaining } = t[bucket];
    if (budget === 0) {
      return dial({ label: BUCKET_LABELS[bucket], detail: 'no budget yet — income sets it', figure: formatIDR(spent), unit: 'spent', used: 0 });
    }
    const over = remaining < 0;
    return dial({
      label: BUCKET_LABELS[bucket],
      // Proportions are not secret (the bar lengths never were), so the
      // percent stays readable while the figures are masked.
      detail: `${used(spent, budget)}% of ${formatIDR(budget)}`,
      figure: formatIDR(Math.abs(remaining)),
      unit: over ? 'over' : 'left',
      used: used(spent, budget),
      tone: over ? 'is-over' : '',
      figureTone: over ? 'amount--out' : '',
    });
  });

  // Savings is a target nothing is charged against: the dial shows how much
  // of the target actually landed, which is the target plus whatever the two
  // spending buckets left behind.
  const saved = t.savings.projected;
  rows.push(dial({
    label: 'Saved',
    detail: t.savings.budget > 0 ? `target ${formatIDR(t.savings.budget)}` : 'no income recorded this month',
    figure: formatIDR(saved),
    used: t.savings.budget > 0 && saved > 0 ? used(saved, t.savings.budget) : 0,
    tone: 'is-savings',
    figureTone: saved < 0 ? 'amount--out' : 'amount--in',
  }));

  document.getElementById('budget').replaceChildren(...rows);

  const parts = [];
  if (t.income === 0) {
    parts.push('No income recorded this month, so every budget is zero.');
  } else {
    const own = state.filter.period === 'month' && state.plans[state.month];
    parts.push(own
      ? `This month has its own budget, against ${formatIDR(t.income)} income.`
      : `Split from ${formatIDR(t.income)} income.`);
    if (t.savings.unspent > 0) parts.push(`Savings includes ${formatIDR(t.savings.unspent)} rolled over from budget you did not spend.`);
    else if (t.savings.unspent < 0) parts.push(`Overspending of ${formatIDR(-t.savings.unspent)} comes out of savings.`);
  }

  const explanation = document.createElement('span');
  explanation.textContent = parts.join(' ');
  const children = [explanation];
  if (t.unbucketed > 0) {
    const warning = document.createElement('span');
    warning.className = 'budget-note__warning';
    warning.textContent = ` ${formatIDR(t.unbucketed)} was spent in categories with no bucket and is not charged to either budget.`;
    children.push(warning);
  }
  document.getElementById('budget-note').replaceChildren(...children);

  const monthView = state.filter.period === 'month';

  // The same dials, one per category with a limit in force. A zero limit is
  // "nothing planned here", so any spending at all fills its dial red.
  const limitRows = model.limits;
  document.getElementById('limits').hidden = limitRows.length === 0;
  document.getElementById('limit-dials').replaceChildren(...limitRows.map(({ category, limit, spent, remaining }) => {
    const over = remaining < 0;
    return dial({
      label: category,
      detail: limit > 0 ? `${used(spent, limit)}% of ${formatIDR(limit)}` : 'no spending planned',
      figure: formatIDR(Math.abs(remaining)),
      unit: over ? 'over' : 'left',
      used: limit > 0 ? used(spent, limit) : (spent > 0 ? 100 : 0),
      tone: over ? 'is-over' : '',
      figureTone: over ? 'amount--out' : '',
    });
  }));
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];
const monthName = (month) => `${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

// One editor for a month's plan, opened from Settings for any month.
async function editMonthPlan(month) {
  const { income } = monthlyTotals(splitValid(state.txns).valid, month);
  const result = await monthPlanDialog({
    monthLabel: monthName(month),
    plan: state.plans[month],
    split: state.split,
    income,
    toCents: rupiahToCents,
    group: groupDigits,
    validate: (draft) => planBalance(draft, income, plainIDR),
  });
  if (result === undefined) return;
  // Read fresh rather than from state: the stored map is the source of
  // truth, and writing back a copy from before an import would undo it.
  const plans = { ...(await setting(MONTH_PLANS_KEY)) };
  if (result === null) delete plans[month];
  else plans[month] = validateMonthPlan(result);
  await db.putSetting(MONTH_PLANS_KEY, plans);
  await refresh();
}

document.getElementById('add-setup-go').addEventListener('click', () => {
  settingsNav?.select('accounts');
  showView('settings');
});

// Every budget control lives on Settings → Budget split; the Summary's card
// only shows the figures and points there.
// The page is picked before the view is shown, so it arrives with the view's
// slide rather than sliding in a second time inside it.
document.getElementById('budget-edit').addEventListener('click', () => {
  settingsNav?.select('split');
  showView('settings');
});

// One editor for every category's limit from a month on, opened for the
// month picked on Settings → Budget split.
async function editLimits(month) {
  const spending = sortByPosition(state.categories.filter((c) => c.kind !== 'income')).map((c) => c.name);
  // A limit left on a deleted category still shows on the card, so it is
  // offered here too, where it can be cleared.
  const names = [...new Set([...spending, ...limitsIn(state.limits, month).map((l) => l.category)])];
  const entered = await limitsDialog({
    monthLabel: monthName(month),
    rows: names.map((name) => ({ name, cents: limitFor(state.limits, name, month) })),
    toCents: rupiahToCents,
    group: groupDigits,
  });
  if (entered === undefined) return;
  // Read fresh, as editMonthPlan does: writing back a copy from before an
  // import would undo it.
  let limits = await setting(CATEGORY_LIMITS_KEY);
  for (const { name, cents } of entered) {
    if (cents !== limitFor(limits, name, month)) limits = setLimit(limits, name, month, cents);
  }
  await db.putSetting(CATEGORY_LIMITS_KEY, limits);
  await refresh();
}

const limitsPicker = attachMonthPicker({
  button: document.getElementById('limits-month-button'),
  input: document.getElementById('limits-month'),
  popup: document.getElementById('limits-month-popup'),
});
document.getElementById('limits-month').addEventListener('change', async (event) => {
  const month = event.target.value;
  limitsPicker.set('');
  if (month) await editLimits(month);
});

const planPicker = attachMonthPicker({
  button: document.getElementById('plan-month-button'),
  input: document.getElementById('plan-month'),
  popup: document.getElementById('plan-month-popup'),
});
document.getElementById('plan-month').addEventListener('change', async (event) => {
  const month = event.target.value;
  planPicker.set('');
  if (month) await editMonthPlan(month);
});

// A row's meta line is words in the UI face; any money or share inside it is
// a figure, set in the figure face and never broken across lines.
const figureSpan = (text) => {
  const span = document.createElement('span');
  span.className = 'row__figure';
  span.textContent = text;
  return span;
};

const describePlan = (plan) => (plan.mode === 'percent'
  ? [figureSpan(`${plan.fixed} / ${plan.flexible} / ${plan.savings}`)]
  : ['Fixed ', figureSpan(formatIDR(plan.fixed)), ' · Flexible ', figureSpan(formatIDR(plan.flexible))]);

function renderPlans() {
  const months = Object.keys(state.plans).sort().reverse();
  document.getElementById('plan-list').replaceChildren(...months.map((month) => {
    const item = document.createElement('li');
    item.className = 'row';
    const main = document.createElement('div');
    main.className = 'row__main';
    const title = document.createElement('span');
    title.className = 'row__title';
    title.textContent = monthName(month);
    const meta = document.createElement('span');
    meta.className = 'row__meta';
    meta.append(...describePlan(state.plans[month]));
    main.append(title, meta);
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'ghost';
    edit.textContent = 'Edit';
    edit.setAttribute('aria-label', `Edit the plan for ${monthName(month)}`);
    edit.addEventListener('click', () => editMonthPlan(month));
    item.append(main, edit);
    return item;
  }));
}

// Funds are edited one at a time, so the set is routinely mid-edit and not
// totalling 100. That is a state to report, not to throw on: allocateFunds
// would reject it and take the whole dashboard render down with it.
function renderFunds(model) {
  const note = document.getElementById('funds-note');
  const body = document.getElementById('funds');
  const { ready, empty, total } = model.funds;

  if (!ready) {
    body.replaceChildren();
    note.className = 'budget-note__warning';
    note.textContent = empty
      ? 'No savings funds defined. Add some in Settings to divide savings up.'
      : `Fund shares total ${total}%, not 100%. Fix them in Settings to see the split.`;
    return;
  }

  // Follows the period too, so the funds card cannot describe a different
  // span from the budget card sitting directly above it.
  const { period: month, year, rows: fundRows, yearTotal } = model.funds;

  // One bar for the split, then a table: what each fund gets in the period
  // on screen and what it has had so far this year, side by side, so the
  // two can be read across a row rather than hunted for in a sentence. The
  // bar is the only place the share is drawn; it steps one hue (savings
  // green) toward the card, like the spending ring.
  const yearView = state.filter.period === 'year';
  const FAINTEST = 25;
  const shade = (i) => {
    const strength = state.funds.length === 1 ? 100 : 100 - ((100 - FAINTEST) * i) / (state.funds.length - 1);
    return `color-mix(in srgb, var(--color-accent) ${strength.toFixed(1)}%, var(--color-muted))`;
  };

  const bar = document.createElement('div');
  bar.className = 'funds__bar';
  bar.setAttribute('aria-hidden', 'true');
  bar.append(...state.funds.map((fund, i) => {
    const part = document.createElement('i');
    part.style.flexGrow = String(fund.percent);
    part.style.background = shade(i);
    return part;
  }));

  const cell = (tag, text, className = '') => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = text;
    return node;
  };
  const money = (cents, extra = '', format = formatIDR) => cell('td', format(cents), `amount ${cents < 0 ? 'amount--out' : ''} ${extra}`.trim());
  // This period's figure stays exact: it is the amount someone moves into
  // the fund. The year is a running total, read for its size, so it takes
  // the short form ("Rp 16,3 jt") and gives the fund names the width.
  const yearMoney = (cents, extra) => money(cents, extra, (c) => compactIDR(c, COMPACT_COLUMN));

  const table = document.createElement('table');
  table.className = 'funds__table';
  const head = document.createElement('tr');
  head.append(cell('th', 'Fund', 'visually-hidden-cell'),
    cell('th', yearView ? state.month.slice(0, 4) : MONTH_ABBR[Number(state.month.slice(5, 7)) - 1]));
  if (!yearView) head.append(cell('th', String(year.year)));
  const thead = document.createElement('thead');
  thead.append(head);

  const tbody = document.createElement('tbody');
  tbody.append(...fundRows.map((fund, i) => {
    const row = document.createElement('tr');
    const name = document.createElement('th');
    name.scope = 'row';
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.background = shade(i);
    // The share is drawn by the bar, which a screen reader skips; said here.
    name.append(swatch, fund.name, cell('span', `, ${fund.percent}% of savings`, 'visually-hidden'));
    row.append(name, money(fund.period));
    if (!yearView) row.append(yearMoney(fund.year, 'funds__year'));
    return row;
  }));

  const totalRow = document.createElement('tr');
  totalRow.append(cell('th', 'Total'), money(month, month < 0 ? '' : 'amount--in'));
  if (!yearView) totalRow.append(yearMoney(yearTotal, 'funds__year'));
  const tfoot = document.createElement('tfoot');
  tfoot.append(totalRow);

  table.append(thead, tbody, tfoot);
  body.replaceChildren(bar, table);

  note.className = '';
  const counted = year.months.length;
  note.textContent = counted === 0
    ? `No income recorded in ${year.year} yet.`
    : `Year figures cover ${counted} month${counted === 1 ? '' : 's'} of ${year.year} with income recorded.`;
}

// One row of a plain label-and-figure list.
// Whole percent, but never "0%" for a slice that exists: a real category
// reading as nothing is worse than a slightly generous "<1%".
function sharePercent(part, whole) {
  if (!whole) return '';
  const pct = (part / whole) * 100;
  return pct > 0 && pct < 1 ? '<1%' : `${Math.round(pct)}%`;
}

function figureRow(label, value, { swatch, total, tone, share } = {}) {
  const row = document.createElement('div');
  row.className = `figures__row${total ? ' figures__row--total' : ''}`;
  const name = document.createElement('span');
  name.className = 'figures__label';
  if (swatch) {
    const chip = document.createElement('span');
    chip.className = 'swatch';
    chip.style.background = swatch;
    name.append(chip);
  }
  name.append(document.createTextNode(label));
  const figure = document.createElement('span');
  figure.className = `amount ${tone ?? ''}`;
  figure.textContent = value;
  if (share !== undefined) {
    // Proportions are not secret here (the slices already show them), so the
    // share stays readable while the amount beside it is masked.
    const pct = document.createElement('span');
    pct.className = 'figures__share';
    pct.textContent = share;
    row.append(name, pct, figure);
  } else {
    row.append(name, figure);
  }
  return row;
}

// One hue, as DESIGN.md asks of every chart: the four largest categories
// take the tone's --ring-1..4 steps (styles.css; each holds 3:1 on the card)
// and whatever chartSlices folded into Other (or a lone fifth category) is a
// grey drawn as a thinner ring, so it is told apart by shape as well as tone.
// Category colours stay on the List's rails — ten saturated hues on one ring
// was the noise this replaced. CSS variables resolve at paint time, so a tone
// switch needs no JavaScript.
const RING_STEPS = 4;
const sliceColour = (i) => (i < RING_STEPS ? `var(--ring-${i + 1})` : 'var(--ring-other)');

// The ring's hole fits about nine characters. "Rp 6.880.000" already spills
// into the slices, so the centre uses the short form a rupiah reader says
// aloud ("6,9 jt"); the legend underneath keeps every figure exact.
const COMPACT = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 });
// In a column, always one decimal, so "14,0 jt" lines up under "16,3 jt"
// instead of a bare "14 jt" breaking the decimal edge.
const COMPACT_COLUMN = new Intl.NumberFormat('id-ID', { notation: 'compact', minimumFractionDigits: 1, maximumFractionDigits: 1 });
function compactIDR(cents, format = COMPACT) {
  const exact = formatIDR(cents);
  return revealed() ? `Rp ${format.format(Math.round(cents / 100))}` : exact;
}

function renderPie(slices, colours, breakdown) {
  const pie = document.getElementById('pie');
  const total = slices.reduce((sum, b) => sum + b.total, 0);
  pie.hidden = total === 0;
  if (total === 0) {
    pie.replaceChildren();
    document.getElementById('pie-desc').textContent = '';
    return;
  }

  const SVG = 'http://www.w3.org/2000/svg';
  // Each slice is the same circle stroked with one dash. pathLength 100 makes
  // a dash's length its percentage, and the path starts at twelve and runs
  // clockwise, which is how a reader expects to pick up the largest first.
  // Neighbours are parted by a small gap rather than outlined: the hairline
  // strokes around every slice were half the noise.
  const R = 38;
  const WIDTH = 14;
  const gap = slices.length > 1 ? 1.2 : 0;
  const ring = `M 50 ${50 - R} a ${R} ${R} 0 1 1 0 ${2 * R} a ${R} ${R} 0 1 1 0 ${-2 * R}`;
  let at = 0;
  const shapes = slices.map(({ total: value }, i) => {
    const share = (value / total) * 100;
    const node = document.createElementNS(SVG, 'path');
    node.setAttribute('d', ring);
    node.setAttribute('pathLength', '100');
    node.setAttribute('fill', 'none');
    node.setAttribute('stroke', colours[i]);
    node.setAttribute('stroke-width', String(i < RING_STEPS ? WIDTH : WIDTH / 2));
    node.setAttribute('stroke-dasharray', `${Math.max(share - gap, 0.3).toFixed(2)} 100`);
    node.setAttribute('stroke-dashoffset', (-at).toFixed(2));
    at += share;
    return node;
  });
  const text = (y, value, cls, size) => {
    const node = document.createElementNS(SVG, 'text');
    node.setAttribute('x', '50');
    node.setAttribute('y', String(y));
    node.setAttribute('class', cls);
    // viewBox units, not CSS pixels: the chart scales with its width, so its
    // type does too, and none of these are sizes from the type ramp.
    node.setAttribute('font-size', size);
    node.textContent = value;
    return node;
  };
  // No percent on the ring: the legend beside it carries every share, and a
  // haloed number on each slice was the other half of the noise.
  pie.replaceChildren(
    ...shapes,
    text(46, state.filter.period === 'year' ? `Spent in ${state.month.slice(0, 4)}` : `Spent in ${MONTH_ABBR[Number(state.month.slice(5, 7)) - 1]}`, 'pie__caption', '6'),
    text(57, compactIDR(total), 'pie__total', '9'),
  );

  document.getElementById('pie-desc').textContent = 'Spending share: '
    + breakdown.map((b) => `${b.category} ${Math.round((b.total / total) * 100)}%`).join(', ') + '.';
}

// txns here is already filtered to rows with an integer amount (see refresh()),
// so none of the calls below can coerce a bad value into a string/NaN and no
// try/catch is needed: every section renders fully from clean data. Rows that
// failed that filter are passed separately, only to name them in the banner.
// The title bars on Add and List carry this month's net — income in minus
// spending out since the 1st, transfers excluded — rather than the all-time
// balance. It answers the question asked while recording: "how is this month
// going". Always the CALENDAR month, never the month a picker is on, so the
// figure means the same thing on every screen and every day.
const currentMonth = () => localMonth();

function headNet(slot, label, net, title) {
  const name = document.createElement('span');
  name.className = 'h1-meta__label';
  name.textContent = label;
  const value = document.createElement('span');
  value.className = `amount ${net > 0 ? 'amount--in' : net < 0 ? 'amount--out' : ''}`;
  value.textContent = formatAmount(net);
  slot.replaceChildren(name, value);
  slot.title = title;
}

function renderHeadNet(net) {
  const month = currentMonth();
  headNet(document.getElementById('head-balance'), MONTH_ABBR[Number(month.slice(5, 7)) - 1],
    net, 'Net this month: income minus spending since the 1st');
}

function renderSummary(model, accounts) {
  const { totals, breakdown, spentTotal, slices, balances, invalid: invalidTxns } = model;
  renderHeadNet(model.headNet);
  // Each card answers to its own eye (see inScope).
  inScope('budget', () => renderBudget(model));
  inScope('funds', () => renderFunds(model));
  inScope('balance', () => {
    document.getElementById('stat-income').textContent = formatIDR(totals.income);
    document.getElementById('stat-spent').textContent = formatIDR(-totals.spending);
    const net = document.getElementById('stat-net');
    document.querySelector('.stat--net .stat__label').textContent = model.netLabel;
    net.textContent = formatAmount(totals.net);
    net.className = `amount ${totals.net >= 0 ? 'amount--in' : 'amount--out'}`;
  });

  const colours = slices.map((_, i) => sliceColour(i));
  document.getElementById('bars-empty').hidden = breakdown.length > 0;
  inScope('spending', () => renderPie(slices, colours, breakdown));
  // The swatch makes this list the ring's legend, so the chart needs no
  // labels of its own. Other is followed by the categories it stands for, in
  // a quieter row with no swatch, so folding the ring never hides a figure.
  inScope('spending', () => document.getElementById('bars').replaceChildren(
    // No bar painted behind each row any more: the ring already draws the
    // proportions, and a second set of green blocks beside it doubled the
    // saturation the redesign was asked to take away.
    ...slices.flatMap((slice, i) => {
      const row = figureRow(slice.category, formatIDR(slice.total), { swatch: colours[i], share: sharePercent(slice.total, spentTotal) });
      if (i >= RING_STEPS) row.querySelector('.swatch').classList.add('swatch--other');
      return [row, ...slice.members.map(({ category, total }) => {
        const sub = figureRow(category, formatIDR(total), { share: sharePercent(total, spentTotal) });
        sub.classList.add('figures__row--sub');
        return sub;
      })];
    }),
  ));

  const total = model.balanceTotal;

  // Net answers "how did this month go"; Balance answers "what do I hold".
  // Showing only the first made the initial balance look lost, and folding
  // it into Net would have produced a figure that is neither, and that two
  // months could not be compared on.
  // Balance is a running total and belongs to no period, so it is the one
  // figure on the screen the toggle must NOT change.
  inScope('balance', () => {
    const balanceStat = document.getElementById('stat-balance');
    balanceStat.textContent = formatIDR(total);
    balanceStat.className = `amount ${total < 0 ? 'amount--out' : ''}`;
  });

  inScope('balances', () => document.getElementById('balances').replaceChildren(
    ...sortByPosition(accounts).map(({ name }) => {
      const found = balances.find((b) => b.account === name);
      return figureRow(name, formatIDR(found.balance), { tone: found.balance < 0 ? 'amount--out' : '' });
    }),
    figureRow('Total', formatIDR(total), { total: true, tone: total < 0 ? 'amount--out' : '' }),
  ));

  renderTrend(model.trend);

  const statusEl = document.getElementById('summary-status');
  if (invalidTxns.length) {
    statusEl.className = 'budget-note__warning';
    const label = invalidTxns.length === 1 ? 'transaction has' : 'transactions have';
    const list = invalidTxns
      .map((t) => [t && t.id, t && t.date, t && t.account].filter(Boolean).join(' '))
      .join('; ');
    statusEl.textContent =
      `${invalidTxns.length} ${label} an amount this app cannot read, so every figure below leaves ${invalidTxns.length === 1 ? 'it' : 'them'} out. `
      + `Fix or delete ${invalidTxns.length === 1 ? 'it' : 'them'} on the List tab: ${list}.`;
  } else {
    statusEl.className = '';
    statusEl.textContent = '';
  }
}

function renderTrend(points) {
  const svg = document.getElementById('trend');
  const values = points.map((p) => p.net);
  const high = Math.max(...values, 0);
  const low = Math.min(...values, 0);
  const span = high - low || 1;
  const y = (value) => 75 - ((value - low) / span) * 70;
  const x = (index) => (index / Math.max(points.length - 1, 1)) * 300;

  const line = points.map((point, index) => `${x(index)},${y(point.net)}`).join(' ');
  const zero = y(0);

  svg.innerHTML = `
    <line x1="0" y1="${zero}" x2="300" y2="${zero}" stroke="var(--color-border)" stroke-width="1"/>
    <polyline points="${line}" fill="none" stroke="var(--color-primary)" stroke-width="2"
              stroke-linejoin="round" stroke-linecap="round"/>
    ${points.map((point, index) =>
      `<circle cx="${x(index)}" cy="${y(point.net)}" r="3"
               fill="${point.net >= 0 ? 'var(--color-accent)' : 'var(--color-destructive)'}"/>`).join('')}
  `;

  document.getElementById('trend-desc').textContent =
    'Net by month: ' + points.map((p) => `${p.month} ${formatIDR(p.net)}`).join(', ') + '.';
}

// One eye per title bar, all in step: hiding on one screen and finding the
// figures bare on the next would make the control untrustworthy. That eye is
// the master. Each Summary card and the List's rows have an eye of their own
// that overrides it for that section until the master is next tapped.
const masterToggles = document.querySelectorAll('h1 .privacy-toggle');
const sectionToggles = document.querySelectorAll('.privacy-toggle--section');
function paintEye(button, on, label) {
  button.setAttribute('aria-pressed', String(on));
  button.setAttribute('aria-label', label);
  button.querySelector('use').setAttribute('href', on ? '#i-eye' : '#i-eye-closed');
}
function paintPrivacy() {
  // Mixed: a section eye disagrees with the master, so the title bar says so.
  const mixed = Object.values(state.sections).some((v) => v !== null && v !== state.reveal);
  for (const button of masterToggles) {
    if (mixed) {
      paintEye(button, true, 'Some amounts showing. Hide all amounts');
      button.setAttribute('aria-pressed', 'mixed');
    } else paintEye(button, state.reveal, state.reveal ? 'Hide all amounts' : 'Show all amounts');
  }
  for (const button of sectionToggles) {
    const on = revealed(button.dataset.scope);
    paintEye(button, on, `${on ? 'Hide' : 'Show'} amounts in ${button.dataset.name}`);
  }
}
const anyRevealed = () => state.reveal || Object.values(state.sections).some(Boolean);

async function setReveal(reveal) {
  if (reveal && !(await unlock())) return;
  state.reveal = reveal;
  for (const key of Object.keys(state.sections)) state.sections[key] = null;
  paintPrivacy();
  refresh();
}
async function toggleSection(scope) {
  const showing = revealed(scope);
  if (!showing && !(await unlock())) return;
  state.sections[scope] = !showing;
  paintPrivacy();
  refresh();
}
// From mixed, the tap hides everything: the safe way out.
for (const button of masterToggles) button.addEventListener('click', () => setReveal(!anyRevealed()));
for (const button of sectionToggles) button.addEventListener('click', () => toggleSection(button.dataset.scope));

// Leaving the app (home button, app switcher, screen off) hides them again,
// so the app-switcher thumbnail and the next unlock both show nothing. With
// "ask again after leaving the app", leaving is also what re-arms the PIN.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'hidden') return;
  if (readPin()?.ask === ASK_LEAVE) unlockedAt = 0;
  if (anyRevealed() && hidesOnOpen()) setReveal(false);
});

// ---- PIN ----------------------------------------------------------------
// Optional, device-only, and checked only on the way from hidden to shown
// (pin.js has the reasoning). When it was last entered correctly, for the
// "once" choices; in memory, so a relaunch asks again.
let unlockedAt = 0;

// "Shown" on open is a per-device choice, kept beside the PIN in
// localStorage so sync never carries it. A PIN overrides it: opening shown
// would walk straight past the PIN.
const OPEN_MODE_KEY = 'clengan-open-mode';
function hidesOnOpen() {
  try { if (localStorage.getItem(OPEN_MODE_KEY) !== 'shown') return true; } catch { return true; }
  return Boolean(readPin());
}

function readPin() {
  let pin = null;
  try { pin = JSON.parse(localStorage.getItem(PIN_KEY)); } catch { return null; }
  if (!pin || !pin.hash || !pin.salt) return null;
  // "Forgot the PIN?" removes it once its hour is up.
  if (pin.resetAt && Date.now() >= pin.resetAt) {
    writePin(null);
    return null;
  }
  return pin;
}
function writePin(pin) {
  try {
    if (pin) localStorage.setItem(PIN_KEY, JSON.stringify(pin));
    else localStorage.removeItem(PIN_KEY);
  } catch { /* private mode: the PIN simply does not stick */ }
}
// The lockout is stored too, or reloading the page would reset the count.
function readLock() {
  try { return JSON.parse(localStorage.getItem(PIN_LOCK_KEY)) ?? { fails: 0, until: 0 }; } catch { return { fails: 0, until: 0 }; }
}
function writeLock(lock) {
  try { localStorage.setItem(PIN_LOCK_KEY, JSON.stringify(lock)); } catch { /* as above */ }
}

// Asks for the current PIN. Resolves true once it is entered correctly (or
// when there is none), false when dismissed. Wrong tries count toward the
// lockout, and while locked even the right PIN is refused.
async function askPin({ title, confirmLabel }) {
  const pin = readPin();
  if (!pin) return true;
  const entered = await promptDialog({
    title,
    label: 'PIN',
    confirmLabel,
    pin: true,
    validate: async (value) => {
      const lock = readLock();
      const now = Date.now();
      if (now < lock.until) return `Too many wrong tries. Try again in ${waitText(lock.until - now)}.`;
      if (!isPin(value)) return 'Enter the four digits.';
      if (await hashPin(value, pin.salt) === pin.hash) {
        writeLock({ fails: 0, until: 0 });
        // The right PIN is proof enough to cancel a pending "Forgot".
        if (pin.resetAt) {
          delete pin.resetAt;
          writePin(pin);
        }
        return null;
      }
      const fails = lock.fails + 1;
      const wait = lockFor(fails);
      writeLock({ fails, until: wait ? now + wait : 0 });
      if (wait) return `Wrong PIN. Locked for ${waitText(wait)}.`;
      const left = FREE_TRIES - fails;
      return `Wrong PIN. ${left} ${left === 1 ? 'try' : 'tries'} left before a lockout.`;
    },
  });
  renderPinSetting();
  if (entered === null) return false;
  unlockedAt = Date.now();
  return true;
}

function unlock() {
  // Redrawn first: reading the PIN is also what retires an expired "Forgot".
  renderPinSetting();
  if (!pinNeeded(readPin(), unlockedAt, Date.now())) return true;
  return askPin({ title: 'Enter your PIN', confirmLabel: 'Show amounts' });
}

// Settings → Privacy.
const pinStatus = document.getElementById('pin-status');
const pinSay = (text, tone = 'is-ok') => { pinStatus.className = tone; pinStatus.textContent = text; };
const clock = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

function renderPinSetting() {
  const pin = readPin();
  document.getElementById('pin-off').hidden = Boolean(pin);
  document.getElementById('pin-on').hidden = !pin;
  // Not setTileState: this runs at load, above where that is defined.
  document.getElementById('state-pin').textContent = !pin ? 'No PIN' : pin.resetAt ? `PIN removed at ${clock(pin.resetAt)}` : 'PIN on';
  const shown = !hidesOnOpen();
  for (const radio of document.querySelectorAll('input[name="open-mode"]')) {
    radio.checked = radio.value === (shown ? 'shown' : 'hidden');
    radio.disabled = Boolean(pin);
  }
  document.getElementById('open-mode-pin').hidden = !pin;
  if (!pin) return;
  for (const radio of document.querySelectorAll('input[name="pin-ask"]')) radio.checked = radio.value === (pin.ask || ASK_EVERY);
  document.getElementById('pin-minutes').value = pin.minutes || DEFAULT_MINUTES;
  document.getElementById('pin-forgot').textContent = pin.resetAt ? 'Keep the PIN' : 'Forgot the PIN?';
}

// Typed twice, because a PIN mistyped once on the way in is a PIN nobody knows.
async function choosePin() {
  const first = await promptDialog({
    title: 'Choose a PIN', body: 'Four digits. Showing amounts will ask for them.', label: 'New PIN',
    pin: true, confirmLabel: 'Next', validate: (value) => (isPin(value) ? null : 'Use exactly four digits.'),
  });
  if (first === null) return null;
  const again = await promptDialog({
    title: 'Enter the PIN again', label: 'New PIN', pin: true, confirmLabel: 'Save PIN',
    validate: (value) => (value === first ? null : 'That does not match the first one. Try again.'),
  });
  return again;
}

async function savePin(digits, keep = {}) {
  const salt = newSalt();
  writePin({ salt, hash: await hashPin(digits, salt), ask: keep.ask || ASK_EVERY, minutes: keep.minutes || DEFAULT_MINUTES });
  writeLock({ fails: 0, until: 0 });
}

document.getElementById('pin-set').addEventListener('click', async () => {
  const digits = await choosePin();
  if (digits === null) { pinSay('No PIN was set.', ''); return; }
  await savePin(digits);
  // Just typed twice: that counts as entered for the "once" choices.
  unlockedAt = Date.now();
  renderPinSetting();
  pinSay('PIN set. Showing amounts now asks for it.');
});

document.getElementById('pin-change').addEventListener('click', async () => {
  if (!(await askPin({ title: 'Enter your current PIN', confirmLabel: 'Continue' }))) { pinSay('The PIN was not changed.', ''); return; }
  const digits = await choosePin();
  if (digits === null) { pinSay('The PIN was not changed.', ''); return; }
  await savePin(digits, readPin() ?? {});
  renderPinSetting();
  pinSay('PIN changed.');
});

document.getElementById('pin-remove').addEventListener('click', async () => {
  if (!(await askPin({ title: 'Enter your PIN to remove it', confirmLabel: 'Remove PIN' }))) { pinSay('The PIN was not removed.', ''); return; }
  writePin(null);
  writeLock({ fails: 0, until: 0 });
  renderPinSetting();
  pinSay('PIN removed. Showing amounts no longer asks for one.');
});

// Without the PIN the only way out is to wait, so the lockout still means
// something: anyone can press this, but then has to hold the phone an hour.
document.getElementById('pin-forgot').addEventListener('click', async () => {
  const pin = readPin();
  if (!pin) return;
  if (pin.resetAt) {
    delete pin.resetAt;
    writePin(pin);
    renderPinSetting();
    pinSay('The PIN stays.');
    return;
  }
  const ok = await confirmDialog({
    title: 'Remove the PIN in an hour',
    body: 'Without the PIN, the way to remove it is to wait. In one hour it is removed, and amounts can be shown without it.\n\nEntering the right PIN before then, or pressing Keep the PIN, cancels this.',
    confirmLabel: 'Start the hour',
  });
  if (!ok) return;
  pin.resetAt = Date.now() + RESET_DELAY;
  writePin(pin);
  renderPinSetting();
  pinSay(`The PIN will be removed at ${clock(pin.resetAt)}.`);
});

// The frequency is saved the moment it is picked. It needs no PIN: choosing
// how often to be asked reveals nothing by itself.
document.querySelector('.pin-ask').addEventListener('change', (event) => {
  const pin = readPin();
  if (!pin) return;
  if (event.target.name === 'pin-ask') pin.ask = event.target.value;
  if (event.target.id === 'pin-minutes') {
    const minutes = Math.round(Number(event.target.value));
    pin.minutes = Number.isFinite(minutes) ? Math.min(240, Math.max(1, minutes)) : DEFAULT_MINUTES;
    event.target.value = pin.minutes;
  }
  writePin(pin);
  pinSay('Saved.');
});
renderPinSetting();
for (const radio of document.querySelectorAll('input[name="open-mode"]')) {
  radio.addEventListener('change', () => {
    try { localStorage.setItem(OPEN_MODE_KEY, radio.value); } catch { /* private mode: stays hidden */ }
    renderPinSetting();
  });
}
if (!hidesOnOpen()) state.reveal = true;
paintPrivacy();

async function refresh() {
  const [txns, accounts, categories, funds, split, defaultAccount] = await Promise.all([
    db.allTransactions(), db.allAccounts(), db.allCategories(), db.allFunds(),
    setting('split'), setting('default-account'),
  ]);
  state.plans = await setting(MONTH_PLANS_KEY);
  state.limits = await setting(CATEGORY_LIMITS_KEY);
  renderPlans();
  state.defaultAccount = defaultAccount;
  state.categories = categories;
  // Derived once per refresh, over the user's own category order plus the
  // reserved Transfer name, so every row's tag comes from one shared set and
  // two categories can never end up sharing a code.
  state.codes = categoryCodes([...sortByPosition(categories).map((c) => c.name), TRANSFER_CATEGORY]);
  // Biggest share first. The list is read to answer "where is most of my
  // savings going", and alphabetical order buries the answer. Sorted once
  // here so the Settings list, the Summary table and allocateFunds all agree
  // — allocate hands the rounding remainder to the LAST share, so a display
  // that sorted separately would move the odd cent to a different fund than
  // the one shown holding it.
  state.funds = [...funds].sort((a, b) => b.percent - a.percent || a.name.localeCompare(b.name));
  state.split = split;
  await fillPickers();
  // Kept so the search can re-render the List without a database round trip.
  // Narrowing as you type is six IndexedDB reads per keystroke otherwise, to
  // fetch rows that have not changed since the previous letter.
  state.txns = txns;
  renderList(txns);
  chat?.paint();
  paintSaved();
  renderBackupState(txns);

  // The List view (renderList above) needs every row, including corrupt ones,
  // so its per-row placeholder (Task 6) can surface them individually. The
  // dashboard instead partitions once here and computes every total, bar,
  // balance and trend point from valid rows only, so one bad row can't poison
  // a shared value (e.g. `spending += 'lots'` silently string-concatenating)
  // or leave sections mid-render at different states of the data.
  try {
    renderSummary(dashboardModel(txns, {
      accounts, categories: state.categories, funds: state.funds, split: state.split,
      plans: state.plans, limits: state.limits, period: state.filter.period, month: state.month,
      today: currentMonth(), account: state.filter.account, bucket: state.filter.bucket,
    }), accounts);
    await renderAccounts(accounts);
    renderCategories(categories);
    renderDefaultAccount(accounts);
    renderFundList(funds);
    renderSplit(split);
    const rules = await db.allRecurring();
    renderRecurringList(rules);
    renderTileStates(accounts, categories, funds, split, rules);
  } catch (error) {
    // A render failure used to fail silently (an unhandled rejection with
    // nothing on screen). Surface it instead of leaving a half-painted or
    // stale dashboard with no indication anything went wrong.
    const summaryStatus = document.getElementById('summary-status');
    summaryStatus.className = 'budget-note__warning';
    summaryStatus.textContent = 'The Summary could not be drawn. Your transactions are unaffected.';
    await alertDialog({
      title: 'Summary could not be drawn',
      body: `Your transactions are stored and unaffected; only this view failed. The List tab still shows every row.\n\nThe reason given was: ${error.message}`,
    });
  }
}

const ioStatus = document.getElementById('io-status');

// The reminder and the tile's own line read the same two settings, so the
// Add screen and Settings cannot disagree about when the last backup was.
async function renderBackupState(txns) {
  const [lastBackup, snoozedUntil] = await Promise.all([
    setting(LAST_BACKUP_KEY), setting(BACKUP_SNOOZE_KEY),
  ]);
  const oldestDate = txns.reduce((min, t) => (!min || t.date < min ? t.date : min), null);
  const { due, age } = backupReminder({
    now: Date.now(), lastBackup, snoozedUntil, txnCount: txns.length, oldestDate,
  });
  setTileState('state-io', backupAgeText(age));
  const nudge = document.getElementById('backup-nudge');
  nudge.hidden = !due;
  // A snooze is cleared by an export, so one still stored means "Later" was
  // already tapped since the last backup: the reminder stays, in one line.
  // Before the first backup it is one line too: a new user's first look at
  // Add should be the form, not a paragraph about losing data.
  const compact = snoozedUntil !== null || lastBackup === null;
  nudge.classList.toggle('is-compact', compact);
  if (due && compact) {
    document.getElementById('backup-nudge-text').textContent = age === null ? 'Never backed up' : `Last backup ${age} days ago`;
  } else if (due) {
    document.getElementById('backup-nudge-text').textContent = age === null
      ? 'Your records are only on this phone and have never been backed up. Export a copy so a cleared browser or a lost phone does not take them.'
      : `Your last backup was ${age} days ago. Export a fresh copy so the entries since then are not only on this phone.`;
  }
}

document.getElementById('backup-nudge-export').addEventListener('click', () => {
  document.getElementById('export-button').click();
});

document.getElementById('backup-nudge-later').addEventListener('click', async () => {
  await db.putSetting(BACKUP_SNOOZE_KEY, Date.now() + SNOOZE_DAYS * 24 * 60 * 60 * 1000);
  renderBackupState(state.txns);
});

// Persistence is asked for once per launch and reported in the tile. A
// browser that says no is told plainly: then the backup is the only copy
// that is safe, and the user should know that rather than assume otherwise.
requestPersistence().then((granted) => {
  document.getElementById('storage-status').textContent = granted === true
    ? 'This browser has agreed to keep your records. Clearing site data or losing the phone still erases them, so keep a backup.'
    : granted === false
      ? 'This browser may clear your records if the phone runs low on space. Installing the app to your home screen usually stops that. Keep a backup either way.'
      : 'This browser cannot promise to keep your records. Keep a backup.';
});

document.getElementById('export-button').addEventListener('click', async () => {
  try {
    const [txns, accounts, categories, funds, recurring] = await Promise.all([
      db.allTransactions(), db.allAccounts(), db.allCategories(), db.allFunds(), db.allRecurring(),
    ]);
    // Raw, not repaired: a backup keeps exactly what is stored. EXPORT_KEYS
    // (prefs.js) leaves device-only settings out.
    const settings = await Promise.all(EXPORT_KEYS.map(async (key) => ({ key, value: await db.getSetting(key, SETTINGS[key].fallback) })));
    exportXlsx(txns, accounts, { categories, funds, settings, recurring });
    // Only after the file was written: a failed export must not reset the
    // clock and silence the reminder for another month.
    await db.putSetting(LAST_BACKUP_KEY, Date.now());
    await db.putSetting(BACKUP_SNOOZE_KEY, null);
    renderBackupState(txns);
    const unreadable = splitValid(txns).invalid.length;
    ioStatus.className = 'is-ok';
    ioStatus.textContent = unreadable
      ? `Exported. ${unreadable} row${unreadable === 1 ? '' : 's'} had an unreadable amount — fix the raw value in the file and re-import.`
      : 'Exported.';
  } catch (error) {
    ioStatus.className = 'budget-note__warning';
    ioStatus.textContent = 'The export did not finish.';
    await alertDialog({
      title: 'Export did not finish',
      body: `Nothing on this device changed, so your data is intact. The file was not written.\n\nThe reason given was: ${error.message}`,
    });
  }
});

document.getElementById('import-input').addEventListener('change', async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  try {
    const { rows, accounts, sheetName, categories, funds, settings, recurring } = await importXlsx(file);
    // One transaction (db.fileBatch): everything in the file lands, or nothing
    // does. A backup names its own accounts with their real opening balances,
    // so those replace what is here; a row naming an account in another
    // casing ("bank" for "Bank") is filed against the one account.
    //
    // Everything that is not money is restored only where the file carried a
    // sheet for it. A null means the file is older than that sheet, so what
    // is on the device stands. All additive: restoring onto a populated device
    // adopts what the file names and leaves the rest.
    const restored = [];
    if (categories) restored.push(countOf(categories.length, 'category', 'categories'));
    if (funds) restored.push(countOf(funds.length, 'fund'));
    if (settings) restored.push(countOf(settings.length, 'setting'));
    if (recurring) restored.push(countOf(recurring.length, 'rule'));
    await db.fileBatch({
      accounts: accounts.map((a) => ({ ...a, replaceBalance: true })),
      categories: (categories ?? []).map(({ position, ...rest }) => (position === undefined ? rest : { ...rest, position })),
      funds: funds ?? [],
      settings: settings ?? [],
      recurring: recurring ?? [],
      rows,
    });
    ioStatus.className = 'is-ok';
    // 0 rows is valid (an empty database backs up to an empty sheet), but
    // naming the sheet makes it obvious if the user actually picked the
    // wrong file or the data sits on a different sheet than expected.
    const alongside = restored.length ? `, plus ${restored.join(', ')}` : '';
    ioStatus.textContent = rows.length === 0
      ? `Imported 0 transactions from sheet "${sheetName}"${alongside}.`
      : `Imported ${rows.length} transactions${alongside}.`;
    await refresh();
  } catch (error) {
    ioStatus.className = 'budget-note__warning';
    ioStatus.textContent = 'The import was stopped. Nothing changed.';
    await alertDialog({
      title: 'Import stopped',
      body: `Nothing was changed, so the file can be corrected and imported again.\n\nThe reason given was: ${error.message}`,
    });
  }
  event.target.value = '';
});

const plannerStatus = document.getElementById('planner-status');

document.getElementById('planner-input').addEventListener('change', async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  const account = document.getElementById('planner-account').value.trim();
  if (!account) {
    plannerStatus.className = 'budget-note__warning';
    plannerStatus.textContent = 'Name the account these rows belong to first.';
    event.target.value = '';
    return;
  }
  try {
    const { rows, categories, problems, months } = await importPlanner(file, account);
    if (rows.length === 0) throw new Error('found month sheets but no ledger rows in them');

    const detail = problems.length
      ? `\n\n${problems.length} row${problems.length === 1 ? ' needs' : 's need'} adjusting before it can be filed:\n${problems.slice(0, 8).join('\n')}`
      : '';
    const ok = await confirmDialog({
      title: 'Import this planner',
      body: `${rows.length} row${rows.length === 1 ? '' : 's'} from ${months.join(', ')}, filed under "${account}". `
        + 'They are added to what is already here, not put in its place.' + detail,
      confirmLabel: 'Import',
    });
    if (!ok) {
      plannerStatus.className = '';
      plannerStatus.textContent = 'Import cancelled. Nothing was changed.';
      return;
    }

    // One transaction: the rows go under the account named (an existing one
    // in any casing, rather than a near-duplicate), and every category the
    // planner names is a spending category. Which of its two ledgers a row
    // sat in is carried on the ROW, so a category listed under both survives.
    await db.fileBatch({
      accounts: [{ name: account, opening_balance: 0 }],
      categories: [...categories.keys()].map((name) => ({ name, kind: 'expense' })),
      rows: rows.map((row) => ({ ...row, account })),
    });

    plannerStatus.className = 'is-ok';
    plannerStatus.textContent = problems.length
      ? `Imported ${rows.length} rows and ${categories.size} categories. ${problems.length} row${problems.length === 1 ? ' was' : 's were'} adjusted — check the List view.`
      : `Imported ${rows.length} rows and ${categories.size} categories.`;
    await refresh();
  } catch (error) {
    plannerStatus.className = 'budget-note__warning';
    plannerStatus.textContent = 'The import was stopped. Nothing changed.';
    await alertDialog({
      title: 'Planner import stopped',
      body: `Nothing was changed, so the workbook can be corrected and imported again.\n\nThe reason given was: ${error.message}`,
    });
  }
  event.target.value = '';
});

const splitForm = document.getElementById('split-form');
const splitStatus = document.getElementById('split-status');
const splitFields = { fixed: 'split-fixed', flexible: 'split-flexible', savings: 'split-savings' };

// Refresh runs after every save, so writing the stored values back into the
// inputs while one is focused would fight the user mid-keystroke.
// The Settings tiles answer their own question on the face, so the common
// ones — how many accounts, what is the split — need no opening at all.
// Every value here is already in hand from the refresh; nothing is read twice.
const setTileState = (id, text) => {
  const node = document.getElementById(id);
  if (node) node.textContent = text;
};

const countOf = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function renderTileStates(accounts, categories, funds, split, rules = []) {
  setTileState('state-accounts', accounts.length === 0
    ? 'None yet — add one first'
    : countOf(accounts.length, 'account'));
  setTileState('state-categories', categories.length === 0
    ? 'None yet'
    : countOf(categories.length, 'category', 'categories'));
  setTileState('state-funds', funds.length === 0
    ? 'None yet'
    : countOf(funds.length, 'fund'));
  setTileState('state-split', `${split.fixed} / ${split.flexible} / ${split.savings}`);
  setTileState('state-recurring', rules.length === 0
    ? 'None yet'
    : countOf(rules.length, 'rule'));
  renderToneState();
}

// Read from the DOM rather than closing over the `themeSelect` const declared
// near the bottom of this file: renderTileStates runs from refresh(), and a
// const is in its temporal dead zone until its own line has executed.
function renderToneState() {
  const select = document.getElementById('theme-select');
  const tone = select.selectedOptions[0];
  setTileState('state-theme', tone ? tone.textContent : '');
}

function renderSplit(split) {
  if (splitForm.contains(document.activeElement)) return;
  for (const [key, id] of Object.entries(splitFields)) {
    document.getElementById(id).value = split[key];
  }
  showSplitBalance();
}

const readSplit = () => Object.fromEntries(
  Object.entries(splitFields).map(([key, id]) => [key, Number(document.getElementById(id).value)]),
);

// The running total tells the user where they are while the set is mid-edit,
// and the save button says whether it will be accepted. Both come from the
// one call, so they cannot disagree.
function showSplitBalance() {
  const { ok, message } = splitBalance(readSplit());
  splitStatus.className = ok ? '' : 'budget-note__warning';
  splitStatus.textContent = message;
  splitForm.querySelector('button[type="submit"]').disabled = !ok;
}

for (const id of Object.values(splitFields)) {
  document.getElementById(id).addEventListener('input', showSplitBalance);
}

splitForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const split = readSplit();
  try {
    validateSplit(split);
  } catch (error) {
    splitStatus.className = 'budget-note__warning';
    splitStatus.textContent = error.message;
    return;
  }
  await db.putSetting('split', split);
  // After the refresh, not before: renderSplit repaints the fields and calls
  // showSplitBalance, which would overwrite this the moment it appeared.
  await refresh();
  splitStatus.className = '';
  splitStatus.textContent = `Saved. Fixed ${split.fixed}%, flexible ${split.flexible}%, savings ${split.savings}%.`;
});

const fundStatus = document.getElementById('fund-status');

document.getElementById('fund-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = document.getElementById('fund-name').value.trim();
  const percent = Number(document.getElementById('fund-percent').value);
  if (!name) return;
  if (!Number.isFinite(percent) || percent < 0) {
    fundStatus.className = 'budget-note__warning';
    fundStatus.textContent = 'A share cannot be negative. Enter zero or more.';
    return;
  }
  await db.putFund(name, percent);
  event.target.reset();
  await refresh();
});

const recurringStatus = document.getElementById('recurring-status');

function syncRecurringKind() {
  const kind = document.getElementById('recurring-kind').value;
  document.getElementById('recurring-bucket-wrap').hidden = kind !== 'expense';
  fillSelect(
    document.getElementById('recurring-category'),
    categoryOptions(state.categories, state.usedCategories, kind),
    'No category',
    { optional: true },
  );
}
document.getElementById('recurring-kind').addEventListener('change', syncRecurringKind);

document.getElementById('recurring-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = document.getElementById('recurring-name').value.trim();
  const kind = document.getElementById('recurring-kind').value;
  const draft = draftAmount(kind, document.getElementById('recurring-amount').value, document.getElementById('recurring-bucket').value);
  const account = document.getElementById('recurring-account').value;
  const day = Number(document.getElementById('recurring-day').value);
  if (!name) return;
  if (draft.error) {
    recurringStatus.className = 'budget-note__warning';
    recurringStatus.textContent = draft.error;
    return;
  }
  if (!account) {
    recurringStatus.className = 'budget-note__warning';
    recurringStatus.textContent = 'Choose the account this comes from.';
    return;
  }
  try {
    await db.putRecurring({
      id: crypto.randomUUID(),
      name,
      // Signed at rest, the same as a transaction, so exactly one place
      // decides the sign.
      amount: draft.amount,
      account,
      category: document.getElementById('recurring-category').value,
      bucket: draft.bucket,
      note: '',
      day: Math.min(31, Math.max(1, day)),
      // Never null on a new rule. A null would read as "has never run" and
      // make this month immediately due, filing a payment the moment the rule
      // is saved — exactly the surprise the confirm step exists to stop. The
      // current month is already accounted for; the next one is the first.
      last_run: localMonth(),
      active: true,
    });
  } catch (error) {
    // A rejected write used to leave the form looking untouched: no row, no
    // message, nothing to retry. Silence is the worst answer a save can give.
    recurringStatus.className = 'budget-note__warning';
    recurringStatus.textContent = `The rule was not saved: ${error.message}`;
    return;
  }
  event.target.reset();
  syncRecurringKind();
  recurringStatus.className = 'is-ok';
  recurringStatus.textContent = `Saved. "${name}" is offered from next month.`;
  await refresh();
});

function renderRecurringList(rules) {
  const list = document.getElementById('recurring-list');
  list.replaceChildren(...rules.map((rule) => {
    const item = document.createElement('li');
    item.className = 'row';
    const main = document.createElement('div');
    main.className = 'row__main';
    const title = document.createElement('span');
    title.className = 'row__title';
    title.textContent = rule.name;
    const meta = document.createElement('span');
    meta.className = 'row__meta';
    const type = rule.amount < 0 ? BUCKET_LABELS[rule.bucket] ?? 'No type' : '';
    meta.textContent = [`Day ${rule.day}`, rule.account, rule.category, type].filter(Boolean).join(' · ');
    main.append(title, meta);

    const amount = document.createElement('span');
    amount.className = `amount ${rule.amount > 0 ? 'amount--in' : 'amount--out'}`;
    amount.textContent = formatAmount(rule.amount);

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'ghost';
    remove.textContent = 'Delete';
    remove.setAttribute('aria-label', `Delete the rule ${rule.name}`);
    remove.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: `Delete "${rule.name}"`,
        body: 'The rule stops being offered. Transactions it already filed stay '
          + 'exactly where they are — they are ordinary rows now.',
        confirmLabel: 'Delete',
      });
      if (!ok) return;
      await db.deleteRecurring(rule.id);
      await refresh();
    });

    item.append(main, amount, remove);
    return item;
  }));
}

// Runs once per load, after the first refresh has filled state. Everything it
// would file is put in front of the user first: a rule is a standing intention,
// not a standing authorisation to write to the ledger.
let askedAboutDue = false;
async function offerDueRecurring() {
  if (askedAboutDue) return;
  askedAboutDue = true;
  let rules = await db.allRecurring();
  const untyped = rules.filter(needsType);
  if (untyped.length) {
    const types = await recurringTypesDialog(untyped);
    try {
      for (const { rule, bucket } of types ?? []) await db.putRecurring({ ...rule, bucket });
    } catch (error) {
      await alertDialog({
        title: 'Types not saved',
        body: `You will be asked again next time. The reason given was: ${error.message}`,
      });
    }
    // One left without a Type is not offered below; it is asked about next time.
    rules = (await db.allRecurring()).filter((rule) => !needsType(rule));
    if (types) await refresh();
  }
  // Local, like state.month: toISOString is UTC, a day behind in Jakarta until 7am.
  const due = dueOccurrences(rules, toISO(new Date()));
  if (due.length === 0) return;

  const lines = due.map(({ rule, date }) => `${date}  ${rule.name}  ${formatAmount(rule.amount)}`);
  const ok = await confirmDialog({
    title: due.length === 1 ? '1 recurring payment is due' : `${due.length} recurring payments are due`,
    body: `${lines.join('\n')}\n\nAdding these files them as ordinary transactions, `
      + 'which you can edit or delete afterwards. Skipping changes nothing, and '
      + 'they are offered again next time.',
    confirmLabel: 'Add them',
  });
  if (!ok) return;

  try {
    await db.fileRecurring(due.map((occurrence) => occurrenceToRow(occurrence, crypto.randomUUID())), runStamps(due));
  } catch (error) {
    await alertDialog({
      title: 'Recurring payments not added',
      body: `Nothing was saved, and they will be offered again next time. The reason given was: ${error.message}`,
    });
    return;
  }
  await refresh();
}

// The running total is the whole point of this list: a fund set only pays
// out at exactly 100%, and the user gets there by editing one row at a time.
// Showing the total after every edit is what makes that reachable without
// the app refusing the intermediate states.
function renderFundList(funds) {
  const total = funds.reduce((sum, f) => sum + f.percent, 0);
  document.getElementById('fund-list').replaceChildren(...funds.map(({ name, percent }) => {
    const item = document.createElement('li');
    item.className = 'row';
    const main = document.createElement('div');
    main.className = 'row__main';
    main.textContent = name;
    const value = document.createElement('span');
    value.className = 'amount';
    value.textContent = `${percent}%`;

    const remove = document.createElement('button');
    remove.className = 'row__delete';
    remove.type = 'button';
    remove.innerHTML = TRASH_ICON;
    remove.setAttribute('aria-label', `Delete fund ${name}`);
    remove.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: `Remove ${name}`,
        body: `Its ${percent}% share is freed up. Savings stops dividing until the remaining funds total 100% again, and Settings will say so.`,
        confirmLabel: 'Remove',
        danger: true,
      });
      if (!ok) return;
      await db.deleteFund(name);
      await refresh();
    });

    item.append(main, value, remove);
    return item;
  }));

  const balanced = Math.round(total) === 100;
  fundStatus.className = balanced ? '' : 'budget-note__warning';
  fundStatus.textContent = balanced
    ? 'Shares total 100%.'
    : `Shares total ${total}%. Savings will not divide until this is 100%.`;
}

const categoryStatus = document.getElementById('category-status');

document.getElementById('category-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = document.getElementById('category-name').value.trim();
  if (!name) return;
  await db.putCategory(name, { kind: document.getElementById('category-kind').value });
  event.target.reset();
  categoryStatus.className = 'is-ok';
  categoryStatus.textContent = `Saved ${name}.`;
  await refresh();
});

function renderCategories(categories) {
  // Two groups, and the group a row sits in IS its kind. That removed the
  // Kind dropdown from every row, which is what was squeezing the name onto
  // two lines — the setting is now expressed by position rather than by a
  // control that has to be read one row at a time.
  const sorted = sortByPosition(categories);
  for (const kind of CATEGORY_KINDS) {
    const inGroup = sorted.filter((c) => (c.kind === 'income') === (kind === 'income'));
    const names = inGroup.map((c) => c.name);
    document.getElementById(`category-empty-${kind}`).hidden = inGroup.length > 0;
    document.getElementById(`category-list-${kind}`).replaceChildren(
      ...inGroup.map((category) => categoryRow(category, names)),
    );
  }
}

function categoryRow({ name, colour }, names) {
  const item = document.createElement('li');
  item.className = 'row row--ordered';
  item.dataset.name = name;

  const main = document.createElement('div');
  main.className = 'row__main';
  const title = document.createElement('span');
  title.className = 'row__title';
  title.textContent = name;
  main.append(title);

  const controls = document.createElement('div');
  controls.className = 'row__controls';

  // The colour IS the control: a swatch that opens the palette. A select
  // naming ten colours in words was three times the width and still had to
  // be read rather than seen.
  const colourButton = document.createElement('button');
  colourButton.type = 'button';
  colourButton.className = 'swatch-button';
  colourButton.classList.toggle('swatch-button--none', !colour);
  if (colour) colourButton.style.background = colour;
  const chosen = CATEGORY_COLOURS.find((c) => c.value === colour);
  colourButton.setAttribute('aria-label', `Colour for ${name}: ${chosen ? chosen.name : 'none'}`);
  colourButton.addEventListener('click', async () => {
    const picked = await pickColour({
      title: `Colour for ${name}`,
      colours: CATEGORY_COLOURS,
      current: colour ?? null,
    });
    // undefined means dismissed, which is not the same as choosing none.
    if (picked === undefined) return;
    await db.putCategory(name, { colour: normaliseColour(picked) });
    categoryStatus.className = '';
    categoryStatus.textContent = '';
    await refresh();
  });

  const remove = document.createElement('button');
  remove.className = 'row__delete';
  remove.type = 'button';
  remove.innerHTML = TRASH_ICON;
  remove.setAttribute('aria-label', `Delete category ${name}`);
  remove.addEventListener('click', async () => {
    const txns = await db.allTransactions();
    const count = txns.filter((t) => t.category === name).length;
    const ok = await confirmDialog({
      title: `Remove ${name}`,
      body: count
        ? `${count} transaction${count === 1 ? '' : 's'} filed under this name ${count === 1 ? 'keeps' : 'keep'} it, but ${count === 1 ? 'stops' : 'stop'} counting against a budget. `
          + 'The Summary reports the total separately so it still adds up.'
        : 'Nothing is filed under it, so no transaction changes.',
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!ok) return;
    await db.deleteCategory(name);
    categoryStatus.className = '';
    categoryStatus.textContent = '';
    await refresh();
  });

  controls.append(
    colourButton,
    reorderButtons({ name, names, label: 'category', onReorder: (order) => saveCategoryOrder(order, name) }),
    remove,
  );
  item.append(dragHandle(item), main, controls);
  return item;
}

// `movedWithin` is the group the arrows acted on; its new order replaces
// that group's slice of the global sequence, and the other group keeps the
// order it already had.
async function saveCategoryOrder(groupNames, movedName) {
  const moved = state.categories.find((c) => c.name === movedName);
  const kind = moved && moved.kind === 'income' ? 'income' : 'expense';
  const other = CATEGORY_KINDS.filter((k) => k !== kind)[0];
  const otherNames = [...document.getElementById(`category-list-${other}`).querySelectorAll('li[data-name]')]
    .map((li) => li.dataset.name);
  const full = kind === 'expense' ? [...groupNames, ...otherNames] : [...otherNames, ...groupNames];
  await db.reorderCategories(full);
  categoryStatus.className = '';
  categoryStatus.textContent = '';
  await refresh();
}

// A drop into the other group changes the kind as well as the position, and
// both have to land before the re-render or the row appears back where it
// started for a frame.
async function onCategoryDrop({ name, index, from, to }) {
  const targetKind = to.id.endsWith('income') ? 'income' : 'expense';
  const targetNames = [...to.querySelectorAll('li[data-name]')]
    .map((li) => li.dataset.name)
    .filter((n) => n !== name);
  targetNames.splice(Math.max(0, Math.min(index, targetNames.length)), 0, name);

  const otherId = targetKind === 'income' ? 'category-list-expense' : 'category-list-income';
  const otherNames = [...document.getElementById(otherId).querySelectorAll('li[data-name]')]
    .map((li) => li.dataset.name)
    .filter((n) => n !== name);

  if (from !== to) await db.putCategory(name, { kind: targetKind });
  await db.reorderCategories(targetKind === 'expense'
    ? [...targetNames, ...otherNames]
    : [...otherNames, ...targetNames]);

  categoryStatus.className = from === to ? '' : 'is-ok';
  categoryStatus.textContent = from === to ? '' : `${name} is now ${targetKind}.`;
  await refresh();
}

async function renameAccount(from, names) {
  const others = names.filter((name) => name !== from).map((name) => name.toLowerCase());
  const to = await promptDialog({
    title: `Rename ${from}`,
    body: 'Every transaction filed under this account moves with it, and its balance and position do not change.',
    label: 'Account name',
    value: from,
    confirmLabel: 'Rename',
    // Checked here as well as in the data layer: catching it in the dialog
    // keeps what was typed on screen, where rejecting it after the dialog
    // closed would make the user start again.
    validate: (entered) => {
      if (!entered) return 'An account needs a name.';
      if (others.includes(entered.toLowerCase())) return `${entered} already exists.`;
      return null;
    },
  });
  if (to === null || to === from) return;
  try {
    await db.renameAccount(from, to);
  } catch (error) {
    showAccountStatus(`${from} was not renamed, and nothing changed. ${error.message}`);
    return;
  }
  showAccountStatus(`Renamed to ${to}.`, 'ok');
  await refresh();
}

async function saveAccountOrder(names) {
  await db.reorderAccounts(names);
  showAccountStatus('');
  await refresh();
}

document.getElementById('account-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = document.getElementById('account-name').value.trim();
  if (!name) return;

  const opening = rupiahToCents(document.getElementById('account-opening').value) ?? 0;

  // A plain put replaced the opening balance with no warning, which looked
  // like nothing had happened while silently rewriting the starting point of
  // every balance. Replacing is still allowed, but it is now a decision.
  const clash = await db.findAccount(name);
  if (clash) {
    const label = clash.name === name
      ? `${name} already exists.`
      : `${clash.name} already exists, and "${name}" differs only by capitalisation.`;
    const confirmed = await confirmDialog({
      title: 'Replace the initial balance',
      body: `${label} Its initial balance is ${plainIDR(clash.opening_balance)}, and this would make it ${plainIDR(opening)}.`
        + '\n\nEvery transaction already filed under it is kept. Its current balance shifts by the difference.',
      confirmLabel: 'Replace',
      danger: true,
    });
    if (!confirmed) {
      showAccountStatus(`Kept ${clash.name} at ${plainIDR(clash.opening_balance)}.`, 'ok');
      return;
    }
    // Written under the EXISTING spelling. Using what was typed would create
    // the casing variant this whole path exists to prevent.
    await db.putAccount(clash.name, opening);
    event.target.reset();
    document.getElementById('account-opening').value = '0';
    showAccountStatus('');
    await refresh();
    return;
  }

  await db.putAccount(name, opening);
  event.target.reset();
  document.getElementById('account-opening').value = '0';
  showAccountStatus('');
  await refresh();
});

function showAccountStatus(message, tone = 'warning') {
  const el = document.getElementById('account-status');
  el.className = message ? (tone === 'ok' ? 'is-ok' : 'budget-note__warning') : '';
  el.textContent = message;
}

// Deleting an account is the only escape hatch for the case-typo trap
// (typing "bank" then "Bank" permanently splits one real account in two).
// db.deleteAccount refuses while any transaction is still filed under it,
// and its error carries the count.
async function deleteAccount(name) {
  try {
    await db.deleteAccount(name);
  } catch (error) {
    if (!error.count) throw error;
    const { count } = error;
    showAccountStatus(`${name} still has ${count} transaction${count === 1 ? '' : 's'} filed under it. Delete or re-file ${count === 1 ? 'it' : 'them'} on the List tab first.`);
    return;
  }
  showAccountStatus('');
  await refresh();
}

// A deleted account must not stay the default, or the Add form silently
// selects nothing and the user cannot tell why.
function renderDefaultAccount(accounts) {
  const select = document.getElementById('default-account');
  const names = sortByPosition(accounts).map((a) => a.name);
  const options = [Object.assign(document.createElement('option'), { value: '', textContent: 'No default' })];
  for (const name of names) {
    options.push(Object.assign(document.createElement('option'), { value: name, textContent: name }));
  }
  select.replaceChildren(...options);
  select.value = names.includes(state.defaultAccount) ? state.defaultAccount : '';
}

document.getElementById('default-account').addEventListener('change', async (event) => {
  await db.putSetting('default-account', event.target.value);
  state.defaultAccount = event.target.value;
  const addAccount = document.getElementById('add-account');
  if (event.target.value) addAccount.value = event.target.value;
  showAccountStatus('');
});

async function renderAccounts(accounts) {
  const sorted = sortByPosition(accounts);
  const names = sorted.map((a) => a.name);
  document.getElementById('account-list').replaceChildren(...sorted.map(({ name, opening_balance }) => {
    const item = document.createElement('li');
    item.className = 'row row--ordered';
    item.dataset.name = name;
    const main = document.createElement('div');
    main.className = 'row__main';
    const title = document.createElement('span');
    title.className = 'row__title';
    title.textContent = name;
    // The figure here is the starting point, not what the account holds now.
    // Unlabelled next to an account name it reads as the current balance,
    // which is on the Summary's Balances card and is usually a different
    // number entirely.
    // The figure sits on the meta line rather than in its own column: with a
    // grip and three controls on the row, a separate money column pushed them
    // onto a second line at 375px. It stays labelled, because unlabelled next
    // to an account name it reads as the current balance — which is on the
    // Summary and is usually a different number.
    const meta = document.createElement('span');
    meta.className = 'row__meta';
    // Beside the Settings rail the line wraps at 375px; the figure span makes
    // it break before "Rp", never after it.
    meta.append('Initial balance ', figureSpan(formatIDR(opening_balance)));
    main.append(title, meta);

    const remove = document.createElement('button');
    remove.className = 'row__delete';
    remove.type = 'button';
    remove.innerHTML = TRASH_ICON;
    remove.setAttribute('aria-label', `Delete account ${name}`);
    remove.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: `Remove ${name}`,
        body: `Its initial balance of ${formatIDR(opening_balance)} goes with it, so the Balance figure drops by that much.`,
        confirmLabel: 'Remove',
        danger: true,
      });
      if (!ok) return;
      try {
        await deleteAccount(name);
      } catch (error) {
        showAccountStatus(`${name} was not removed, and nothing changed. ${error.message}`);
      }
    });

    // The name is the button. An account is renamed rarely enough that a
    // dedicated control would be clutter, and often enough that delete-and-
    // re-add — which is what this replaced — is not an answer: it orphans
    // every transaction filed under the old name.
    title.className = 'row__title row__title--action';
    title.setAttribute('role', 'button');
    title.setAttribute('tabindex', '0');
    title.setAttribute('aria-label', `Rename account ${name}`);
    const rename = () => renameAccount(name, names);
    title.addEventListener('click', rename);
    title.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); rename(); }
    });

    const controls = document.createElement('div');
    controls.className = 'row__controls';
    controls.append(
      reorderButtons({ name, names, label: 'account', onReorder: saveAccountOrder }),
      remove,
    );
    item.append(dragHandle(item), main, controls);
    return item;
  }));
}

const sampleStatus = document.getElementById('sample-status');

document.getElementById('sample-remove').addEventListener('click', async () => {
  const { ids, accountNames } = sampleRemoval(await db.allTransactions(), await db.allAccounts());
  if (ids.length === 0 && accountNames.length === 0) {
    sampleStatus.className = '';
    sampleStatus.textContent = 'There is no sample data to remove.';
    return;
  }
  const ok = await confirmDialog({
    title: 'Remove sample data',
    body: `Deletes the ${ids.length} transaction${ids.length === 1 ? '' : 's'} noted "${SAMPLE_NOTE}"`
      + (accountNames.length ? `, and the account${accountNames.length === 1 ? '' : 's'} ${accountNames.join(', ')}, which only the sample used` : '')
      + '. Everything you recorded yourself stays.',
    confirmLabel: 'Remove',
  });
  if (!ok) {
    sampleStatus.className = '';
    sampleStatus.textContent = 'Nothing was removed.';
    return;
  }
  try {
    await db.deleteTransactions(ids);
    for (const name of accountNames) await db.deleteAccount(name);
    sampleStatus.className = 'is-ok';
    sampleStatus.textContent = `Removed ${ids.length} sample transaction${ids.length === 1 ? '' : 's'}`
      + (accountNames.length ? ` and ${accountNames.length} sample account${accountNames.length === 1 ? '' : 's'}.` : '.');
    await refresh();
  } catch (error) {
    sampleStatus.className = 'budget-note__warning';
    sampleStatus.textContent = 'The sample was not removed.';
    await alertDialog({ title: 'Sample data not removed', body: `The reason given was: ${error.message}` });
  }
});

// Additive, and says so before doing it. Replacing the ledger would be the
// more impressive demo and a terrible default: the one person who presses
// this by mistake is the one with real money already recorded.
document.getElementById('sample-button').addEventListener('click', async () => {
  const rows = sampleTransactions(state.month, () => crypto.randomUUID());
  const months = sampleMonths(state.month);
  const existing = await db.allAccounts();
  const clashes = SAMPLE_ACCOUNTS
    .filter((a) => db.matchAccountName(existing, a.name))
    .map((a) => a.name);

  const ok = await confirmDialog({
    title: 'Load sample data',
    body: `Adds ${rows.length} made-up transactions across ${months.join(', ')}, `
      + `and the accounts ${SAMPLE_ACCOUNTS.map((a) => a.name).join(', ')}. `
      + `Anything already recorded is kept exactly as it is.\n\nEvery row is noted "${SAMPLE_NOTE}", `
      + 'so you can find them on the List tab and delete them.'
      + (clashes.length
        ? `\n\nYou already have an account named ${clashes.join(' and ')}. `
          + 'The sample will file its rows there rather than creating a second one, '
          + 'and will not change the initial balance.'
        : ''),
    confirmLabel: 'Load it',
  });
  if (!ok) {
    sampleStatus.className = '';
    sampleStatus.textContent = 'Nothing was added.';
    return;
  }

  try {
    // One transaction. An account the user already has (in any casing) keeps
    // its own spelling and opening balance, and the sample's rows file there.
    // Colours are part of the demonstration: an all-grey chart does not show
    // that categories can be coloured at all. Only categories the sample uses
    // and that have no colour yet are touched; a chosen colour is the user's.
    const colours = state.categories
      .filter((category) => SAMPLE_COLOURS.has(category.name) && !category.colour)
      .map((category) => ({ name: category.name, colour: SAMPLE_COLOURS.get(category.name) }));
    const coloured = colours.length;
    await db.fileBatch({ accounts: SAMPLE_ACCOUNTS, categories: colours, rows });
    sampleStatus.className = 'is-ok';
    sampleStatus.textContent = `Added ${rows.length} sample transactions`
      + (coloured ? ` and coloured ${coloured} categories.` : '.')
      + ' Open the Summary to see them.';
    await refresh();
  } catch (error) {
    sampleStatus.className = 'budget-note__warning';
    sampleStatus.textContent = 'The sample was not loaded.';
    await alertDialog({
      title: 'Sample data not loaded',
      body: `Nothing you had recorded was changed.\n\nThe reason given was: ${error.message}`,
    });
  }
});

// The cache name is the only honest version marker: it is what the fetch
// handler is actually serving, not what the source on disk says. When those
// two disagree the app looks broken in ways that have nothing to do with the
// code, which is exactly the confusion this exists to end.
const versionStatus = document.getElementById('version-status');

async function showVersion() {
  // On a first visit the worker is still installing when this runs, and
  // reading the cache list too early reports "none" for an app that is about
  // to have one. Wait for the worker to be ready before believing the answer.
  if ('serviceWorker' in navigator) {
    await navigator.serviceWorker.ready.catch(() => {});
  }
  // Ask the worker which cache it is serving from. caches.keys() answers a
  // different question — what exists — and during a changeover that briefly
  // includes the cache being deleted, so the card showed two versions at once.
  const serving = await askWorkerForCache();
  renderNews(serving);
  if (serving) {
    versionStatus.textContent = `Serving ${serving}.`;
    setTileState('state-version', serving);
    return;
  }
  const names = await caches.keys();
  versionStatus.textContent = names.length
    ? `Cached: ${names.join(', ')}. No worker is controlling this page yet.`
    : 'No offline cache yet — everything is coming straight from the server.';
}

// When the running version came out and what it changed. The entry is the
// one for the cache actually serving the page; with no worker in charge the
// files came straight from the server, which is the newest entry.
function renderNews(serving) {
  const current = RELEASES.find((r) => r.version === serving) ?? RELEASES[0];
  if (!current) return;
  const when = formatDate(fromISO(current.date));
  // The line above already names the version when a worker answered.
  document.getElementById('version-when').textContent = current.version === serving
    ? `Updated ${when}.`
    : `${current.version}, updated ${when}.`;
  const notes = (list) => list.map((note) => {
    const item = document.createElement('li');
    item.textContent = note;
    return item;
  });
  document.getElementById('version-notes').replaceChildren(...notes(current.notes));
  document.getElementById('version-earlier').replaceChildren(...RELEASES.filter((r) => r !== current).map((release) => {
    const block = document.createElement('div');
    block.className = 'news__release';
    const head = document.createElement('p');
    head.className = 'news__when';
    head.textContent = `${release.version} · ${formatDate(fromISO(release.date))}`;
    const list = document.createElement('ul');
    list.className = 'news__list';
    list.append(...notes(release.notes));
    block.append(head, list);
    return block;
  }));
  document.getElementById('version-news').hidden = false;
}

// Resolves null rather than hanging if no worker is controlling the page, or
// if one is controlling it but is too old to understand the question — which
// is exactly the case this card is most needed for.
function askWorkerForCache() {
  const worker = navigator.serviceWorker?.controller;
  if (!worker) return Promise.resolve(null);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 500);
    navigator.serviceWorker.addEventListener('message', function handler(event) {
      if (!event.data?.cache) return;
      clearTimeout(timer);
      navigator.serviceWorker.removeEventListener('message', handler);
      resolve(event.data.cache);
    });
    worker.postMessage('which-cache');
  });
}

// This card is read precisely when the app is suspected of being stale, so a
// stale reading from it is worse than none. showVersion runs once at startup,
// which is BEFORE a newly installed worker has activated and swapped caches —
// it reported v37 while the cache on disk was already v38. Re-read whenever
// the controlling worker changes, so the card describes what is serving now.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => { showVersion();
renderDiagnostics(); });
}

// Everything needed to explain a rendering problem on a device I cannot see.
// I have twice diagnosed a colour complaint as a stale cache and been wrong;
// this reports what the phone is ACTUALLY painting rather than what I assume.
async function renderDiagnostics() {
  const cs = getComputedStyle(document.documentElement);
  const token = (name) => cs.getPropertyValue(name).trim() || '(empty)';
  const painted = (selector, property) => {
    const node = document.querySelector(selector);
    return node ? getComputedStyle(node)[property] : '(absent)';
  };
  const serving = await askWorkerForCache();
  const lines = [
    `app        ${serving ?? '(no worker)'}`,
    `tone       stored=${localStorage.getItem('moneytrack-theme') ?? '(none)'} applied=${document.documentElement.dataset.theme || 'graphite'}`,
    `page       ${painted('body', 'backgroundColor')}`,
    `primary    ${token('--color-primary')}`,
    `destruct   ${token('--color-destructive')}`,
    // The row surface sits ON TOP of a red delete panel. If it ever paints
    // transparent, every row in the list turns red — which is exactly the
    // symptom that has been reported and that I could not reproduce.
    `rowsurface ${painted('.swipe__over', 'backgroundColor')}`,
    `rowunder   ${painted('.swipe__under', 'backgroundColor')}`,
    `color-mix  ${CSS.supports('color', 'color-mix(in srgb, red 50%, blue)') ? 'yes' : 'NO — several colours will fall back'}`,
    `screen     ${window.innerWidth}x${window.innerHeight} dpr${devicePixelRatio}`,
    `display    ${matchMedia('(display-mode: standalone)').matches ? 'installed' : 'browser tab'}`,
    `ua         ${navigator.userAgent}`,
  ];
  document.getElementById('diagnostics').textContent = lines.join('\n');
}

document.getElementById('copy-diagnostics').addEventListener('click', async () => {
  const text = document.getElementById('diagnostics').textContent;
  try {
    await navigator.clipboard.writeText(text);
    versionStatus.textContent = 'Diagnostics copied.';
  } catch {
    // Clipboard access is refused in plenty of mobile contexts. Selecting the
    // text is a working fallback, so say that rather than just failing.
    versionStatus.textContent = 'Could not copy — select the text above and copy it by hand.';
  }
});

document.getElementById('update-button').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  versionStatus.textContent = 'Fetching…';
  // Unregister before clearing: a live worker can re-serve from a cache
  // between the delete and the reload, which puts the stale shell straight
  // back. Transactions live in IndexedDB and are untouched by any of this.
  for (const registration of await navigator.serviceWorker.getRegistrations()) {
    await registration.unregister();
  }
  for (const name of await caches.keys()) await caches.delete(name);
  location.reload();
});

showVersion();
renderDiagnostics();

// Attached once to the lists themselves, not per row: the rows are rebuilt on
// every refresh, and re-binding per row would leak a listener each time.
// Both category lists accept drops from each other, which is how a category
// changes kind. The account list only accepts its own rows.
for (const kind of CATEGORY_KINDS) {
  attachDragReorder(document.getElementById(`category-list-${kind}`), onCategoryDrop);
}
const accountList = document.getElementById('account-list');
attachDragReorder(
  accountList,
  ({ name, index }) => saveAccountOrder(moveTo(
    [...accountList.querySelectorAll('li[data-name]')].map((li) => li.dataset.name), name, index,
  )),
  { accepts: (from) => from === accountList },
);

const themeSelect = document.getElementById('theme-select');
themeSelect.value = document.documentElement.dataset.theme === 'peach' ? 'peach' : 'graphite';
themeSelect.addEventListener('change', () => {
  const peach = themeSelect.value === 'peach';
  document.documentElement.dataset.theme = peach ? 'peach' : '';
  document.querySelector('meta[name="theme-color"]').content = peach ? '#F3CEC2' : '#000000';
  // Same reason as DB_NAME: renaming this key would silently reset the tone
  // for anyone who had already chosen one.
  localStorage.setItem('moneytrack-theme', peach ? 'peach' : 'graphite');
  // The tile face names the current tone, and no refresh follows a tone
  // change — nothing in the database moved.
  renderToneState();
});

const addDate = attachCalendar({
  button: document.getElementById('add-date-button'),
  input: document.getElementById('add-date'),
  popup: document.getElementById('add-date-popup'),
});
addDate.set(toISO(new Date()));
syncKind();
await refresh();
chat = await initChat({
  data: () => ({
    accounts: state.accounts,
    categories: sortByPosition(state.categories),
    txns: state.txns,
    defaultAccount: state.defaultAccount,
  }),
  today: () => toISO(new Date()),
  // A transfer is money moved, not spent or earned, so it carries no sign.
  plain: (cents, kind) => (kind === 'transfer' ? plainIDR(cents) : plainAmount(cents)),
  masked: (cents, kind) => (kind === 'transfer' ? formatIDR(cents) : formatAmount(cents)),
  dayName: (iso) => (iso === toISO(new Date()) ? 'today' : formatDate(fromISO(iso))),
  edit: editDraft,
  byHand: () => showForm(true),
  failure: (error) => saveFailure('This could not be saved.', error),
  saved: (draft) => {
    lastSaved = draft.kind === 'expense' && draft.category
      ? { category: draft.category, month: draft.date.slice(0, 7), line: document.getElementById('chat-status'), said: `Saved ${draft.name || 'it'}.` }
      : null;
    return refresh();
  },
  spoke: () => { lastSaved = null; },
  changed: () => { showForm(!chat.active()); chat.paint(); },
  // Chat is an extra: whatever goes wrong in it, the form still has to open.
}).catch(() => null);
showForm(!chat?.active());
// After the first refresh, so the dialog opens over a painted app rather than
// over an empty one, and so a failure here cannot stop the app from rendering.
offerDueRecurring().catch(() => {});
// Same reasoning, and the catch matters more here: sync is opt-in and most
// installs will never use it, so nothing about it may be allowed to stop the
// rest of Settings from working.
initSyncUi().catch(() => {});

enhanceAllSelects();
settingsNav = initSettings();

// The phone keyboard's return key. Inside a form the platform labels it
// "Next" and walks to the following field, or submits the form outright from
// the last one — neither is what someone finishing a field wants. Every field
// says Done, and on a touch screen Done closes the keyboard and nothing else:
// saving stays the Save button's job. A mouse-and-keyboard user keeps Enter
// to submit. A handler that already claimed Enter (a dialog's own field)
// wins, because it ran first and marked the event.
const TEXT_TYPES = new Set(['text', 'number', 'email', 'tel', 'url', 'password']);
const isTextField = (el) => el instanceof HTMLInputElement && TEXT_TYPES.has(el.type);
const touch = matchMedia('(pointer: coarse)');
const markDone = (el) => { if (isTextField(el) && !el.hasAttribute('enterkeyhint')) el.setAttribute('enterkeyhint', 'done'); };
for (const field of document.querySelectorAll('input')) markDone(field);
document.addEventListener('focusin', (event) => markDone(event.target));
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.defaultPrevented || !touch.matches || !isTextField(event.target)) return;
  event.preventDefault();
  event.target.blur();
});

if ('serviceWorker' in navigator) {
  // The page that found an update is still running the old code, so without
  // this a new version only showed on the SECOND launch — fixes looked
  // missing for a whole visit. When a new worker takes over, reload onto it.
  // Not mid-entry, though: once someone has typed or opened a dialog, the
  // reload waits until the app is next out of sight, where it costs nothing.
  // A first install also fires controllerchange; there is nothing old to
  // replace then, so it is ignored.
  const hadController = Boolean(navigator.serviceWorker.controller);
  let typed = false;
  document.addEventListener('input', () => { typed = true; }, true);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;
    // At most one automatic reload a minute: iPhone Safari was reported stuck
    // reloading over and over, unable to enter anything. Breaking that loop
    // matters more than taking an update instantly; the next launch gets it.
    const last = Number(sessionStorage.getItem('clengan-sw-reload')) || 0;
    if (Date.now() - last < 60000) return;
    sessionStorage.setItem('clengan-sw-reload', String(Date.now()));
    if (!typed && !document.querySelector('dialog[open]')) {
      location.reload();
      return;
    }
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') location.reload();
    });
  });

  // updateViaCache: 'none' stops the browser answering the sw.js update check
  // out of its own HTTP cache. Without it a worker can keep serving a shell
  // from many versions ago while every reload looks like it checked, which is
  // how a peach tone from before the button was retuned came back red weeks
  // later alongside pre-rupiah formatting.
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((registration) => {
    // Ask on every launch rather than waiting for the browser's own schedule.
    // The worker calls skipWaiting, so a newer one takes over on the next
    // load instead of sitting behind the current one indefinitely.
    registration.update().catch(() => {});
  }).catch(() => {
    // Registration fails on file:// and on some private-mode profiles. The
    // app works without it; only offline caching is lost.
  });
}
