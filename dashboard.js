import {
  monthlyTotals, periodTotals, periodBuckets, fundsByYear, limitTotals,
  spendingBreakdown, chartSlices, accountBalances, netTrend, lastSixMonths,
  filterMonth, filterRows, searchTransactions, groupByDay, rowsNet,
} from './rollup.js';
import { allocateFunds, sortByPosition } from './budget.js';

export const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// The one place a row's amount is judged readable. Every figure is built from
// `valid`; the List still shows every row so a bad one can be found and fixed.
export function splitValid(txns) {
  const valid = [];
  const invalid = [];
  for (const t of txns) (Number.isInteger(t?.amount) ? valid : invalid).push(t);
  return { valid, invalid };
}

export function netLabel(period, month, today) {
  if (period === 'year') {
    return month.slice(0, 4) === today.slice(0, 4) ? 'Net this year' : `Net in ${month.slice(0, 4)}`;
  }
  return month === today ? 'Net this month' : `Net in ${MONTH_ABBR[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
}

// Every figure the Summary draws, in cents, from one pass over the rows. Pure:
// formatting and masking stay in app.js. The budget card and the funds card
// read the SAME `buckets`, so their savings figures cannot drift apart.
export function dashboardModel(txns, {
  accounts, categories, funds, split, plans, limits, period, month, today, account = '', bucket = '',
}) {
  const { valid, invalid } = splitValid(txns);
  const buckets = periodBuckets(valid, period, month, split, plans);

  // Shares mid-edit (not totalling 100) are a state to report: allocateFunds
  // would throw and take the whole Summary down with it.
  const fundTotal = funds.reduce((sum, f) => sum + f.percent, 0);
  let fundsView = { ready: false, total: fundTotal, empty: funds.length === 0 };
  if (funds.length && Math.round(fundTotal) === 100) {
    const year = fundsByYear(valid, split, funds, Number(month.slice(0, 4)), plans);
    const period = buckets.savings.projected;
    const thisPeriod = new Map(allocateFunds(period, funds).map((f) => [f.name, f.amount]));
    fundsView = {
      ready: true,
      period,
      year,
      rows: funds.map((f) => ({ ...f, period: thisPeriod.get(f.name), year: year.funds.find((y) => y.name === f.name).amount })),
      yearTotal: year.funds.reduce((sum, f) => sum + f.amount, 0),
    };
  }

  const breakdown = spendingBreakdown(valid, { period, month, account, bucket });
  const balances = accountBalances(valid, accounts);

  return {
    invalid,
    headNet: monthlyTotals(valid, today).net,
    totals: periodTotals(valid, period, month),
    netLabel: netLabel(period, month, today),
    buckets,
    limits: period === 'month'
      ? limitTotals(valid, limits, month, sortByPosition(categories).map((c) => c.name))
      : [],
    funds: fundsView,
    breakdown,
    spentTotal: breakdown.reduce((sum, b) => sum + b.total, 0),
    slices: chartSlices(breakdown),
    balances,
    balanceTotal: balances.reduce((sum, b) => sum + b.balance, 0),
    trend: netTrend(valid, lastSixMonths(month)),
  };
}

const LIST_EMPTY = { month: 'Nothing recorded this month', year: 'Nothing recorded this year', all: 'Nothing recorded yet' };
const NOMATCH_SEARCH = 'Search covers every month, and looks at the name, category, account and note.';

function inPeriod(txns, period, month) {
  if (period === 'all') return txns;
  if (period === 'year') return txns.filter((t) => t.date.startsWith(month.slice(0, 4)));
  return filterMonth(txns, month);
}

// What the List shows and says, from the same rows. Pure, like dashboardModel.
// `empty` and `noMatch` are the message to show, or null.
export function listModel(txns, { period, month, query = '', filter = {} }) {
  const searching = query.trim().length > 0;
  const filtering = Boolean(filter.category || filter.account);
  const spansMonths = searching || period === 'all';
  // Filters narrow whatever else is chosen: the period, or a search across
  // every month.
  const rows = filterRows(searching ? searchTransactions(txns, query) : inPeriod(txns, period, month), filter);

  // A transfer whose two halves are both listed reads as one row, drawn from
  // its outgoing half. Storage keeps both; a filter that lists one account
  // still shows that account's half on its own, signed.
  const listed = new Map(rows.map((t) => [t.id, t]));
  const days = groupByDay(rows).map((day) => ({
    date: day.date,
    net: day.net,
    items: day.rows
      .map((txn) => ({ txn, partner: (txn.transfer_id && listed.get(txn.transfer_id)) || null }))
      .filter(({ txn, partner }) => !(partner && txn.amount > 0)),
  }));

  let empty = null;
  let noMatch = null;
  if (!rows.length) {
    if (searching) noMatch = `${NOMATCH_SEARCH}${filtering ? ' The filters above narrow it further.' : ''}`;
    else if (filtering) noMatch = 'Nothing in this period matches the filters above.';
    else empty = LIST_EMPTY[period];
  }

  return {
    days,
    // The net of exactly what is listed, so it answers for the search and the
    // filters as well as the period.
    net: rowsNet(rows),
    label: searching || filtering
      ? 'Listed'
      : { month: MONTH_ABBR[Number(month.slice(5, 7)) - 1], year: month.slice(0, 4), all: 'All time' }[period],
    spansMonths,
    empty,
    noMatch,
  };
}
