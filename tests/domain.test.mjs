// Run with: node --test tests/
// Ports of the Android unit tests (app/src/test), so both apps behave the same.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as D from '../js/domain.js';

const now = new Date(2026, 10, 20, 19, 30);
const cases = JSON.parse(fs.readFileSync(new URL('./classifier-cases.json', import.meta.url)));

test('parser', () => {
  let r = D.parse('קפה ומאפה 32'); assert.equal(r.amount, 32); assert.equal(r.description, 'קפה ומאפה'); assert.equal(r.isIncome, false);
  assert.equal(D.parse('32 קפה').description, 'קפה');
  r = D.parse('משכורת 12,000'); assert.equal(r.amount, 12000); assert.equal(r.isIncome, true);
  r = D.parse('₪250.5 דלק'); assert.equal(r.amount, 250.5); assert.equal(r.description, 'דלק');
  assert.equal(D.parse('פיצה 40 ש"ח').amount, 40); assert.equal(D.parse('פיצה 40 שקלים').description, 'פיצה');
  assert.equal(D.parse('קפה').ok, false); assert.equal(D.parse('0 קפה').ok, false);
  assert.equal(D.parse('שכר דירה 4500').isIncome, false);
  assert.equal(D.parse('45').description, D.NO_DESCRIPTION);
});

test('tags are parsed out of the entry', () => {
  const r = D.parse('מלון 900 #חופשה_באילת #זוגי');
  assert.equal(r.amount, 900); assert.equal(r.description, 'מלון'); assert.deepEqual(r.tags, ['חופשה_באילת', 'זוגי']);
  const r2 = D.parse('#עבודה קפה 18'); assert.equal(r2.description, 'קפה'); assert.deepEqual(r2.tags, ['עבודה']);
  assert.deepEqual(D.parse('קפה 18').tags, []);
  assert.equal(D.joinTags(['#a', ' b', 'a', '']), 'a,b');
  const t = (s) => { const r = D.parse(s); return [r.description, r.tags]; };
  assert.deepEqual(t('קפה 18 # עבודה'), ['קפה', ['עבודה']]);
  assert.deepEqual(t('קפה 18 עבודה#'), ['קפה', ['עבודה']]);
  assert.deepEqual(t('מלון 900 #חופשה-באילת'), ['מלון', ['חופשה-באילת']]);
  assert.deepEqual(t('קפה 18 ＃עבודה'), ['קפה', ['עבודה']]);
  assert.deepEqual(t('קפה 18 #עבודה#פגישה'), ['קפה', ['עבודה', 'פגישה']]);
  assert.deepEqual(t('קפה # 18'), ['קפה', []]);
  assert.equal(D.parse('קפה # 18').amount, 18);
  assert.equal(D.joinTags(['a#', '＃b']), 'a,b');
});

test('income words are whole words', () => {
  for (const s of ['משכורת', 'משכורת נובמבר', 'קיבלתי מתנה', 'החזר מס', 'בונוס', 'שכר']) assert.ok(D.isIncomeText(s), s);
  for (const s of ['שכרתי רכב', 'שכר דירה', 'שכר לימוד', 'החזר הלוואה', 'דמי כיס לילדים', 'קפה']) assert.ok(!D.isIncomeText(s), s);
});

test('classifier: the same phrases as the Android tests', () => {
  const c = new D.Classifier();
  const wrong = [...cases.realWorld, ...cases.smart].filter(([e, t]) => c.classify(t) !== e).map(([e, t]) => `${t}: ${c.classify(t)} ≠ ${e}`);
  assert.deepEqual(wrong, []);
  assert.equal(c.classify('ברבור'), 'אחר'); assert.equal(c.classify('WOLT'), 'אוכל בחוץ'); assert.equal(c.classify('משכורת', true), D.INCOME);
});

const tx = (description, category) => ({ amount: 10, description, category, isIncome: false, timestamp: 0 });
const rep = (n, f) => Array.from({ length: n }, f);

