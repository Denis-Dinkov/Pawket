// Recurring payments and savings goals. Pure logic, no RN imports.
import { monthKey, shiftMonth, countsInBudget, spendRoom, savingsReserve, filterMonth, monthIncome } from './budget';
import { currentSplit } from './split';
import { categoryById, monthLower } from './theme';
import { t } from './i18n';

const parseKey = (key) => {
  const [y, m] = key.split('-').map(Number);
  return { year: y, month: m - 1 };
};
const nextKey = (key) => {
  const { year, month } = parseKey(key);
  const n = shiftMonth(year, month, 1);
  return monthKey(n.year, n.month);
};
const daysIn = (year, month) => new Date(year, month + 1, 0).getDate();

// The date of a rule in a month: its day, or the last day of a shorter month (31 → 28 Feb)
export function ruleDate(rule, year, month) {
  return new Date(year, month, Math.min(rule.day, daysIn(year, month)), 9, 0, 0);
}

/**
 * The expenses that recurring rules owe up to `now`.
 * rule = { id, amount, categoryId, merchant, note, day, lastKey, paused }
 * lastKey is the last month that already has its expense.
 * Returns { expenses: [...], rules: [...updated] } — nothing changes when nothing is due.
 */
export function dueRecurring(rules = [], now = new Date()) {
  const currentKey = monthKey(now.getFullYear(), now.getMonth());
  const expenses = [];
  let changed = false;
  const updated = rules.map((rule) => {
    if (rule.paused) return rule;
    let key = rule.lastKey;
    let next = nextKey(key);
    while (next <= currentKey) {
      const { year, month } = parseKey(next);
      const date = ruleDate(rule, year, month);
      if (date > now) break;
      expenses.push({
        amount: rule.amount,
        categoryId: rule.categoryId,
        merchant: rule.merchant || '',
        note: rule.note || '',
        date: date.toISOString(),
        source: 'recurring',
        recurringId: rule.id,
        ...(rule.goalId && { goalId: rule.goalId }),
      });
      key = next;
      next = nextKey(key);
    }
    if (key === rule.lastKey) return rule;
    changed = true;
    return { ...rule, lastKey: key };
  });
  return { expenses, rules: changed ? updated : rules };
}

/**
 * The lastKey for a paused rule that is turned back on: the payments whose date passed while it was paused
 * are skipped, so resuming doesn't book them all at once. The next one is booked on its usual day.
 */
export function resumedLastKey(rule, now = new Date()) {
  const thisMonth = ruleDate(rule, now.getFullYear(), now.getMonth());
  const prev = shiftMonth(now.getFullYear(), now.getMonth(), -1);
  const key = thisMonth <= now ? monthKey(now.getFullYear(), now.getMonth()) : monthKey(prev.year, prev.month);
  return key > rule.lastKey ? key : rule.lastKey;
}

// The next payment of every active rule, soonest first: [{ rule, date }]
export function upcomingPayments(rules = [], now = new Date()) {
  return rules
    .filter((r) => !r.paused)
    .map((rule) => {
      const { year, month } = parseKey(nextKey(rule.lastKey));
      return { rule, date: ruleDate(rule, year, month) };
    })
    .sort((a, b) => a.date - b.date);
}

// What the recurring rules still take from this month (not yet recorded)
export function pendingThisMonth(rules = [], now = new Date()) {
  const key = monthKey(now.getFullYear(), now.getMonth());
  return rules.filter((r) => !r.paused && r.lastKey < key).reduce((a, r) => a + r.amount, 0);
}

// The part of it that lowers today's limit: needs and wants, not savings
export const pendingSpend = (rules = [], now = new Date()) =>
  pendingThisMonth(rules.filter((r) => categoryById(r.categoryId)?.bucket !== 'savings'), now);

// Goal progress: the deposits booked to the goal, minus what was paid out of it (fromGoalId)
export function goalSaved(goal, expenses = []) {
  return expenses.reduce((a, e) => (e.goalId === goal.id ? a + e.amount : e.fromGoalId === goal.id ? a - e.amount : a), 0);
}

export function goalProgress(goal, expenses = []) {
  const saved = goalSaved(goal, expenses);
  return { saved, left: Math.max(0, goal.target - saved), progress: goal.target ? Math.min(1, Math.max(0, saved) / goal.target) : 0, done: saved >= goal.target };
}

// The goal Home and Charlie talk about: an unfinished one first. states: [{ g, p: goalProgress(g) }]
export const firstOpenGoal = (states = []) => [...states].sort((a, b) => Number(a.p.done) - Number(b.p.done))[0];

