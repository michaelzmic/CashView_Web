// Offline Hebrew text handling and category classifier. A line-by-line port of the Android app
// (il.cashview.domain.Hebrew, Classifier, LexiconMatcher, HistoryModel). Nothing here touches the network.
import { WEAK, OCCASION, WORDS } from './lexicon.js';

export const INCOME = 'הכנסה';
export const OTHER = 'אחר';

/** Kept as-is for learned-rule keywords and merchant grouping (stored data depends on it). */
export const normalize = (s) => s.toLowerCase().trim().replace(/\s+/g, ' ');

// ---------- Hebrew ----------
const MARKS = /[֑-ׇ]/g;
const QUOTES = /["'`´’‘״׳]/g;
const NON_WORD = /[^\p{L}\p{N}]+/gu;
const PREFIX_LETTERS = 'והבלמכש';
const FINAL = { 'נ': 'ן', 'מ': 'ם', 'כ': 'ך', 'פ': 'ף', 'צ': 'ץ' };
const REGULAR = { 'ן': 'נ', 'ם': 'מ', 'ך': 'כ', 'ף': 'פ', 'ץ': 'צ' };

export const Hebrew = {
  clean: (s) => s.toLowerCase().replace(MARKS, '').replace(QUOTES, '').replace(NON_WORD, ' ').trim(),
  tokens(s) { const c = Hebrew.clean(s); return c ? c.split(' ') : []; },
  isHebrew: (s) => s.length > 0 && s[0] >= 'א' && s[0] <= 'ת',
  isNumber: (s) => /^\d*$/.test(s),
  unfinal: (s) => [...s].map((c) => REGULAR[c] || c).join(''),
  withFinal: (stem) => (stem ? stem.slice(0, -1) + (FINAL[stem.at(-1)] || stem.at(-1)) : stem),

  /** Singular / base forms of a plural or construct noun: חולצות, חולצת → חולצה; מכנסיים → מכנס. */
  suffixForms(w) {
    const out = [], n = w.length;
    if (n >= 6 && w.endsWith('יים')) out.push(Hebrew.withFinal(w.slice(0, -3)));
    if (n >= 5 && w.endsWith('ים')) out.push(Hebrew.withFinal(w.slice(0, -2)));
    if (n >= 5 && w.endsWith('ות')) { const s = w.slice(0, -2); out.push(Hebrew.withFinal(s), s + 'ה', s + 'ת'); }
    if (n >= 4 && w.endsWith('ת')) out.push(w.slice(0, -1) + 'ה');
    return out;
  },

  /** Attached prefixes: ב, ל, מ, ה, ו, כ, ש and pairs of them (והמסעדה → מסעדה). Never strips below 3 letters. */
  prefixForms(t) {
    const out = [];
    if (t.length >= 4 && PREFIX_LETTERS.includes(t[0])) {
      out.push(t.slice(1));
      if (t.length >= 5 && PREFIX_LETTERS.includes(t[1])) out.push(t.slice(2));
    }
    return out;
  },

  /** All readings of a token with how much we trust each (exact 1.0, prefix 0.95, plural 0.92, both 0.9). */
  forms(token) {
    const out = new Map();
    const put = (s, q) => { if (s.length >= 2 && (out.get(s) ?? 0) < q) out.set(s, q); };
    put(token, 1.0);
    if (Hebrew.isHebrew(token)) {
      Hebrew.suffixForms(token).forEach((f) => put(f, 0.92));
      for (const p of Hebrew.prefixForms(token)) { put(p, 0.95); Hebrew.suffixForms(p).forEach((f) => put(f, 0.9)); }
    }
    return [...out].map(([text, quality]) => ({ text, quality }));
  },

  /** Spelling-insensitive skeleton: full vs. defective spelling (מכנסיים/מכנסים, חולצה/חלצה). */
  skeleton: (w) => Hebrew.unfinal(w.slice(0, 1) + [...w.slice(1)].filter((c) => c !== 'ו' && c !== 'י').join('')),

  /** True when a and b differ by at most one edit: substitution, insertion, deletion or a swap of neighbours. */
  withinOneEdit(a, b) {
    if (a === b) return true;
    const la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    if (la === lb) {
      let i = 0; while (i < la && a[i] === b[i]) i++;
      if (a.slice(i + 1) === b.slice(i + 1)) return true;
      return i + 1 < la && a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
    }
    const [s, l] = la < lb ? [a, b] : [b, a];
    let i = 0; while (i < s.length && s[i] === l[i]) i++;
    return s.slice(i) === l.slice(i + 1);
  },
};

// ---------- lexicon matcher ----------
const weak = new Set(WEAK.map(Hebrew.clean));
const occasion = new Set(OCCASION.map(Hebrew.clean));
const unigrams = new Map(), phrases = new Map(), skeletons = new Map(), fuzzy = [];
const push = (m, k, v) => { let l = m.get(k); if (!l) m.set(k, (l = [])); l.push(v); };

Object.entries(WORDS).forEach(([category, entries], order) => {
  for (const raw of entries) {
    const e = Hebrew.clean(raw);
    if (!e) continue;
    const weight = occasion.has(e) ? 0.35 : weak.has(e) ? 0.6 : 1.0;
    const hit = { category, entry: e, order, points: e.replace(/ /g, '').length * weight };
    if (e.includes(' ')) push(phrases, e, hit);
    else {
      push(unigrams, e, hit);
      if (e.length >= 4) push(skeletons, Hebrew.skeleton(e), hit);
      if (e.length >= 5) fuzzy.push(hit);
    }
  }
});

/** Every multi-word expression in the lexicon (cleaned). Keeps "שכר דירה" from reading as income. */
export const phraseKeys = [...phrases.keys()];

/** Scores the built-in lexicon against a description: [{category, score, matched}], best first. */
export function lexiconMatch(text) {
  const tokens = Hebrew.tokens(text);
  if (!tokens.length) return [];
  const consumed = new Array(tokens.length).fill(false);
  const totals = new Map(), bestWord = new Map(), orderOf = new Map();
  const credit = (perCategory, word) => {
    for (const [cat, [score, hit]] of perCategory) {
      totals.set(cat, (totals.get(cat) ?? 0) + score);
      orderOf.set(cat, hit.order);
      if ((bestWord.get(cat)?.[0] ?? 0) < score) bestWord.set(cat, [score, word]);
    }
  };
  const best = (hits) => {
    const m = new Map();
    for (const [h, q] of hits) { const s = h.points * q; if ((m.get(h.category)?.[0] ?? 0) < s) m.set(h.category, [s, h]); }
    return m;
  };

  // 1. Multi-word expressions (longest first); the words they cover are not scored again.
  for (let n = Math.min(4, tokens.length); n >= 2; n--) {
    let i = 0;
    while (i + n <= tokens.length) {
      let taken = false; for (let k = i; k < i + n; k++) if (consumed[k]) taken = true;
      if (taken) { i++; continue; }
      let firsts = Hebrew.forms(tokens[i]).filter((f) => f.quality >= 0.9 && f.text.length >= 2);
      if (!firsts.length) firsts = [{ text: tokens[i], quality: 1 }];
      let lasts = Hebrew.forms(tokens[i + n - 1]).filter((f) => f.quality >= 0.9);
      if (!lasts.length) lasts = [{ text: tokens[i + n - 1], quality: 1 }];
      const middle = tokens.slice(i + 1, i + n - 1);
      const hits = [];
      for (const f of firsts) for (const l of lasts) {
        const key = [f.text, ...middle, l.text].join(' ');
        phrases.get(key)?.forEach((h) => hits.push([h, f.quality === 1 && l.quality === 1 ? 1.0 : 0.93]));
      }
      if (hits.length) {
        credit(best(hits), tokens.slice(i, i + n).join(' '));
        for (let k = i; k < i + n; k++) consumed[k] = true;
        i += n;
      } else i++;
    }
  }

  // 2. Single words: exact / prefix / plural, then spelling-insensitive, then one-letter typos.
  tokens.forEach((token, i) => {
    if (consumed[i] || Hebrew.isNumber(token)) return;
    const forms = Hebrew.forms(token);
    const hits = [];
    for (const f of forms) unigrams.get(f.text)?.forEach((h) => hits.push([h, f.quality]));
    if (!hits.length && Hebrew.isHebrew(token)) {
      for (const f of forms) if (f.text.length >= 4) skeletons.get(Hebrew.skeleton(f.text))?.forEach((h) => hits.push([h, f.quality * 0.85]));
    }
    if (!hits.length) {
      for (const f of forms.filter((x) => x.quality >= 0.95 && x.text.length >= 5)) {
        const a = Hebrew.unfinal(f.text);
        for (const h of fuzzy) if (Math.abs(h.entry.length - f.text.length) <= 1 && Hebrew.withinOneEdit(a, Hebrew.unfinal(h.entry))) hits.push([h, 0.7]);
      }
    }
    if (hits.length) credit(best(hits), token);
  });

  return [...totals].map(([category, score]) => ({ category, score, matched: bestWord.get(category)?.[1] ?? '' }))
    .sort((a, b) => b.score - a.score || (orderOf.get(a.category) ?? 99) - (orderOf.get(b.category) ?? 99));
}

// ---------- history ----------
const STOP = new Set(['של', 'עם', 'את', 'על', 'אל', 'מן', 'בשביל', 'ללא', 'לי', 'לנו', 'תיאור', 'עוד', 'גם', 'אצל']);
const usable = (t) => t.length >= 2 && !STOP.has(t) && !Hebrew.isNumber(t);
const readings = (t) => (Hebrew.isHebrew(t) ? [t, ...Hebrew.prefixForms(t)] : [t]);

/** What the user's own transactions say. The same word filed under the same category again and again is a habit. */
export class HistoryModel {
  constructor(transactions = []) {
    this.counts = new Map(); this.overall = new Map();
    for (const t of transactions) {
      if (t.isIncome || t.category === OTHER || t.category === INCOME) continue;
      this.overall.set(t.category, (this.overall.get(t.category) ?? 0) + 1);
      const keys = new Set(Hebrew.tokens(t.description).filter(usable).flatMap(readings));
      for (const k of keys) {
        let c = this.counts.get(k); if (!c) this.counts.set(k, (c = new Map()));
        c.set(t.category, (c.get(t.category) ?? 0) + 1);
      }
    }
  }
  lookup(token) { for (const c of readings(token)) { const m = this.counts.get(c); if (m) return m; } return null; }

  evidence(text) {
    let best = null, bestScore = 0;
    for (const token of Hebrew.tokens(text).filter(usable)) {
      const c = this.lookup(token); if (!c) continue;
      let total = 0, cat = null, n = 0;
      for (const [k, v] of c) { total += v; if (v > n) { n = v; cat = k; } }
      const share = n / total, strong = total >= 3 && share >= 0.8, weakHabit = total >= 2 && share >= 0.7;
      if (!strong && !weakHabit) continue;
      const score = n * share + (strong ? 100 : 0);
      if (score > bestScore) { bestScore = score; best = { category: cat, strong, word: token }; }
    }
    return best;
  }

  categoriesFor(text) {
    const sum = new Map();
    for (const token of Hebrew.tokens(text).filter(usable)) this.lookup(token)?.forEach((n, c) => sum.set(c, (sum.get(c) ?? 0) + n));
    return [...sum].sort((a, b) => b[1] - a[1]).map((e) => e[0]);
  }

  popular(n) { return [...this.overall].sort((a, b) => b[1] - a[1]).slice(0, n).map((e) => e[0]); }
}

const distinct = (l) => [...new Set(l)];

/**
 * Offline category classifier. In order: rules learned from corrections; strong habits in the history;
 * the built-in lexicon; weak habits; "אחר" offering the most used categories.
 * Returns {category, reason: 'income'|'rule'|'history'|'word'|'none', matched, confident, alternatives}.
 */
export class Classifier {
  constructor(rules = [], history = []) {
    this.learned = [...rules].sort((a, b) => b.keyword.length - a.keyword.length);
    this.habits = new HistoryModel(history);
  }
  classify(description, isIncome = false) { return this.suggest(description, isIncome).category; }

  suggest(description, isIncome = false) {
    if (isIncome) return { category: INCOME, reason: 'income', matched: null, confident: true, alternatives: [] };
    const d = normalize(description);
    const rule = this.learned.find((r) => r.keyword && d.includes(r.keyword));
    if (rule) return { category: rule.category, reason: 'rule', matched: rule.keyword, confident: true, alternatives: [] };

    const lex = lexiconMatch(description);
    const habit = this.habits.evidence(description);
    const top = lex[0];
    if (habit?.strong) {
      const alts = distinct([...lex.map((x) => x.category), ...this.habits.categoriesFor(description)]).filter((c) => c !== habit.category).slice(0, 3);
      return { category: habit.category, reason: 'history', matched: habit.word, confident: true, alternatives: alts };
    }
    if (top) {
      const second = lex[1];
      const close = lex.slice(1).filter((x) => x.score >= top.score * 0.5).map((x) => x.category);
      const alts = distinct([...close, ...this.habits.categoriesFor(description)]).filter((c) => c !== top.category).slice(0, 3);
      return { category: top.category, reason: 'word', matched: top.matched, confident: top.score >= 5 && (!second || second.score < top.score * 0.6), alternatives: alts };
    }
    if (habit) return { category: habit.category, reason: 'history', matched: habit.word, confident: false,
      alternatives: this.habits.categoriesFor(description).filter((c) => c !== habit.category).slice(0, 3) };
    return { category: OTHER, reason: 'none', matched: null, confident: false, alternatives: this.habits.popular(3) };
  }
}
