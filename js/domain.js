// CashView domain logic: pure functions, no DOM. Mirrors the Android app (il.cashview.domain), version 1.5.
import { Classifier, Hebrew, INCOME, OTHER, normalize, phraseKeys } from './classifier.js';
import { WORDS } from './lexicon.js';

export { Classifier, Hebrew, INCOME, OTHER, normalize };
export const TOTAL = 'ALL';
export const OTHERS = 'שאר הקטגוריות';

export const EXPENSE_CATEGORIES = ['מזון ומכולת', 'אוכל בחוץ', 'תחבורה', 'דיור', 'חשבונות', 'בריאות', 'בילויים',
  'קניות', 'חינוך', 'מנויים', 'משפחה וילדים', 'חיסכון והשקעות', OTHER];
export const COLORED = ['תחבורה', 'אוכל בחוץ', 'מזון ומכולת', 'חשבונות', 'דיור', 'קניות', 'בילויים'];
export const ALL_CATEGORIES = [...EXPENSE_CATEGORIES, INCOME];
export const KEYWORDS = WORDS;

export const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
export const WEEKDAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']; // Date.getDay() order
export const WEEKDAYS_SHORT = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];

// ---------- dates (local time) ----------
export const DAY = 86400000;
export const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes(), d.getSeconds());
/** Same day/time n months away, clamped to month length (like java.time plusMonths). */
export const addMonths = (d, n) => {
  const y = d.getFullYear(), m = d.getMonth() + n;
  const last = new Date(y, m + 1, 0).getDate();
  return new Date(y, m, Math.min(d.getDate(), last), d.getHours(), d.getMinutes(), d.getSeconds());
};
export const monthStart = (d) => new Date(d.getFullYear(), d.getMonth(), 1);
export const daysInMonth = (d) => new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
export const monthIndex = (d) => d.getFullYear() * 12 + d.getMonth();
export const fromMonthIndex = (i) => new Date(Math.floor(i / 12), i % 12, 1);
export const monthRange = (d) => [monthStart(d).getTime(), new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime()];
export const daysBetween = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / DAY);
export const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
/** Epoch day (as java.time LocalDate.toEpochDay) <-> local date. Used for savings deadlines in the backup file. */
export const toEpochDay = (d) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
export const fromEpochDay = (n) => { const u = new Date(n * DAY); return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate()); };
export const monthLabel = (d) => `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
export const dmy = (d) => `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;
const pad2 = (n) => String(n).padStart(2, '0');

// ---------- money ----------
const nf = new Intl.NumberFormat('he-IL', { maximumFractionDigits: 0 });
export const money = (v) => '₪' + nf.format(Math.round(Math.abs(v)));
/** Amount isolated left-to-right so "כ-₪1,234" keeps its order inside Hebrew text. */
const m = (v) => '⁦' + money(v) + '⁩';
const pct = (v) => Math.round(v * 100) + '%';
const sum = (l) => l.reduce((s, t) => s + t.amount, 0);
const inRange = (txs, f, t) => txs.filter((x) => x.timestamp >= f && x.timestamp < t);
const groupBy = (l, key) => { const g = new Map(); for (const x of l) { const k = key(x); let a = g.get(k); if (!a) g.set(k, (a = [])); a.push(x); } return g; };