// How much to put aside every month to reach the goal by its deadline
export function monthlyNeeded(goal, saved, now = new Date()) {
  if (!goal.deadline) return null;
  const end = new Date(goal.deadline);
  // Deadlines are the 1st of a month ("до март" = by 1 March), so the months left are this one up to the one before
  const months = Math.max(1, (end.getFullYear() - now.getFullYear()) * 12 + end.getMonth() - now.getMonth());
  if (end <= now) return null;
  return Math.max(0, goal.target - saved) / months;
}

export const GOAL_ICONS = ['airplane', 'home', 'car', 'gift', 'laptop', 'school', 'medkit', 'paw', 'heart', 'umbrella', 'bicycle', 'phone-portrait'];

// Categories spent evenly through the month, so their daily average can be projected
export const VARIABLE_CATEGORIES = new Set(['groceries', 'transport', 'dining', 'fun']);

/**
 * Where the spending budget (see freeToSpend) ends at today's pace: what's free now (the 20% for savings kept), minus the usual daily
 * spending in the everyday categories (food, transport, dining, fun) for the days left.
 * A negative end means the money for needs and wants runs out before the month does, and the savings would pay for the rest.
 * Returns { end, perDayVariable, daysLeft } or null outside the current month.
 */
export function monthForecast(ov, now = new Date(), pending = 0) {
  const { isCurrent, daysLeft, daysInMonth } = ov.progress;
  if (!isCurrent || !ov.income) return null;
  const elapsed = Math.max(1, daysInMonth - daysLeft + 1);
  // A pace needs a week behind it: one big shop on the 2nd would otherwise look like overspending all month
  if (elapsed < MIN_PACE_DAYS) return null;
  // Only categories spent evenly through the month are extrapolated (same set as the advice).
  // One-off costs like rent, bills or a big purchase are already in `remaining` and must not be multiplied by the days left.
  const variable = ov.list
    .filter((e) => e.source !== 'recurring' && !e.goalId && countsInBudget(e) && VARIABLE_CATEGORIES.has(e.categoryId))
    .reduce((a, e) => a + e.amount, 0);
  const perDayVariable = variable / elapsed;
  // Today is partly spent already, so it counts as half a day
  // The same money as freeToSpend: the savings still to be put aside aren't for spending
  const free = spendRoom(ov) - pending - savingsReserve(ov);
  const end = free - perDayVariable * Math.max(0, daysLeft - 0.5);
  return { end, perDayVariable, daysLeft };
}

// Days of a month before its spending pace says anything
const MIN_PACE_DAYS = 7;

// A month the user only caught part of: they started logging after its first week
const PARTIAL_START_DAY = 7;

/**
 * Average monthly "needs" over the last full months: the base for the emergency fund.
 * The month the user started in is skipped when they began after its first week (half its costs
 * were never logged, so it would pull the average down), unless there's nothing else to go on.
 * With no earlier months at all it falls back to `fallback` (the planned needs budget) when given,
 * since a few days of this month say little about a whole month; otherwise to this month so far.
 */
export function averageNeeds(expenses = [], now = new Date(), months = 3, fallback = 0) {
  // Month lookups go through the shared index instead of scanning every expense once per month
  const needsIn = (year, month) =>
    filterMonth(expenses, year, month)
      .filter((e) => countsInBudget(e) && categoryById(e.categoryId)?.bucket === 'needs')
      .reduce((a, e) => a + e.amount, 0);
  let first = null;
  for (const e of expenses) {
    const d = new Date(e.date);
    if (!first || d < first) first = d;
  }
  const partial = (year, month) =>
    first && first.getFullYear() === year && first.getMonth() === month && first.getDate() > PARTIAL_START_DAY;

  const full = [];
  const partials = [];
  for (let i = 1; i <= months; i++) {
    const { year, month } = shiftMonth(now.getFullYear(), now.getMonth(), -i);
    const sum = needsIn(year, month);
    if (sum > 0) (partial(year, month) ? partials : full).push(sum);
  }
  const totals = full.length ? full : partials;
  if (!totals.length) return fallback > 0 ? fallback : needsIn(now.getFullYear(), now.getMonth());
  return totals.reduce((a, x) => a + x, 0) / totals.length;
}

