import test from 'node:test';
import assert from 'node:assert/strict';
import { applyReply, chatRequest, hideNumbers, isReady, lastType, maybeRecorded, readReply } from '../chat.js';

const accounts = ['BCA', 'GoPay'];
const categories = [{ name: 'Food', kind: 'expense' }, { name: 'Salary', kind: 'income' }];
const draft = (over = {}) => ({
  id: null, kind: 'expense', amount: 25000, amount_unsure: false, name: 'Kopi', category: 'Food', account: 'GoPay', to_account: null, date: null, ...over,
});
const replied = (drafts, over = {}) => ({
  stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify({ drafts, reply: 'ok' }) }], ...over,
});
const read = (drafts, over) => readReply(replied(drafts, over), { accounts, categories, drafts: [{ id: 'd1' }] });

test('card and account numbers are hidden, amounts are not', () => {
  assert.equal(hideNumbers('ke 1234567890123 20rb'), 'ke [number hidden] 20rb');
  assert.equal(hideNumbers('kartu 4111 1111 1111 1111'), 'kartu [number hidden]');
  assert.equal(hideNumbers('kartu 4111-1111-1111-1111 50k'), 'kartu [number hidden] 50k');
  assert.equal(hideNumbers('rek 123-456-7890'), 'rek [number hidden]');
  assert.equal(hideNumbers('teh 5000 roti 8000, 50000 20000 30000'), 'teh 5000 roti 8000, 50000 20000 30000');
  assert.equal(hideNumbers('28.12.2026 14.30'), '28.12.2026 14.30');
  assert.equal(hideNumbers('rumah 1.250.000.000'), 'rumah 1.250.000.000');
  assert.equal(hideNumbers('kos 1500000, bensin 50.000'), 'kos 1500000, bensin 50.000');
});

test('a request carries the names and unsaved drafts, and nothing else about a draft', () => {
  const request = chatRequest({
    text: 'bukan 25, 35rb', accounts, categories, today: '2026-12-29', drafts: [{ ...draft({ id: 'd1' }), balance: 999, secret: 'x' }],
  });
  const text = request.messages[0].content[0].text;
  assert.match(text, /Tuesday 2026-12-29/);
  assert.match(text, /"id":"d1"/);
  assert.doesNotMatch(text, /999|secret/);
  assert.doesNotMatch(JSON.stringify(request.output_config), /BCA|GoPay|Food/);
});

test('a name the person does not have becomes a blank, not a new account', () => {
  const [d] = read([draft({ account: 'Mandiri', category: 'Pets', id: 'zzz' })]).drafts;
  assert.deepEqual([d.account, d.category, d.id], [null, null, null]);
});

test('impossible amounts and dates become blanks', () => {
  for (const amount of [0, -5, 1.5, '25000', null]) assert.equal(read([draft({ amount })]).drafts[0].amount, null);
  for (const date of ['2026-02-31', 'kemarin', '', null]) assert.equal(read([draft({ date })]).drafts[0].date, null);
  assert.equal(read([draft({ date: '2026-12-28' })]).drafts[0].date, '2026-12-28');
});

test('a transfer keeps both accounts, drops a category, and never points at itself', () => {
  const [ok] = read([draft({ kind: 'transfer', account: 'BCA', to_account: 'GoPay' })]).drafts;
  assert.deepEqual([ok.account, ok.to_account, ok.category], ['BCA', 'GoPay', null]);
  assert.equal(read([draft({ kind: 'transfer', account: 'BCA', to_account: 'BCA' })]).drafts[0].to_account, null);
});

test('a cut-off or refused reply never becomes a draft', () => {
  for (const stop_reason of ['max_tokens', 'refusal', 'schema_enforcement_failed']) {
    assert.throws(() => read([draft()], { stop_reason }), /no usable reply/);
  }
});

// What readReply hands over, and the surroundings it is filled in from.
const raw = (over = {}) => ({ ...draft(over), id: over.id ?? null });
const world = (over = {}) => {
  let n = 0;
  return { accounts, defaultAccount: 'BCA', today: '2026-12-29', txns: [], made: 1, newId: () => `n${++n}`, ...over };
};
const only = (over, context) => applyReply([], [raw(over)], world(context))[0];

test('what nobody said is filled in and marked as a guess', () => {
  const d = only({ account: null, amount_unsure: true, category: null });
  assert.deepEqual([d.account, d.date, d.category, d.type, d.guess], ['BCA', '2026-12-29', '', 'flexible', ['account', 'amount']]);
  assert.deepEqual(only({}).guess, []);
  const none = only({ account: null }, { defaultAccount: 'Gone' });
  assert.deepEqual([none.account, none.guess, isReady(none, accounts)], ['', [], false]);
});

test('a top-up into the default account does not come from it', () => {
  const d = only({ kind: 'transfer', account: null, to_account: 'BCA' });
  assert.deepEqual([d.account, d.to_account, isReady(d, accounts)], ['', 'BCA', false]);
});

test('a correction keeps the draft, its ids and the marks it did not settle', () => {
  const [first] = applyReply([], [raw({ account: null, amount_unsure: true })], world());
  const [fixed] = applyReply([first], [raw({ id: first.id, amount: 35000, account: 'BCA' })], world({ made: 2 }));
  assert.deepEqual([fixed.id, fixed.toId, fixed.made, fixed.amount, fixed.guess], [first.id, first.toId, 1, 35000, ['account']]);
  const [moved] = applyReply([first], [raw({ id: first.id, account: 'GoPay' })], world());
  assert.deepEqual([moved.account, moved.guess], ['GoPay', ['amount']]);
});

test('a correction to a draft already saved or discarded does not bring it back', () => {
  assert.deepEqual(applyReply([], [raw({ id: 'gone' }), raw({ amount: 30000 })], world()), []);
});

test('splitting reuses the receipt\'s draft and leaves no total behind', () => {
  const [whole] = applyReply([], [raw({ amount: 90000 })], world());
  const split = applyReply([whole], [raw({ id: whole.id, amount: 60000 }), raw({ amount: 30000 })], world({ newId: () => 'x' }));
  assert.deepEqual(split.map((d) => d.amount), [60000, 30000]);
});

test('the Type is the one last used for the category', () => {
  const row = (date, bucket, over = {}) => ({ date, bucket, category: 'Food', transfer_id: null, ...over });
  const txns = [row('2026-12-02', 'fixed'), row('2026-12-01', 'flexible'), row('2026-12-09', null), row('2026-12-10', 'flexible', { category: 'Other' })];
  assert.equal(lastType(txns, 'Food'), 'fixed');
  assert.equal(lastType(txns, 'New'), 'flexible');
  assert.equal(lastType(txns, ''), 'flexible');
});

test('the same money nearby is pointed out, and only then', () => {
  const d = only({}, { made: 5 });
  const row = (over) => ({ amount: -2500000, date: '2026-12-28', transfer_id: null, ...over });
  assert.equal(maybeRecorded(d, [row()], [d]), true);
  for (const other of [{ amount: 2500000 }, { date: '2026-12-26' }, { transfer_id: 'x' }]) assert.equal(maybeRecorded(d, [row(other)], [d]), false);
  assert.equal(maybeRecorded(d, [], [{ ...d, id: 'e', made: 4 }, d]), true);
  assert.equal(maybeRecorded(d, [], [{ ...d, id: 'e' }, d]), false, 'two in one message are meant');
});
