import { rupiahToCents } from './money.js';
import { BUCKETS } from './budget.js';
import { toISO } from './calendar.js';

// What every form that records money (Add, Edit, Recurring) does with the
// amount it was typed: one rule, one set of messages.
//
// kind: 'expense' | 'income' | 'transfer'. The amount is typed as a positive
// figure and the sign comes from the kind, never from the field: typing a
// minus to mean "expense" is how a row silently flips to income. A transfer
// comes back positive; its two halves carry the direction.
// Only an expense carries a bucket. Income is what the budget is divided
// FROM, so a spending bucket on it would mean nothing.
//
// Returns { amount, bucket } in integer cents, or { error } to show.
export function draftAmount(kind, amountText, bucketChoice = null) {
  const magnitude = rupiahToCents(amountText);
  if (magnitude === null) return { error: 'Enter an amount.' };
  if (magnitude <= 0) return { error: 'The amount must be more than zero.' };
  return {
    amount: kind === 'expense' ? -magnitude : magnitude,
    bucket: kind === 'expense' && BUCKETS.includes(bucketChoice) ? bucketChoice : null,
  };
}

// The month by the phone's own clock. Never toISOString: that is UTC, and in
// Jakarta it names the previous month until 7am on the 1st.
export const localMonth = (now = new Date()) => toISO(now).slice(0, 7);