// ---------- tags ----------
/** Tags are stored like the Android app: comma-separated, without '#'. */
export const tagList = (tx) => (tx.tags ? tx.tags.split(',').map((t) => t.trim()).filter(Boolean) : []);
export const joinTags = (tags) => [...new Set(tags.map((t) => t.trim().replace(/^[#＃]+|[#＃]+$/g, '')).filter(Boolean))].join(',');
// "#עבודה", "# עבודה" (space before a word), "#חופשה-באילת", full-width "＃", and "עבודה#" (the # typed after the word, easy in Hebrew).
const TAG_RE = /[#＃](?:\s(?=\p{L}))?([\p{L}\p{N}_-]*[\p{L}\p{N}_])/gu;
const TRAILING_TAG_RE = /(?<![\p{L}\p{N}_#＃-])(\p{L}[\p{L}\p{N}_-]*)[#＃](?![\p{L}\p{N}_])/gu;
/** "#חופשה_באילת" → tag "חופשה_באילת"; the tags are removed from the text. Duplicates are dropped. */
export function extractTags(input) {
  const tags = [];
  let text = input.replace(TAG_RE, (_, t) => { tags.push(t); return ' '; });
  text = text.replace(TRAILING_TAG_RE, (_, t) => { tags.push(t); return ' '; });
  return [text.replace(/[#＃]/g, ' ').replace(/\s+/g, ' ').trim(), [...new Set(tags)]];
}
export const allTags = (txs) => [...new Set([...txs].sort((a, b) => b.timestamp - a.timestamp).flatMap(tagList))];
export function tagSummary(tag, txs) {
  const l = txs.filter((t) => tagList(t).includes(tag)), exp = l.filter((t) => !t.isIncome);
  const times = l.map((t) => t.timestamp);
  const byCat = [...groupBy(exp, (t) => t.category)].map(([c, x]) => [c, sum(x)]).sort((a, b) => b[1] - a[1]);
  return { tag, count: l.length, expenses: sum(exp), income: sum(l.filter((t) => t.isIncome)),
    first: times.length ? startOfDay(new Date(Math.min(...times))) : null, last: times.length ? startOfDay(new Date(Math.max(...times))) : null, byCategory: byCat };
}

// ---------- parser ----------
export const NO_DESCRIPTION = 'ללא תיאור';
const CURRENCY = ['ש"ח', 'ש״ח', 'שקלים', 'שקל', '₪'];
export const INCOME_WORDS = ['משכורת', 'משכורות', 'שכר', 'החזר', 'החזרים', 'קיבלתי', 'מענק', 'בונוס', 'הכנסה', 'הכנסות', 'זיכוי', 'העברה מ', 'דמי',
  'קצבה', 'קצבת', 'דיבידנד', 'מכרתי', 'פיצוי', 'זכיתי', 'החזר מס', 'פרילנס'];
/** Phrases that contain an income word but are expenses ("שכר דירה", "החזר הלוואה"). */
const EXPENSE_PHRASES = ['החזר הלוואה', 'החזר משכנתא', 'החזר חוב', 'החזר הלואה', 'שכר טרחה', 'דמי ניהול', 'דמי חבר', 'דמי חברות', 'דמי הרשמה', 'דמי פיגורים'].map(Hebrew.clean);
const MULTI_WORD_EXPENSE = [...phraseKeys, ...EXPENSE_PHRASES];
const CLEAN_INCOME = INCOME_WORDS.map(Hebrew.clean);

export function isIncomeText(description) {
  const d = Hebrew.clean(description);
  if (!d) return false;
  const padded = ` ${d} `;
  if (MULTI_WORD_EXPENSE.some((k) => padded.includes(` ${k} `) || (k.includes(' ') && d.includes(k)))) return false;
  const tokens = d.split(' ');
  return CLEAN_INCOME.some((w) => (w.includes(' ') ? d.includes(w) : tokens.some((t) => Hebrew.forms(t).some((f) => f.text === w))));
}

/** "קפה ומאפה 32 #עבודה" -> {ok, amount, description, isIncome, tags} or {ok:false, error}. */
export function parse(input) {
  let [text, tags] = extractTags(input);
  for (const c of CURRENCY) text = text.split(c).join(' ');
  const matches = [...text.matchAll(/\d[\d,]*(?:\.\d+)?/g)];
  if (!matches.length) return { ok: false, error: 'חסר סכום' };
  const mt = matches[matches.length - 1];
  const amount = parseFloat(mt[0].replace(/,/g, ''));
  if (!isFinite(amount)) return { ok: false, error: 'סכום לא תקין' };
  if (!(amount > 0)) return { ok: false, error: 'הסכום חייב להיות גדול מאפס' };
  const description = (text.slice(0, mt.index) + text.slice(mt.index + mt[0].length)).trim().replace(/\s+/g, ' ') || NO_DESCRIPTION;
  return { ok: true, amount, description, isIncome: isIncomeText(description), tags };
}

/** Convenience wrapper; screens keep one Classifier per data change instead. */
export const classify = (description, isIncome = false, rules = [], history = []) => new Classifier(rules, history).classify(description, isIncome);

// ---------- recurring ----------
export const dueDate = (monthDate, day) => new Date(monthDate.getFullYear(), monthDate.getMonth(), Math.min(day, daysInMonth(monthDate)), 9, 0);
export const initialLastApplied = (now) => monthIndex(now) - 1;

/** Transactions due by `now` that weren't created yet (catches up missed months). */
export function applyRecurring(r, now) {
  const out = []; let last = r.lastAppliedMonth;
  for (let i = r.lastAppliedMonth + 1; i <= monthIndex(now); i++) {
    const at = dueDate(fromMonthIndex(i), r.dayOfMonth);
    if (at > now) break;
    out.push({ amount: r.amount, description: r.description, category: r.category, isIncome: r.isIncome, timestamp: at.getTime(), recurringId: r.id, isDemo: !!r.isDemo, note: '', tags: '' });
    last = i;
  }
  return { transactions: out, lastAppliedMonth: last };
}

export function nextRecurringDate(r, now) {
  const thisMonth = dueDate(now, r.dayOfMonth);
  return thisMonth > now && monthIndex(now) > r.lastAppliedMonth ? thisMonth : dueDate(addMonths(monthStart(now), 1), r.dayOfMonth);
}

// ---------- budgets ----------
export const budgetState = (spent, limit) => (limit <= 0 || spent >= limit ? 'over' : spent >= limit * 0.8 ? 'near' : 'ok');
export const spentFor = (category, monthTxs) => monthTxs.filter((t) => !t.isIncome && (category === TOTAL || t.category === category)).reduce((s, t) => s + t.amount, 0);

export function budgetStatuses(goals, txs, now) {
  const [f, t] = monthRange(now);
  const month = inRange(txs, f, t);
  const left = daysInMonth(now) - now.getDate();
  return [...goals].sort((a, b) => (a.category === TOTAL ? -1 : b.category === TOTAL ? 1 : ALL_CATEGORIES.indexOf(a.category) - ALL_CATEGORIES.indexOf(b.category)))
    .map((g) => {
      const spent = spentFor(g.category, month);
      return { goal: g, spent, state: budgetState(spent, g.monthlyLimit), ratio: g.monthlyLimit > 0 ? spent / g.monthlyLimit : 0,
        left: g.monthlyLimit - spent, perDay: Math.max(0, (g.monthlyLimit - spent) / (left + 1)) };
    });
}

export const projectMonth = (spent, now) => (spent / now.getDate()) * daysInMonth(now);
const budgetLabel = (c) => (c === TOTAL ? 'התקציב הכולל' : 'תקציב ' + c);
export const alertKey = (cat, now, suffix) => `${cat}|${monthIndex(now)}|${suffix}`;

/** 80% and 100% once a month each (both at once → only 100%); pace warning once a month from day 7. */
export function pendingAlerts(s, now, sent) {
  const g = s.goal, k80 = alertKey(g.category, now, '80'), k100 = alertKey(g.category, now, '100'), kPace = alertKey(g.category, now, 'pace');
  const daysLeft = daysInMonth(now) - now.getDate();
  if (s.spent >= g.monthlyLimit && !sent.has(k100))
    return [{ key: k100, title: 'חריגה מתקציב', text: `חרגת מ${budgetLabel(g.category)}: הוצאת ${money(s.spent)} מתוך ${money(g.monthlyLimit)}.`, keys: [k80, k100] }];
  if (s.spent >= g.monthlyLimit * 0.8 && !sent.has(k80) && !sent.has(k100))
    return [{ key: k80, title: 'מתקרב לגבול', text: `הגעת ל-80% מ${budgetLabel(g.category)}, ונשארו ${daysLeft} ימים לסוף החודש. אפשר להאט קצת.`, keys: [k80] }];
  if (s.spent < g.monthlyLimit * 0.8 && !sent.has(k80) && !sent.has(kPace) && now.getDate() >= 7) {
    const p = projectMonth(s.spent, now);
    if (p > g.monthlyLimit) return [{ key: kPace, title: 'קצב ההוצאות', text: `בקצב הנוכחי תגיע ל-${money(p)} ב${budgetLabel(g.category)} עד סוף החודש.`, keys: [kPace] }];
  }
  return [];
}

export function monthSummary(txs, goals, now) {
  const [f, t] = monthRange(now);
  const mo = inRange(txs, f, t);
  const income = sum(mo.filter((x) => x.isIncome)), expenses = sum(mo.filter((x) => !x.isIncome));
  const total = goals.find((g) => g.category === TOTAL)?.monthlyLimit;
  const cap = total ?? income;
  const passed = now.getDate(), left = daysInMonth(now) - passed, remaining = cap - expenses;
  return { income, expenses, balance: income - expenses, daysPassed: passed, daysLeft: left,
    perDay: remaining > 0 ? remaining / (left + 1) : 0, overBy: remaining < 0 ? -remaining : 0, hasBudget: total != null };
}

// ---------- stats ----------
export const PERIODS = [['week', 'שבוע'], ['month', 'חודש'], ['year', 'שנה']];
const back = (period, d) => (period === 'week' ? addDays(d, -7) : period === 'month' ? addMonths(d, -1) : addMonths(d, -12));
export const previousLabel = (p) => ({ week: 'השבוע הקודם', month: 'החודש הקודם', year: 'השנה הקודמת' }[p]);
export const prevIn = (p) => 'ב' + previousLabel(p).slice(1);

/** The selected window. offset 0 is the current period up to now; -1 the one before (complete), and so on.
 *  The previous range always ends at the same point inside its period, so comparisons are fair. */
export function ranges(period, now, offset = 0) {
  const today = startOfDay(now);
  let start, fullEnd;
  if (period === 'week') { start = addDays(addDays(today, -6), 7 * offset); fullEnd = addDays(start, 7); }
  else if (period === 'month') { start = addMonths(monthStart(now), offset); fullEnd = addMonths(start, 1); }
  else { start = new Date(now.getFullYear() + offset, 0, 1); fullEnd = new Date(now.getFullYear() + offset + 1, 0, 1); }
  const end = offset === 0 ? now : fullEnd;
  return { current: { start, end, fullEnd }, previous: { start: back(period, start), end: offset === 0 ? back(period, now) : start, fullEnd: start } };
}

export function periodLabel(period, r, current) {
  const s = r.start;
  if (period === 'week') {
    const e = addDays(r.fullEnd, -1);
    if (current) return '7 הימים האחרונים';
    return s.getMonth() === e.getMonth() ? `${s.getDate()}–${e.getDate()} ב${MONTHS[s.getMonth()]}` : `${s.getDate()} ב${MONTHS[s.getMonth()]} – ${e.getDate()} ב${MONTHS[e.getMonth()]}`;
  }
  return period === 'month' ? monthLabel(s) : String(s.getFullYear());
}

export function overCount(goals, txs, r) {
  if (!goals.length) return 0;
  let n = 0;
  for (let i = monthIndex(r.start); i <= monthIndex(r.end); i++) {
    const [f, t] = monthRange(fromMonthIndex(i)); const month = inRange(txs, f, t);
    n += goals.filter((g) => spentFor(g.category, month) > g.monthlyLimit).length;
  }
  return n;
}

export function health(income, expenses, goals, all, r, now) {
  const savings = income > 0 ? Math.min(1, Math.max(0, (income - expenses) / income / 0.2)) : 0;
  const st = budgetStatuses(goals, all, now);
  const budgets = goals.length ? st.filter((s) => s.state !== 'over').length / goals.length : 0.6;
  const stability = 1 - Math.min(1, overCount(goals, all, r) / 5);
  const score = Math.round(savings * 50 + budgets * 25 + stability * 25);
  const label = score >= 80 ? 'מצוין' : score >= 60 ? 'טוב' : score >= 40 ? 'דורש תשומת לב' : 'במצב קשה';
  return { score, label, savings, budgets, stability };
}

export function anomalies(all, current) {
  const st = new Map();
  for (const [c, l] of groupBy(all.filter((t) => !t.isIncome && t.recurringId == null), (t) => t.category)) {
    const mean = sum(l) / l.length;
    st.set(c, { n: l.length, mean, sd: Math.sqrt(l.reduce((a, t) => a + (t.amount - mean) ** 2, 0) / l.length) });
  }
  return current.filter((t) => !t.isIncome && t.recurringId == null).flatMap((t) => {
    const s = st.get(t.category);
    return s && s.n >= 8 && t.amount > s.mean + 2.5 * s.sd && t.amount > 2 * s.mean ? [{ tx: t, ratio: t.amount / s.mean }] : [];
  }).sort((a, b) => b.ratio - a.ratio);
}

function cumulative(txs, start, days) {
  if (days <= 0) return [];
  const d = new Array(days).fill(0);
  for (const t of txs) { const i = daysBetween(start, new Date(t.timestamp)); if (i >= 0 && i < days) d[i] += t.amount; }
  let acc = 0; return d.map((v) => (acc += v));
}

function buckets(txs, r, mode, now) {
  const out = []; let s = startOfDay(r.start); const end = startOfDay(r.fullEnd); const today = startOfDay(now);
  while (s < end) {
    const e = mode === 'day' ? addDays(s, 1) : mode === 'week' ? addDays(s, 7) : new Date(s.getFullYear(), s.getMonth() + 1, 1);
    const l = inRange(txs, s.getTime(), Math.min(e, end));
    const label = mode === 'day' ? `${s.getDate()}` : mode === 'week' ? `${s.getDate()}.${s.getMonth() + 1}` : MONTHS[s.getMonth()].slice(0, 3);
    const long = mode === 'day' ? `${WEEKDAYS[s.getDay()]}, ${s.getDate()} ב${MONTHS[s.getMonth()]}` : mode === 'week' ? `שבוע מ-${s.getDate()} ב${MONTHS[s.getMonth()]}` : monthLabel(s);
    out.push({ start: s, label, long, income: sum(l.filter((t) => t.isIncome)), expenses: sum(l.filter((t) => !t.isIncome)), future: s > today });
    s = e;
  }
  return out;
}

export function computeStats(all, goals, period, incomeMode, category, now, offset = 0) {
  const earliest = all.length ? new Date(Math.min(...all.map((t) => t.timestamp))) : null;
  const { current: cur, previous: prev } = ranges(period, now, offset);
  const isCurrent = offset === 0;
  const catF = (l) => (category ? l.filter((t) => t.category === category) : l);
  const curAll = inRange(all, cur.start.getTime(), cur.end.getTime());
  const prevAll = inRange(all, prev.start.getTime(), prev.end.getTime());
  const curF = catF(curAll), prevF = catF(prevAll);
  const income = sum(curF.filter((t) => t.isIncome)), expenses = sum(curF.filter((t) => !t.isIncome));
  const prevIncome = sum(prevF.filter((t) => t.isIncome)), prevExpenses = sum(prevF.filter((t) => !t.isIncome));
  const typed = curF.filter((t) => t.isIncome === incomeMode);
  const elapsed = Math.max(1, daysBetween(cur.start, cur.end) + 1);
  const bucketing = period === 'year' ? 'month' : 'day';

  const bk = buckets(curF, cur, bucketing, now);
  const variableBuckets = buckets(curF.filter((t) => t.recurringId == null), cur, bucketing, now);
  // Cash flow: the six calendar months ending with the selected period.
  const flowEnd = monthStart(isCurrent ? now : addDays(cur.fullEnd, -1));
  const cashFlow = buckets(catF(all), { start: addMonths(flowEnd, -5), end: now, fullEnd: addMonths(flowEnd, 1) }, 'month', now);

  const cumLength = daysBetween(cur.start, cur.fullEnd);
  const lastDay = isCurrent ? startOfDay(now) : addDays(cur.fullEnd, -1);
  const cumCurrent = cumulative(typed, cur.start, daysBetween(cur.start, lastDay) + 1);
  // The previous-period line spans that whole period (not only up to the same point).
  const prevFull = catF(inRange(all, prev.start.getTime(), prev.fullEnd.getTime())).filter((t) => t.isIncome === incomeMode);
  const cumPrevious = cumulative(prevFull, prev.start, daysBetween(prev.start, prev.fullEnd));

  const curExp = curAll.filter((t) => !t.isIncome); const expTotal = sum(curExp);
  const byCatExp = Object.fromEntries([...groupBy(curExp, (t) => t.category)].map(([c, l]) => [c, sum(l)]));
  const donut = [];
  if (expTotal > 0) {
    for (const c of COLORED) if (byCatExp[c]) donut.push({ category: c, amount: byCatExp[c], pct: byCatExp[c] / expTotal });
    const rest = Object.entries(byCatExp).filter(([c]) => !COLORED.includes(c)).reduce((s, [, v]) => s + v, 0);
    if (rest > 0) donut.push({ category: OTHERS, amount: rest, pct: rest / expTotal });
  }

  const typedAll = curAll.filter((t) => t.isIncome === incomeMode); const typedTotal = sum(typedAll);
  const prevByCategory = Object.fromEntries([...groupBy(prevAll.filter((t) => t.isIncome === incomeMode), (t) => t.category)].map(([c, l]) => [c, sum(l)]));
  const byCategory = [...groupBy(typedAll, (t) => t.category)].map(([c, l]) => {
    const s = sum(l), p = prevByCategory[c];
    return { category: c, amount: s, pct: typedTotal ? s / typedTotal : 0, change: p > 0 ? (s - p) / p : null };
  }).sort((a, b) => b.amount - a.amount);

  // Heat map & weekday averages (selected type, without fixed transactions).
  const variable = typed.filter((t) => t.recurringId == null);
  const heat = Array.from({ length: 7 }, () => new Array(6).fill(0));
  for (const t of variable) { const d = new Date(t.timestamp); heat[d.getDay()][Math.floor(d.getHours() / 4)] += t.amount; }
  const occ = new Array(7).fill(0); for (let d = startOfDay(cur.start); d <= lastDay; d = addDays(d, 1)) occ[d.getDay()]++;
  const wsum = new Array(7).fill(0); for (const t of variable) wsum[new Date(t.timestamp).getDay()] += t.amount;
  const weekday = wsum.map((v, i) => (occ[i] ? v / occ[i] : 0));

  const merchants = [...groupBy(typed.filter((t) => t.recurringId == null || incomeMode), (t) => normalize(t.description))]
    .map(([, l]) => ({ name: l[0].description, total: sum(l), count: l.length })).sort((a, b) => b.total - a.total).slice(0, 6);

  // Forecast: always the calendar month / last 3 full months, respecting the category filter.
  const [mf, mt] = monthRange(now);
  const spentMonth = sum(catF(all).filter((t) => !t.isIncome && t.timestamp >= mf && t.timestamp < mt));
  const forecastMonth = projectMonth(spentMonth, now);
  const totalBudget = goals.find((g) => g.category === (category || TOTAL))?.monthlyLimit ?? null;
  const last3 = [1, 2, 3].map((i) => { const [f, t] = monthRange(addMonths(monthStart(now), -i)); return inRange(catF(all), f, t); }).filter((l) => l.length);
  const avg = (f) => (last3.length ? last3.map(f).reduce((a, b) => a + b, 0) / last3.length : 0);
  const avgExp3 = avg((l) => sum(l.filter((t) => !t.isIncome))), avgInc3 = avg((l) => sum(l.filter((t) => t.isIncome)));

  const r = {
    period, offset, isCurrent, ranges: { current: cur, previous: prev }, label: periodLabel(period, cur, isCurrent),
    canGoBack: earliest != null && earliest < cur.start,
    income, expenses, prevIncome, prevExpenses, net: income - expenses, savingsRate: income > 0 ? (income - expenses) / income : 0,
    avgPerDay: sum(typed) / elapsed, largest: typed.reduce((mx, t) => (!mx || t.amount > mx.amount ? t : mx), null),
    health: health(income, expenses, goals, all, cur, now), bucketing, buckets: bk, variableBuckets, cashFlow, prevByCategory,
    cumCurrent, cumPrevious, cumLength: Math.max(cumLength, 1), donut, byCategory, heat, weekday, merchants,
    spentMonth, forecastMonth, totalBudget, forecastNextMonth: avgExp3, forecastSavings: avgInc3 - avgExp3,
    anomalies: anomalies(all, curF), count: curF.length,
  };
  r.primary = incomeMode ? income : expenses;
  r.primaryPrev = incomeMode ? prevIncome : prevExpenses;
  r.insights = insights(r, all, incomeMode, avgInc3, now);
  r.notes = buildNotes(r, all, goals, curF, prevF, incomeMode, category, now);
  return r;
}

function insights(r, all, incomeMode, avgIncome, now) {
  const out = [];
  if (r.weekday.some((v) => v > 0)) {
    const idx = [...r.weekday.keys()];
    const hi = idx.reduce((a, b) => (r.weekday[b] > r.weekday[a] ? b : a));
    const lo = idx.filter((i) => r.weekday[i] > 0).reduce((a, b) => (r.weekday[b] < r.weekday[a] ? b : a));
    out.push({ kind: 'calendar', text: incomeMode ? `הכי הרבה נכנס בימי ${WEEKDAYS[hi]} (${money(r.weekday[hi])} בממוצע), והכי מעט בימי ${WEEKDAYS[lo]}.`
      : `היום היקר בשבוע הוא ${WEEKDAYS[hi]} (${money(r.weekday[hi])} בממוצע), והזול הוא ${WEEKDAYS[lo]} (${money(r.weekday[lo])}).` });
  }
  let best = null; r.heat.forEach((row, d) => row.forEach((v, b) => { if (v > 0 && (!best || v > best.v)) best = { d, b, v }; }));
  if (best) out.push({ kind: 'clock', text: `שעות השיא: ימי ${WEEKDAYS[best.d]} בין ${pad2(best.b * 4)}:00 ל-${pad2(best.b * 4 + 4)}:00.` });
  const p = r.primaryPrev, c = r.primary;
  if (p > 0) { const ch = (c - p) / p; out.push({ kind: 'trend', text: `${incomeMode ? 'ההכנסות' : 'ההוצאות'} ${ch >= 0 ? 'גבוהות' : 'נמוכות'} ב-${Math.round(Math.abs(ch) * 100)}% מאותה נקודה בתקופה הקודמת.` }); }
  if (avgIncome > 0) {
    const [f, t] = monthRange(addMonths(monthStart(now), -1));
    const fixed = sum(all.filter((x) => !x.isIncome && x.recurringId != null && x.timestamp >= f && x.timestamp < t));
    if (fixed > 0) out.push({ kind: 'repeat', text: `ההוצאות הקבועות הן ${Math.round((fixed / avgIncome) * 100)}% מההכנסה החודשית הממוצעת.` });
  }
  if (!incomeMode && all.length) {
    const yearAgo = addMonths(now, -12).getTime();
    const g = [...groupBy(all.filter((t) => !t.isIncome && t.recurringId == null && t.timestamp >= yearAgo), (t) => t.category)].map(([c2, l]) => [c2, sum(l)]);
    const top = g.sort((a, b) => b[1] - a[1])[0];
    if (top) {
      const months = Math.min(12, Math.max(1, monthIndex(now) - monthIndex(new Date(Math.min(...all.map((t) => t.timestamp)))) + 1));
      out.push({ kind: 'savings', text: `קיצוץ של 10% ב${top[0]} יחסוך כ-${money((top[1] / months) * 12 * 0.1)} בשנה.` });
    }
  }
  return out;
}

const weekend = (d) => d.getDay() === 5 || d.getDay() === 6;

/** "Worth knowing": sentences produced only when the data has something real to say. tone: 'neutral'|'good'|'bad'. */
function buildNotes(r, all, goals, cur, prev, incomeMode, category, now) {
  const out = []; const add = (title, text, tone = 'neutral') => out.push({ title, text, tone });
  const range = r.ranges.current;
  const lastDay = r.isCurrent ? startOfDay(now) : addDays(range.fullEnd, -1);
  const days = daysBetween(range.start, lastDay) + 1;
  const pin = prevIn(r.period);

  if (incomeMode) {
    const inc = cur.filter((t) => t.isIncome), total = sum(inc);
    if (total > 0) {
      const top = [...groupBy(inc, (t) => normalize(t.description)).values()].reduce((a, b) => (sum(b) > sum(a) ? b : a));
      const share = sum(top) / total;
      if (share >= 0.5 && inc.length > 1) add('המקור העיקרי', `${pct(share)} מההכנסות הגיעו מ${top[0].description}.`);
      const p = sum(prev.filter((t) => t.isIncome));
      if (p > 0 && Math.abs(total - p) / p >= 0.1)
        add(total > p ? 'יותר הכנסות' : 'פחות הכנסות', `נכנסו ${m(Math.abs(total - p))} ${total > p ? 'יותר' : 'פחות'} מאשר באותה נקודה ${pin}.`, total > p ? 'good' : 'bad');
    }
    return out;
  }

  // 1. Unusual expenses.
  for (const a of r.anomalies.slice(0, 3)) {
    const d = new Date(a.tx.timestamp);
    add(`${a.tx.description} · ${m(a.tx.amount)}`, `פי ${a.ratio.toFixed(1)} מהוצאה רגילה ב${a.tx.category} (${d.getDate()}.${d.getMonth() + 1}).`, 'bad');
  }

  // 2. Budgets this month: pressure, overruns, and when a budget will run out at the current pace.
  if (r.isCurrent && r.period === 'month') {
    const dim = daysInMonth(now), daysLeft = dim - now.getDate();
    for (const s of budgetStatuses(goals.filter((g) => category == null || g.category === category), all, now)) {
      const name = budgetLabel(s.goal.category);
      if (s.state === 'over') add(`חריגה מ${name}`, `הוצאת ${m(s.spent)} מתוך ${m(s.goal.monthlyLimit)}, ${m(-s.left)} מעל.`, 'bad');
      else if (s.state === 'near') add(`${name} מתקרב לגבול`, `נשארו ${m(s.left)} ל-${daysLeft} ימים, כ-${m(s.perDay)} ליום.`, 'bad');
      else {
        const rate = s.spent / now.getDate();
        if (rate > 0 && now.getDate() >= 5) {
          const runOut = Math.floor(s.goal.monthlyLimit / rate) + 1;
          if (runOut <= dim) add(`${name} ייגמר מוקדם`, `בקצב הנוכחי הוא ייגמר בערך ב-${runOut} בחודש. כדי לעמוד בו, אפשר להוציא עד ${m(s.perDay)} ליום.`, 'bad');
        }
      }
    }
  }

  const exp = cur.filter((t) => !t.isIncome);
  const variable = exp.filter((t) => t.recurringId == null);
  const variableTotal = sum(variable);

  // 3. Biggest category moves vs the same point last period.
  if (category == null) {
    const prevByCat = Object.fromEntries([...groupBy(prev.filter((t) => !t.isIncome), (t) => t.category)].map(([c, l]) => [c, sum(l)]));
    const moves = [...groupBy(exp, (t) => t.category)].map(([c, l]) => [c, sum(l)])
      .flatMap(([c, v]) => { const p = prevByCat[c]; return p > 0 ? [[c, v - p, (v - p) / p]] : []; })
      .filter((x) => Math.abs(x[1]) >= 150 && Math.abs(x[2]) >= 0.15);
    if (moves.length) {
      const up = moves.reduce((a, b) => (b[1] > a[1] ? b : a)), down = moves.reduce((a, b) => (b[1] < a[1] ? b : a));
      if (up[1] > 0) add(`${up[0]} עלה`, `${m(up[1])} יותר (${pct(up[2])}) מאשר באותה נקודה ${pin}.`, 'bad');
      if (down[1] < 0) add(`${down[0]} ירד`, `${m(-down[1])} פחות (${pct(-down[2])}) מאשר באותה נקודה ${pin}.`, 'good');
    }
  }

  // 4. Savings rate trend.
  if (category == null && r.income > 0 && r.prevIncome > 0) {
    const nowRate = r.savingsRate, prevRate = (r.prevIncome - r.prevExpenses) / r.prevIncome;
    if (Math.abs(nowRate - prevRate) >= 0.05)
      add('כמה נשאר מההכנסה', `נשארו ${pct(nowRate)} מההכנסה, לעומת ${pct(prevRate)} באותה נקודה ${pin}.`, nowRate > prevRate ? 'good' : 'bad');
  }

  // 5. Weekend vs weekdays (variable spending).
  if (r.period !== 'week' || days >= 7) {
    let weekendDays = 0, weekDays = 0;
    for (let d = startOfDay(range.start); d <= lastDay; d = addDays(d, 1)) weekend(d) ? weekendDays++ : weekDays++;
    const we = variable.filter((t) => weekend(new Date(t.timestamp))), wd = variable.filter((t) => !weekend(new Date(t.timestamp)));
    if (weekendDays >= 2 && weekDays >= 5 && we.length && wd.length) {
      const a = sum(we) / weekendDays, b = sum(wd) / weekDays, ratio = a / b;
      if (ratio >= 1.3) add('סופי שבוע יקרים יותר', `בשישי ושבת יוצאים בממוצע ${m(a)} ליום, פי ${ratio.toFixed(1)} מימי חול (${m(b)}).`);
      else if (ratio <= 0.77) add('ימי חול יקרים יותר', `בימי חול יוצאים בממוצע ${m(b)} ליום, לעומת ${m(a)} בשישי ושבת.`);
    }
  }

  // 6. Small purchases add up.
  const small = variable.filter((t) => t.amount <= 50);
  if (small.length >= 8 && variableTotal > 0 && sum(small) / variableTotal >= 0.05)
    add('הקטנות מצטברות', `${small.length} קניות של עד ₪50 הצטברו ל-${m(sum(small))}, ${pct(sum(small) / variableTotal)} מההוצאות המשתנות.`);

  // 7. Most frequent place.
  const places = [...groupBy(variable, (t) => normalize(t.description)).values()];
  if (places.length) {
    const l = places.reduce((a, b) => (b.length > a.length ? b : a));
    if (l.length >= 4) {
      const total = sum(l), yearly = r.period === 'year' ? null : (total / days) * 365;
      add('המקום הקבוע', `${l[0].description}: ${l.length} פעמים, ${m(total / l.length)} בממוצע לפעם` + (yearly != null ? `. בקצב הזה זה כ-${m(yearly)} בשנה.` : '.'));
    }
  }

  // 8. Days without spending.
  if (r.period !== 'year' && days >= 7) {
    const spendDays = new Set(variable.map((t) => startOfDay(new Date(t.timestamp)).getTime()));
    const free = days - spendDays.size;
    if (free >= 2) add('ימים בלי הוצאות', `היו ${free} ימים בלי שום הוצאה משתנה, מתוך ${days}.`, 'good');
  }

  // 9. The heaviest day / month.
  if (r.period === 'year') {
    const thisMonth = monthStart(now).getTime(); // the month in progress isn't comparable yet
    const months = r.variableBuckets.filter((b) => !b.future && b.expenses > 0 && !(r.isCurrent && b.start.getTime() === thisMonth));
    if (months.length >= 3) {
      const hi = months.reduce((a, b) => (b.expenses > a.expenses ? b : a)), lo = months.reduce((a, b) => (b.expenses < a.expenses ? b : a));
      add('החודש היקר והזול', `${hi.long} היה היקר (${m(hi.expenses)} בהוצאות משתנות), ו${lo.long} הזול (${m(lo.expenses)}).`);
    }
  } else {
    const byDay = [...groupBy(variable, (t) => startOfDay(new Date(t.timestamp)).getTime())];
    if (byDay.length) {
      const [k, l] = byDay.reduce((a, b) => (sum(b[1]) > sum(a[1]) ? b : a)), s = sum(l), d = new Date(k);
      if (variableTotal > 0 && s / variableTotal >= 0.15 && days >= 7)
        add('היום הכבד', `יום ${WEEKDAYS[d.getDay()]}, ${d.getDate()}.${d.getMonth() + 1}: ${m(s)}, ${pct(s / variableTotal)} מההוצאות המשתנות בתקופה.`);
    }
  }

  // 10. Subscriptions per year.
  if (category == null || category === 'מנויים') {
    const base = monthStart(r.isCurrent ? now : addDays(range.fullEnd, -1));
    const [f, t] = monthRange(addMonths(base, r.isCurrent ? -1 : 0));
    const subs = sum(all.filter((x) => !x.isIncome && x.category === 'מנויים' && x.timestamp >= f && x.timestamp < t));
    if (subs > 0) add('מנויים', `${m(subs)} בחודש, כלומר ${m(subs * 12)} בשנה. שווה לעבור על הרשימה מדי פעם.`);
  }

  // 11. Fixed share of income, and where a 10% cut matters most.
  if (category == null) {
    r.insights.filter((i) => i.kind === 'repeat').forEach((i) => add('הוצאות קבועות', i.text));
    r.insights.filter((i) => i.kind === 'savings').forEach((i) => add('איפה אפשר לחסוך', i.text));
  }

  // 12. Next month.
  if (r.isCurrent && r.period === 'month' && category == null && r.forecastNextMonth > 0)
    add('החודש הבא', `לפי שלושת החודשים האחרונים: הוצאות של כ-${m(r.forecastNextMonth)}, ו` +
      (r.forecastSavings >= 0 ? `חיסכון של כ-${m(r.forecastSavings)}.` : `גירעון של כ-${m(-r.forecastSavings)}.`), r.forecastSavings >= 0 ? 'neutral' : 'bad');
  return out;
}

// ---------- savings goals ----------
/** status: 'done' | 'onTrack' | 'behind' | 'noDeadline' | 'overdue' */
export function savingsProgress(goal, deposits, now) {
  const mine = deposits.filter((d) => d.goalId === goal.id);
  const saved = Math.max(0, sum(mine));
  const remaining = Math.max(0, goal.target - saved);
  const fraction = goal.target > 0 ? Math.min(1, Math.max(0, saved / goal.target)) : 0;
  const today = startOfDay(now);
  const deadline = goal.deadline != null ? fromEpochDay(goal.deadline) : null;
  const threeMonthsAgo = addMonths(now, -3).getTime();
  const recent = sum(mine.filter((d) => d.timestamp >= threeMonthsAgo));
  const started = startOfDay(new Date(goal.createdAt));
  const monthsActive = Math.max(1, Math.min(3, daysBetween(started, today) / 30.44));
  const recentMonthly = Math.max(0, recent / monthsActive);
  const projectedDate = remaining > 0 && recentMonthly > 0 ? addDays(today, Math.ceil((remaining / recentMonthly) * 30.44)) : null;
  const base = { goal, saved, remaining, fraction, deadline, recentMonthly, projectedDate };
  if (remaining <= 0) return { ...base, remaining: 0, fraction: 1, monthsLeft: null, perMonth: null, status: 'done', behindBy: 0, projectedDate: null };
  if (!deadline) return { ...base, monthsLeft: null, perMonth: null, status: 'noDeadline', behindBy: 0 };
  if (!(deadline > today)) return { ...base, monthsLeft: 0, perMonth: remaining, status: 'overdue', behindBy: remaining };
  const monthsLeft = Math.max(1, Math.ceil(daysBetween(today, deadline) / 30.44));
  const total = Math.max(1, daysBetween(started, deadline));
  const elapsed = Math.min(total, Math.max(0, daysBetween(started, today)));
  const behind = goal.target * elapsed / total - saved;
  // A little slack: within 5% of the target still counts as on track.
  return { ...base, monthsLeft, perMonth: remaining / monthsLeft, status: behind > goal.target * 0.05 ? 'behind' : 'onTrack', behindBy: Math.max(0, behind) };
}
export const monthlyNeeded = (target, alreadySaved, months) => Math.max(0, target - alreadySaved) / Math.max(1, months);

/** One-line verdict for a goal: [text, tone] where tone is 'good' | 'warn' | 'bad' | 'neutral'. */
export function savingsStatusLine(p) {
  switch (p.status) {
    case 'done': return ['הגעתם ליעד', 'good'];
    case 'onTrack': return [`בקצב · ${money(p.perMonth)} בחודש עד ${monthLabel(p.deadline)}`, 'good'];
    case 'behind': return [`מאחור ב-${money(p.behindBy)} · ${money(p.perMonth)} בחודש כדי להספיק עד ${monthLabel(p.deadline)}`, 'warn'];
    case 'overdue': return [`המועד עבר · חסרים ${money(p.remaining)}`, 'bad'];
    default: return [p.projectedDate ? `בקצב של ${money(p.recentMonthly)} בחודש תגיעו ב${monthLabel(p.projectedDate)}` : 'בלי מועד יעד', 'neutral'];
  }
}

// ---------- demo data ----------
function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function demoData(now, seed = 2026) {
  const rnd = rng(seed); const int = (a, b) => a + Math.floor(rnd() * (b - a)); // [a, b)
  const specs = [
    ['מזון ומכולת', ['שופרסל', 'רמי לוי', 'יוחננוף', 'מגה בעיר'], 120, 520, 9, 16, 20],
    ['אוכל בחוץ', ['ארומה', 'וולט', 'פיצה', 'קפה גרג', 'שווארמה'], 22, 160, 12, 12, 22],
    ['תחבורה', ['דלק פז', 'רב קו', 'גט מונית', 'חניה'], 15, 320, 8, 7, 19],
    ['בילויים', ['קולנוע', 'בר', 'הופעה'], 60, 420, 3, 19, 23],
    ['קניות', ['זארה', 'איקאה', 'אמזון'], 90, 700, 3, 10, 21],
    ['בריאות', ['סופר פארם', 'רופא שיניים'], 40, 380, 1.5, 9, 19],
    ['חשבונות', ['חשמל', 'מים', 'סלקום'], 90, 380, 3, 9, 17],
  ];
  const fixed = [[1, 'משכורת', 0, 10, true, INCOME], [2, 'שכר דירה', 4500, 1, false, 'דיור'], [3, 'נטפליקס', 50, 5, false, 'מנויים'], [4, 'חדר כושר', 220, 5, false, 'מנויים']];
  const tx = (amount, description, category, isIncome, at, recurringId = null) => ({ amount, description, category, isIncome, timestamp: at.getTime(), recurringId, isDemo: true, note: '', tags: '' });
  const txs = []; const last = {};
  for (let b = 11; b >= 0; b--) {
    const ym = addMonths(monthStart(now), -b); const days = daysInMonth(ym);
    for (const [id, desc, amount, day, income, cat] of fixed) {
      const at = dueDate(ym, day);
      if (at <= now) { txs.push(tx(income ? 14000 + int(0, 16) * 100 : amount, desc, cat, income, at, id)); last[id] = monthIndex(ym); }
    }
    for (const [cat, merchants, min, max, per, from, to] of specs) {
      const count = Math.max(per >= 1 ? 1 : 0, Math.trunc(per + (rnd() * 3 - 1.5)));
      for (let i = 0; i < count; i++) {
        const day = int(1, days + 1); const date = new Date(ym.getFullYear(), ym.getMonth(), day);
        const hour = Math.min(23, int(from, to + 1) + (cat === 'אוכל בחוץ' && weekend(date) ? 3 : 0));
        const at = new Date(ym.getFullYear(), ym.getMonth(), day, hour, int(0, 60));
        if (at > now) continue;
        txs.push(tx(int(min, max + 1), merchants[int(0, merchants.length)], cat, false, at));
      }
    }
  }
  const anomaly = (b, day, amount, desc, cat) => { const mo = addMonths(monthStart(now), -b);
    txs.push(tx(amount, desc, cat, false, new Date(mo.getFullYear(), mo.getMonth(), Math.min(day, daysInMonth(mo)), 13, 20))); };
  anomaly(3, 14, 3200, 'אייס', 'קניות'); anomaly(5, 8, 2400, 'תיקון לאוטו', 'תחבורה');

  // Tag a long weekend two months ago, so tags have something to show (no new transactions: stats stay the same).
  const trip = addMonths(monthStart(now), -2);
  const tf = new Date(trip.getFullYear(), trip.getMonth(), 10).getTime(), tt = new Date(trip.getFullYear(), trip.getMonth(), 14).getTime();
  const tripCats = ['אוכל בחוץ', 'בילויים', 'תחבורה'];
  txs.forEach((t, i) => {
    if (t.timestamp >= tf && t.timestamp < tt && tripCats.includes(t.category)) t.tags = 'חופשה_בצפון';
    if (i === 0 && !t.isIncome) t.note = 'הקנייה הראשונה בדמו';
  });

  // Two savings goals with a few months of deposits (not recorded as transactions, to keep the demo stats as they were).
  const vacationStart = new Date(addMonths(monthStart(now), -4).setDate(11)); vacationStart.setHours(9, 0, 0, 0);
  const fundStart = addMonths(monthStart(now), -3); fundStart.setHours(9, 0, 0, 0);
  const savings = [
    { id: 1, name: 'חופשה ביוון', target: 8000, deadline: toEpochDay(addMonths(monthStart(now), 7)), createdAt: vacationStart.getTime(), isDemo: true },
    { id: 2, name: 'קרן חירום', target: 20000, deadline: null, createdAt: fundStart.getTime(), isDemo: true },
  ];
  const deposits = [];
  for (let k = 0; k <= 3; k++) { const at = addMonths(vacationStart, k); if (at <= now) deposits.push({ goalId: 1, amount: 600, timestamp: at.getTime(), txId: null, isDemo: true }); }
  for (let k = 0; k <= 2; k++) { const at = addMonths(new Date(fundStart.getFullYear(), fundStart.getMonth(), 2, 10, 0), k); if (at <= now) deposits.push({ goalId: 2, amount: 1000, timestamp: at.getTime(), txId: null, isDemo: true }); }

  return {
    transactions: txs.sort((a, b) => a.timestamp - b.timestamp),
    goals: [{ category: 'אוכל בחוץ', monthlyLimit: 1800, isDemo: true }, { category: 'מזון ומכולת', monthlyLimit: 2600, isDemo: true }, { category: TOTAL, monthlyLimit: 12500, isDemo: true }],
    recurring: fixed.map(([id, desc, amount, day, income, cat]) => ({ id, description: desc, amount: income ? 14500 : amount, dayOfMonth: day, isIncome: income, category: cat, lastAppliedMonth: last[id] ?? monthIndex(now) - 1, isDemo: true })),
    savings, deposits,
  };
}

// ---------- export & backup ----------
export function toCsv(txs) {
  const q = (s) => '"' + String(s ?? '').replace(/"/g, '""') + '"';
  return '﻿תאריך,שעה,תיאור,קטגוריה,סוג,סכום,הערה,תגיות\n' + [...txs].sort((a, b) => a.timestamp - b.timestamp).map((t) => {
    const d = new Date(t.timestamp);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())},${pad2(d.getHours())}:${pad2(d.getMinutes())},${q(t.description)},${q(t.category)},${t.isIncome ? 'הכנסה' : 'הוצאה'},${t.amount.toFixed(2)},${q(t.note)},${q(tagList(t).map((x) => '#' + x).join(' '))}`;
  }).join('\n') + '\n';
}

/** The backup file. Same fields as the Android app (data/Backup.kt), so a file moves between the two in both directions. */
export function backupJson(s) {
  const b = (v) => !!v;
  return JSON.stringify({
    version: 1,
    transactions: s.transactions.map((t) => ({ id: t.id, amount: t.amount, description: t.description, category: t.category, isIncome: b(t.isIncome), timestamp: t.timestamp,
      recurringId: t.recurringId ?? null, isDemo: b(t.isDemo), note: t.note || '', tags: t.tags || '' })),
    goals: s.goals.map((g) => ({ category: g.category, monthlyLimit: g.monthlyLimit, isDemo: b(g.isDemo) })),
    recurring: s.recurring.map((r) => ({ id: r.id, description: r.description, amount: r.amount, dayOfMonth: r.dayOfMonth, isIncome: b(r.isIncome), category: r.category,
      lastAppliedMonth: r.lastAppliedMonth, isDemo: b(r.isDemo) })),
    rules: s.rules.map((r) => ({ keyword: r.keyword, category: r.category })),
    savings: s.savings.map((g) => ({ id: g.id, name: g.name, target: g.target, deadline: g.deadline ?? null, createdAt: g.createdAt, isDemo: b(g.isDemo) })),
    deposits: s.deposits.map((d) => ({ id: d.id, goalId: d.goalId, amount: d.amount, timestamp: d.timestamp, txId: d.txId ?? null, isDemo: b(d.isDemo) })),
  }, null, 1);
}

/** Reads a backup from this app, the Android app, or the old web version. Throws on anything else. */
export function parseBackup(text) {
  const o = JSON.parse(text);
  if (!o || !Array.isArray(o.transactions)) throw new Error('bad backup');
  const arr = (k) => (Array.isArray(o[k]) ? o[k] : []);
  const num = (v) => { const n = Number(v); if (!isFinite(n)) throw new Error('bad number'); return n; };
  const str = (v) => (v == null ? '' : String(v));
  const tags = (v) => (Array.isArray(v) ? joinTags(v) : str(v));
  const out = {
    transactions: o.transactions.map((t) => ({ id: num(t.id), amount: num(t.amount), description: str(t.description), category: str(t.category), isIncome: !!t.isIncome,
      timestamp: num(t.timestamp), recurringId: t.recurringId == null ? null : num(t.recurringId), isDemo: !!t.isDemo, note: str(t.note), tags: tags(t.tags) })),
    goals: arr('goals').map((g) => ({ category: str(g.category), monthlyLimit: num(g.monthlyLimit), isDemo: !!g.isDemo })),
    recurring: arr('recurring').map((r) => ({ id: num(r.id), description: str(r.description), amount: num(r.amount), dayOfMonth: num(r.dayOfMonth), isIncome: !!r.isIncome,
      category: str(r.category), lastAppliedMonth: num(r.lastAppliedMonth), isDemo: !!r.isDemo })),
    rules: arr('rules').map((r) => ({ keyword: str(r.keyword), category: str(r.category) })),
    savings: arr('savings').map((g) => ({ id: num(g.id), name: str(g.name), target: num(g.target), deadline: g.deadline == null ? null : num(g.deadline), createdAt: num(g.createdAt), isDemo: !!g.isDemo })),
    deposits: arr('deposits').map((d) => ({ id: num(d.id), goalId: num(d.goalId), amount: num(d.amount), timestamp: num(d.timestamp), txId: d.txId == null ? null : num(d.txId), isDemo: !!d.isDemo })),
  };
  return out;
}

export const backupFileName = (d) => `cashview-backup-${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}.json`;