// Emergency fund: 6 months of needs is the usual advice (3 is the floor for a steady income, more when it varies)
export const EMERGENCY_COVER = 6;
export const EMERGENCY_COVERS = [3, 6, 9, 12];
export const emergencyTarget = (needs, cover = EMERGENCY_COVER) => Math.ceil((needs * cover) / 10) * 10;
// The months a fund covers: its own choice, or for one made before that was stored, what its fixed target came to
export const emergencyCover = (goal, needs) =>
  goal?.cover || (needs > 0 && goal?.target ? Math.max(1, Math.round(goal.target / needs)) : EMERGENCY_COVER);

// Average monthly needs over the last 6 months; with no history, the planned needs budget of this month
export function emergencyNeeds({ expenses = [], incomes, incomeEntries }, now = new Date()) {
  const planned = monthIncome({ incomes, incomeEntries }, now.getFullYear(), now.getMonth()).total * currentSplit(now).needs;
  return averageNeeds(expenses, now, 6, planned);
}

// The emergency funds with their target following the current average needs (the same array when nothing changed)
export function syncEmergencyGoals(goals, needs) {
  if (!(needs > 0)) return goals;
  let changed = false;
  const next = goals.map((g) => {
    if (g.kind !== 'emergency') return g;
    const cover = emergencyCover(g, needs);
    const target = emergencyTarget(needs, cover);
    if (target === g.target && cover === g.cover) return g;
    changed = true;
    return { ...g, cover, target };
  });
  return changed ? next : goals;
}

// Hours until a wish may be bought (48-hour rule); 0 when it's ready to decide
export const WISH_HOURS = 48;
export const wishHoursLeft = (wish, now = new Date()) =>
  Math.max(0, Math.ceil(WISH_HOURS - (now - new Date(wish.createdAt)) / 3600000));

// Ready-made sinking funds for yearly costs
export const FUND_PRESETS = [
  { get name() { return t('Застраховка'); }, icon: 'shield-checkmark' },
  { get name() { return t('Данъци'); }, icon: 'document-text' },
  { get name() { return t('ГТП и гуми'); }, icon: 'car' },
  { get name() { return t('Коледа'); }, icon: 'gift' },
  { get name() { return t('Ваканция'); }, icon: 'airplane' },
];

const LEFTOVER_MIN_ENTRIES = 3;

/**
 * Month end: what's left of a closed month's income goes into savings, as a "Savings" entry on its last day
 * (source 'leftover', leftoverOf: its month). Months from `from` (the month this started) up to last month.
 * leftovers: { 'YYYY-MM': true } for months already handled, so an entry the user deleted isn't added again.
 * An entry still there follows later edits of its month (a forgotten expense added lowers it).
 * Returns { expenses, leftovers, moved: [{ key, month, amount }] }, or null when nothing changes.
 */
export function syncLeftovers({ expenses = [], incomes = {}, incomeEntries = [], leftovers = {}, from }, now = new Date()) {
  if (!from) return null;
  const currentKey = monthKey(now.getFullYear(), now.getMonth());
  let { year, month } = parseKey(from);
  let list = expenses;
  let marks = leftovers;
  const moved = [];
  while (monthKey(year, month) < currentKey) {
    const key = monthKey(year, month);
    const own = list.find((e) => e.leftoverOf === key);
    const entries = filterMonth(list, year, month).filter((e) => e.leftoverOf !== key && countsInBudget(e));
    const spent = entries.reduce((a, e) => a + e.amount, 0);
    // A month with hardly anything written down isn't a real leftover: it waits (like the month-end score)
    const made = entries.filter((e) => e.source !== 'recurring').length;
    const income = monthIncome({ incomes, incomeEntries }, year, month).total;
    const left = Math.round(Math.max(0, income - spent) * 100) / 100;
    if (!marks[key] && made >= LEFTOVER_MIN_ENTRIES) {
      marks = { ...marks, [key]: true };
      if (left > 0) {
        // The last minute of the month, so it's that month's money and never today's spending
        const date = new Date(year, month + 1, 0, 23, 59).toISOString();
        list = [
          { id: `leftover-${key}`, amount: left, categoryId: 'saving', merchant: '', note: t('Остатък от {0}', { 0: monthLower(month) }), date, loggedAt: date, source: 'leftover', leftoverOf: key },
          ...list,
        ];
        moved.push({ key, month, amount: left });
      }
    } else if (own && Math.abs(own.amount - left) >= 0.005) {
      list = left > 0 ? list.map((e) => (e === own ? { ...e, amount: left } : e)) : list.filter((e) => e !== own);
    }
    ({ year, month } = shiftMonth(year, month, 1));
  }
  return list !== expenses || marks !== leftovers ? { expenses: list, leftovers: marks, moved } : null;
}