test('classifier learns from history', () => {
  assert.equal(new D.Classifier([], rep(3, () => tx('בר', 'אוכל בחוץ'))).suggest('בר').reason, 'history');
  assert.equal(new D.Classifier([], rep(2, () => tx('קסטרו', 'בילויים'))).classify('קסטרו'), 'קניות');
  assert.equal(new D.Classifier([], rep(2, () => tx('אצל מוטי', 'אוכל בחוץ'))).classify('אצל מוטי'), 'אוכל בחוץ');
  assert.equal(new D.Classifier([], [tx('אצל מוטי', 'אוכל בחוץ')]).classify('אצל מוטי'), 'אחר');
  const h = new D.Classifier([], [...rep(3, () => tx('מקס שווארמה', 'אוכל בחוץ')), ...rep(4, () => tx('אצל רוני', 'בריאות'))]);
  assert.equal(h.classify('אצל רוני עוד פעם'), 'בריאות'); assert.equal(h.classify('במקס'), 'אוכל בחוץ');
  assert.equal(new D.Classifier([], [tx('מגה', 'בילויים'), tx('מגה', 'מזון ומכולת'), tx('מגה', 'קניות')]).classify('מגה'), 'מזון ומכולת');
  const r = new D.Classifier([{ keyword: 'קפה גרג', category: 'בילויים' }], rep(5, () => tx('קפה גרג', 'אוכל בחוץ')));
  assert.equal(r.classify('קפה גרג'), 'בילויים'); assert.equal(r.suggest('קפה גרג').reason, 'rule');
  const s = new D.Classifier().suggest('קניתי חולצות'); assert.equal(s.matched, 'חולצות'); assert.equal(s.reason, 'word');
  assert.ok(new D.Classifier().suggest('סרט ואוכל').alternatives.includes('אוכל בחוץ'));
  assert.deepEqual(new D.Classifier([], [...rep(4, () => tx('א', 'מזון ומכולת')), ...rep(2, () => tx('ב', 'תחבורה'))]).suggest('משהו מוזר').alternatives, ['מזון ומכולת', 'תחבורה']);
});

test('recurring', () => {
  const r = { id: 1, description: 'x', amount: 10, dayOfMonth: 31, isIncome: false, category: 'דיור', lastAppliedMonth: D.monthIndex(new Date(2026, 0, 1)) };
  const res = D.applyRecurring(r, new Date(2026, 1, 28, 10));
  assert.equal(new Date(res.transactions[0].timestamp).getDate(), 28);
  const r2 = { ...r, dayOfMonth: 10, lastAppliedMonth: D.monthIndex(new Date(2026, 7, 1)) };
  assert.equal(D.applyRecurring(r2, now).transactions.length, 3);
  assert.equal(D.applyRecurring({ ...r, dayOfMonth: 20, lastAppliedMonth: D.initialLastApplied(new Date(2026, 10, 20, 8)) }, new Date(2026, 10, 20, 8)).transactions.length, 0);
});

test('budget alerts', () => {
  const goals = [{ category: 'אוכל בחוץ', monthlyLimit: 1000 }];
  const t = (a) => ({ amount: a, description: 'x', category: 'אוכל בחוץ', isIncome: false, timestamp: now.getTime() });
  const [s] = D.budgetStatuses(goals, [t(850)], now);
  const a = D.pendingAlerts(s, now, new Set()); assert.equal(a[0].title, 'מתקרב לגבול');
  assert.equal(D.pendingAlerts(s, now, new Set(a[0].keys)).length, 0);
  const [s2] = D.budgetStatuses(goals, [t(1200)], now);
  assert.deepEqual(D.pendingAlerts(s2, now, new Set())[0].keys.length, 2);
});

test('savings goals', () => {
  const N = new Date(2026, 10, 20, 12);
  const goal = (target, startMonthsAgo, deadline) => ({ id: 1, name: 'x', target, deadline: deadline ? D.toEpochDay(deadline) : null, createdAt: D.addMonths(N, -startMonthsAgo).getTime() });
  const dep = (amount, monthsAgo) => ({ goalId: 1, amount, timestamp: D.addMonths(N, -monthsAgo).getTime() });
  let p = D.savingsProgress(goal(12000, 6, D.addMonths(D.startOfDay(N), 6)), [0, 1, 2, 3, 4, 5].map((k) => dep(1000, k)), N);
  assert.equal(p.status, 'onTrack'); assert.equal(p.saved, 6000); assert.equal(p.monthsLeft, 6); assert.ok(Math.abs(p.perMonth - 1000) <= 1);
  p = D.savingsProgress(goal(12000, 6, D.addMonths(D.startOfDay(N), 6)), [dep(2000, 3)], N);
  assert.equal(p.status, 'behind'); assert.ok(Math.abs(p.behindBy - 4000) <= 150);
  assert.equal(D.savingsProgress(goal(1000, 2, null), [dep(1200, 1)], N).status, 'done');
  const overdue = D.savingsProgress(goal(5000, 6, D.addDays(D.startOfDay(N), -3)), [dep(1000, 1)], N);
  assert.equal(overdue.status, 'overdue'); assert.equal(overdue.remaining, 4000);
  const open = D.savingsProgress(goal(9000, 3, null), [dep(1000, 2), dep(1000, 1), dep(1000, 0)], N);
  assert.equal(open.status, 'noDeadline'); assert.ok(Math.abs(open.recentMonthly - 1000) <= 40); assert.equal(open.projectedDate.getFullYear(), 2027);
  assert.equal(D.savingsProgress(goal(9000, 3, null), [], N).projectedDate, null);
  assert.equal(D.savingsProgress(goal(5000, 2, null), [dep(3000, 1), dep(-500, 0)], N).saved, 2500);
  assert.equal(D.monthlyNeeded(6000, 0, 12), 500); assert.equal(D.monthlyNeeded(6000, 7000, 12), 0);
});

