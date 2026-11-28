// Local-only persistence (localStorage). Nothing ever leaves the device.
import * as D from './domain.js';

const KEY = 'cashview.v2';
const OLD_KEY = 'cashview.v1'; // the web version that matched Android 1.0

const defaultSettings = () => ({
  notifications: true, quietStart: 22, quietEnd: 8, seeded: false, installHintDismissed: false,
  theme: 0,              // 0 follow the device, 1 light, 2 dark (same values as the Android app)
  backupReminder: true,  // a banner on the first open of a new month
  lastBackupAt: 0,       // when a backup was last saved or shared
  reminderMonth: -1,     // the month the reminder was last shown or dismissed
  tourDone: false,       // the first-run tour was finished or skipped (existing users see it once too)
});
const empty = () => ({ transactions: [], goals: [], recurring: [], rules: [], savings: [], deposits: [], alerts: [], nextId: 1, settings: defaultSettings() });

/** Brings stored data of any earlier version up to the current shape. */
export function migrate(o) {
  const s = { ...empty(), ...o, settings: { ...defaultSettings(), ...(o.settings || {}) } };
  s.transactions = (s.transactions || []).map((t) => ({ note: '', tags: '', recurringId: null, ...t, tags: Array.isArray(t.tags) ? D.joinTags(t.tags) : t.tags ?? '' }));
  s.savings = s.savings || []; s.deposits = s.deposits || [];
  const ids = [...s.transactions, ...s.recurring, ...s.savings, ...s.deposits].map((x) => x.id || 0);
  s.nextId = Math.max(s.nextId || 1, Math.max(0, ...ids) + 1);
  return s;
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return migrate(JSON.parse(raw));
    const old = localStorage.getItem(OLD_KEY); // users of the earlier web version keep everything
    if (old) return migrate(JSON.parse(old));
  } catch (e) { /* fall through */ }
  return empty();
}

