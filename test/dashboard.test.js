import test from 'node:test';
import assert from 'node:assert/strict';
import { dashboardModel, listModel, splitValid, netLabel } from '../dashboard.js';
import { DEFAULT_SPLIT } from '../budget.js';

const base = {
  accounts: [{ name: 'Cash', opening_balance: 1000 }],
  categories: [{ name: 'Salary', kind: 'income', position: 0 }, { name: 'Food', bucket: 'flexible', position: 1 }],
  funds: [{ name: 'A', percent: 60 }, { name: 'B', percent: 40 }],
  split: DEFAULT_SPLIT, plans: {}, limits: {}, period: 'month', month: '2026-11', today: '2026-11',
};
const rows = [
  { id: 1, date: '2026-11-01', account: 'Cash', category: 'Salary', amount: 100000 },
  { id: 2, date: '2026-11-02', account: 'Cash', category: 'Food', amount: -20000 },
  { id: 3, date: '2026-11-03', account: 'Cash', category: 'Food', amount: 'lots' },
];

test('splitValid keeps integer amounts and sets the rest aside', () => {
  const { valid, invalid } = splitValid(rows);
  assert.deepEqual(valid.map((t) => t.id), [1, 2]);
  assert.deepEqual(invalid.map((t) => t.id), [3]);
});

test('bad rows are left out of every total', () => {
  const m = dashboardModel(rows, base);
  assert.equal(m.invalid.length, 1);
  assert.equal(m.totals.net, 80000);
  assert.equal(m.headNet, 80000);
  assert.equal(m.balanceTotal, 81000);
});

test('budget card and funds card show the same savings figure', () => {
  const m = dashboardModel(rows, base);
  assert.equal(m.funds.ready, true);
  assert.equal(m.funds.period, m.buckets.savings.projected);
  assert.equal(m.funds.rows.reduce((s, f) => s + f.period, 0), m.buckets.savings.projected);
});

test('funds not totalling 100 report instead of throwing', () => {
  const m = dashboardModel(rows, { ...base, funds: [{ name: 'A', percent: 50 }] });
  assert.equal(m.funds.ready, false);
  assert.equal(m.funds.total, 50);
});

test('net label names this month, an older month and a year', () => {
  assert.equal(netLabel('month', '2026-11', '2026-11'), 'Net this month');
  assert.equal(netLabel('month', '2026-03', '2026-11'), 'Net in Mar 2026');
  assert.equal(netLabel('year', '2026-03', '2026-11'), 'Net this year');
  assert.equal(netLabel('year', '2025-03', '2026-11'), 'Net in 2025');
});

const ledger = [
  { id: 'a', date: '2026-11-02', account: 'Cash', category: 'Food', name: 'Kopi', amount: -2000 },
  { id: 'b', date: '2026-11-02', account: 'Bank', category: 'Transfer', name: 'Top up', amount: -5000, transfer_id: 'c' },
  { id: 'c', date: '2026-11-02', account: 'Cash', category: 'Transfer', name: 'Top up', amount: 5000, transfer_id: 'b' },
  { id: 'd', date: '2026-11-05', account: 'Bank', category: 'Salary', name: 'Gaji', amount: 90000 },
  { id: 'e', date: '2025-11-05', account: 'Cash', category: 'Food', name: 'Kopi', amount: -1000 },
];
const list = (over) => listModel(ledger, { period: 'month', month: '2026-11', ...over });
const ids = (model) => model.days.flatMap((day) => day.items.map(({ txn }) => txn.id));

test('the List folds a transfer into its outgoing half and nets without it', () => {
  const m = list();
  assert.deepEqual(m.days.map((day) => day.date), ['2026-11-05', '2026-11-02']);
  assert.deepEqual(ids(m), ['d', 'a', 'b']);
  assert.equal(m.days[1].items[1].partner.id, 'c');
  assert.equal(m.net, 88000);
  assert.equal(m.label, 'Nov');
});

test('a filter that lists one side of a transfer still shows that side', () => {
  const m = list({ filter: { account: 'Cash' } });
  assert.deepEqual(ids(m), ['a', 'c']);
  assert.equal(m.days[0].items[1].partner, null);
  assert.equal(m.label, 'Listed');
});

test('a search covers every month and ignores blank text', () => {
  const m = list({ query: 'kopi' });
  assert.deepEqual(ids(m), ['a', 'e']);
  assert.equal(m.spansMonths, true);
  assert.equal(list({ query: '  ' }).label, 'Nov');
});

test('year and all reach further than the month', () => {
  assert.deepEqual([list({ period: 'year' }).label, ids(list({ period: 'year' })).length], ['2026', 3]);
  const all = list({ period: 'all' });
  assert.deepEqual([all.label, ids(all).length, all.spansMonths], ['All time', 4, true]);
});

test('an empty List says why, one message at a time', () => {
  const says = (over) => { const m = list({ month: '2024-01', ...over }); return [m.empty, m.noMatch]; };
  assert.deepEqual(says({}), ['Nothing recorded this month', null]);
  assert.deepEqual(says({ period: 'year' }), ['Nothing recorded this year', null]);
  assert.deepEqual(says({ filter: { category: 'Food' } }), [null, 'Nothing in this period matches the filters above.']);
  assert.match(says({ query: 'zzz' })[1], /covers every month/);
  assert.match(says({ query: 'zzz', filter: { account: 'Cash' } })[1], /narrow it further/);
  assert.deepEqual([list().empty, list().noMatch], [null, null]);
});