test('tag summary adds up', () => {
  const t = (a, cat, tags, day) => ({ amount: a, description: 'x', category: cat, isIncome: false, timestamp: new Date(2026, 8, day, 12).getTime(), tags });
  const txs = [t(900, 'בילויים', 'חופשה_באילת', 10), t(300, 'אוכל בחוץ', 'חופשה_באילת,זוגי', 11), t(250, 'תחבורה', 'חופשה_באילת', 12), t(99, 'קניות', '', 12)];
  const s = D.tagSummary('חופשה_באילת', txs);
  assert.equal(s.count, 3); assert.equal(s.expenses, 1450); assert.equal(s.first.getDate(), 10); assert.equal(s.last.getDate(), 12);
  assert.equal(s.byCategory[0][0], 'בילויים');
  assert.deepEqual(new Set(D.allTags(txs)), new Set(['חופשה_באילת', 'זוגי']));
});

test('stats: periods, fair comparison and notes', () => {
  const d = D.demoData(now);
  for (const p of ['week', 'month', 'year']) for (const inc of [false, true]) for (const off of [0, -1, -3]) {
    const r = D.computeStats(d.transactions, d.goals, p, inc, null, now, off);
    assert.ok(r.label); assert.ok(r.buckets.length > 0); assert.equal(r.cashFlow.length, 6);
  }
  const m = D.computeStats(d.transactions, d.goals, 'month', false, null, now);
  assert.ok(m.notes.length >= 5, m.notes.map((n) => n.title).join(', '));
  assert.ok(m.notes.some((n) => n.title === 'מנויים'));
  assert.equal(m.ranges.previous.end.getDate(), 20); assert.equal(m.ranges.previous.end.getMonth(), 9);
  const y = D.computeStats(d.transactions, d.goals, 'year', false, null, now);
  assert.ok(y.notes.some((n) => n.title === 'החודש היקר והזול'));
  assert.ok(y.notes.some((n) => n.title.startsWith('אייס')));
  assert.ok(D.computeStats(d.transactions, d.goals, 'month', true, null, now).notes.every((n) => n.title !== 'מנויים'));
  const h = D.computeStats(d.transactions, d.goals, 'month', false, null, now).health;
  assert.ok(h.score >= 0 && h.score <= 100);
  assert.equal(m.canGoBack, true);
  const prev = D.computeStats(d.transactions, d.goals, 'month', false, null, now, -1);
  assert.equal(prev.label, 'אוקטובר 2026'); assert.equal(prev.isCurrent, false);
});

test('backup round-trip and Android compatibility', () => {
  const d = D.demoData(now);
  let id = 1;
  const s = { transactions: d.transactions.map((t) => ({ ...t, id: id++ })), goals: d.goals, recurring: d.recurring, rules: [{ keyword: 'קפה', category: 'בילויים' }],
    savings: d.savings, deposits: d.deposits.map((x) => ({ ...x, id: id++ })) };
  const back = D.parseBackup(D.backupJson(s));
  assert.equal(back.transactions.length, s.transactions.length); assert.equal(back.savings[0].deadline, s.savings[0].deadline);
  assert.ok(back.transactions.some((t) => t.tags === 'חופשה_בצפון'));
  // An Android file (data/Backup.kt): same field names, nullable fields as null.
  const android = { version: 1, transactions: [{ id: 7, amount: 32.5, description: 'קפה', category: 'אוכל בחוץ', isIncome: false, timestamp: 1, recurringId: null, isDemo: false, note: 'הערה', tags: 'a,b' }],
    goals: [], recurring: [], rules: [], savings: [{ id: 1, name: 'x', target: 100, deadline: 20800, createdAt: 1, isDemo: false }], deposits: [{ id: 1, goalId: 1, amount: 50, timestamp: 1, txId: 7, isDemo: false }] };
  const a = D.parseBackup(JSON.stringify(android));
  assert.equal(a.transactions[0].tags, 'a,b'); assert.equal(a.deposits[0].txId, 7);
  // The old web version (no note/tags/savings).
  const old = D.parseBackup(JSON.stringify({ app: 'CashView', version: 1, transactions: [{ id: 1, amount: 5, description: 'x', category: 'אחר', isIncome: false, timestamp: 1, recurringId: null }], nextId: 2 }));
  assert.equal(old.transactions[0].note, ''); assert.deepEqual(old.savings, []);
  assert.throws(() => D.parseBackup('{"x":1}'));
  assert.ok(D.toCsv(s.transactions).split('\n')[0].endsWith('הערה,תגיות'));
});