export class Store {
  constructor(now = () => new Date()) {
    this.now = now; this.state = load(); this.listeners = new Set(); this.saveFailed = false;
  }
  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.state)); this.saveFailed = false; } catch (e) { this.saveFailed = true; console.error('save failed', e); }
    this.state = { ...this.state }; this.listeners.forEach((f) => f(this.state));
  }
  id() { return this.state.nextId++; }

  /** First run: load demo data. Then apply due recurring items (catching up missed months). Returns budget alerts due now. */
  start() {
    if (!this.state.settings.seeded) {
      if (!this.state.transactions.length) this.loadDemo(false);
      this.state.settings.seeded = true;
    }
    this.applyRecurring(false);
    this.save();
    return this.dueAlerts();
  }

  addTx(tx) { this.state.transactions = [...this.state.transactions, { note: '', tags: '', ...tx, id: this.id(), recurringId: tx.recurringId ?? null }]; this.save(); return this.dueAlerts(); }
  updateTx(tx) { this.state.transactions = this.state.transactions.map((t) => (t.id === tx.id ? tx : t)); this.save(); return this.dueAlerts(); }
  deleteTx(tx) { this.state.transactions = this.state.transactions.filter((t) => t.id !== tx.id); this.save(); }
  restoreTx(tx) { this.state.transactions = [...this.state.transactions, tx]; this.save(); }

  learnRule(description, category) {
    const keyword = D.normalize(description);
    if (!keyword || description === D.NO_DESCRIPTION) return;
    this.state.rules = [...this.state.rules.filter((r) => r.keyword !== keyword), { keyword, category }]; this.save();
  }
  recategorizeSimilar(description, category) {
    const n = D.normalize(description); let count = 0;
    this.state.transactions = this.state.transactions.map((t) => (!t.isIncome && D.normalize(t.description) === n && t.category !== category ? (count++, { ...t, category }) : t));
    this.save(); return count;
  }

  saveGoal(goal) { this.state.goals = [...this.state.goals.filter((g) => g.category !== goal.category), goal]; this.save(); return this.dueAlerts(); }
  deleteGoal(goal) { this.state.goals = this.state.goals.filter((g) => g.category !== goal.category); this.save(); }

  addRecurring(r) { const id = this.id(); this.state.recurring = [...this.state.recurring, { ...r, id }]; this.applyRecurring(false); this.save(); return this.dueAlerts(); }
  deleteRecurring(r) { this.state.recurring = this.state.recurring.filter((x) => x.id !== r.id); this.save(); }

  applyRecurring(save = true) {
    const now = this.now(); let n = 0;
    this.state.recurring = this.state.recurring.map((r) => {
      const res = D.applyRecurring(r, now);
      if (!res.transactions.length) return r;
      this.state.transactions = [...this.state.transactions, ...res.transactions.map((t) => ({ ...t, id: this.id() }))];
      n += res.transactions.length;
      return { ...r, lastAppliedMonth: res.lastAppliedMonth };
    });
    if (save && n) this.save();
    return n;
  }

  dueAlerts() {
    const now = this.now(); const sent = new Set(this.state.alerts);
    const alerts = D.budgetStatuses(this.state.goals, this.state.transactions, now).flatMap((s) => D.pendingAlerts(s, now, sent));
    if (alerts.length) { this.state.alerts = [...sent, ...alerts.flatMap((a) => a.keys)]; this.save(); }
    return alerts;
  }

  // ---- savings goals ----
  addSavingGoal(goal, alreadySaved) {
    const id = this.id();
    this.state.savings = [...this.state.savings, { ...goal, id }];
    if (alreadySaved > 0) this.state.deposits = [...this.state.deposits, { id: this.id(), goalId: id, amount: alreadySaved, timestamp: goal.createdAt, txId: null, isDemo: false }];
    this.save();
  }
  updateSavingGoal(goal) { this.state.savings = this.state.savings.map((g) => (g.id === goal.id ? goal : g)); this.save(); }
  /** Deleting a goal keeps the transactions already recorded: that money really moved. */
  deleteSavingGoal(goal) {
    this.state.savings = this.state.savings.filter((g) => g.id !== goal.id);
    this.state.deposits = this.state.deposits.filter((d) => d.goalId !== goal.id); this.save();
  }
  /** Money into (amount > 0) or out of (amount < 0) a goal. With record, a matching transaction is added:
   *  a deposit is an expense in "חיסכון והשקעות", a withdrawal is income, so cash flow stays true. */
  deposit(goal, amount, record) {
    const timestamp = this.now().getTime(); let txId = null;
    if (record) {
      txId = this.id();
      const tx = amount > 0 ? { amount, description: `חיסכון: ${goal.name}`, category: 'חיסכון והשקעות', isIncome: false }
        : { amount: -amount, description: `משיכה מחיסכון: ${goal.name}`, category: D.INCOME, isIncome: true };
      this.state.transactions = [...this.state.transactions, { ...tx, id: txId, timestamp, recurringId: null, isDemo: false, note: '', tags: '' }];
    }
    this.state.deposits = [...this.state.deposits, { id: this.id(), goalId: goal.id, amount, timestamp, txId, isDemo: false }];
    this.save(); return record ? this.dueAlerts() : [];
  }
  /** Removing a deposit also removes the transaction it created. Returns what's needed to undo. */
  deleteDeposit(d) {
    const tx = d.txId != null ? this.state.transactions.find((t) => t.id === d.txId) : null;
    if (tx) this.state.transactions = this.state.transactions.filter((t) => t.id !== tx.id);
    this.state.deposits = this.state.deposits.filter((x) => x.id !== d.id); this.save();
    return tx;
  }
  restoreDeposit(d, tx) {
    if (tx) this.state.transactions = [...this.state.transactions, tx];
    this.state.deposits = [...this.state.deposits, d]; this.save();
  }

  // ---- demo ----
  loadDemo(save = true) {
    this.clearDemo(false);
    const demo = D.demoData(this.now());
    const rec = {}, sav = {};
    const recurring = demo.recurring.map((r) => { const id = this.id(); rec[r.id] = id; return { ...r, id }; });
    const savings = demo.savings.map((g) => { const id = this.id(); sav[g.id] = id; return { ...g, id }; });
    this.state.transactions = [...this.state.transactions, ...demo.transactions.map((t) => ({ ...t, id: this.id(), recurringId: t.recurringId != null ? rec[t.recurringId] : null }))];
    this.state.goals = [...this.state.goals.filter((g) => !demo.goals.some((d) => d.category === g.category)), ...demo.goals];
    this.state.recurring = [...this.state.recurring, ...recurring];
    this.state.savings = [...this.state.savings, ...savings];
    this.state.deposits = [...this.state.deposits, ...demo.deposits.map((d) => ({ ...d, id: this.id(), goalId: sav[d.goalId] }))];
    if (save) this.save();
  }
  clearDemo(save = true) {
    const s = this.state;
    s.transactions = s.transactions.filter((t) => !t.isDemo); s.goals = s.goals.filter((g) => !g.isDemo); s.recurring = s.recurring.filter((r) => !r.isDemo);
    s.deposits = s.deposits.filter((d) => !d.isDemo); s.savings = s.savings.filter((g) => !g.isDemo);
    if (save) this.save();
  }
  deleteAll() { const settings = this.state.settings; this.state = { ...empty(), settings }; this.save(); }
  hasOwnData() { return this.state.transactions.some((t) => !t.isDemo); }

  setSettings(patch) { this.state.settings = { ...this.state.settings, ...patch }; this.save(); }

  // ---- backup ----
  backupJson() { return D.backupJson(this.state); }
  markBackedUp() { this.setSettings({ lastBackupAt: this.now().getTime(), reminderMonth: D.monthIndex(this.now()) }); }
  /** Replaces all data with the backup's (settings stay). */
  restoreJson(text) {
    const b = D.parseBackup(text);
    this.state = migrate({ ...this.state, ...b, alerts: [], nextId: 1 });
    this.save();
  }
  /** True on the first open of a new month, when there is something of the user's own to back up. */
  backupDue() {
    const s = this.state.settings, now = this.now(), mi = D.monthIndex(now);
    if (!s.backupReminder || !this.hasOwnData() || s.reminderMonth === mi) return false;
    return !s.lastBackupAt || D.monthIndex(new Date(s.lastBackupAt)) < mi;
  }
}
