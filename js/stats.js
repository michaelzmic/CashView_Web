// Statistics: one period at a time with back/forward, a single hero number with a fair comparison,
// and charts you can drag across to read exact amounts. Mirrors the Android StatsScreen (1.1+).
import * as D from './domain.js';
import { html, useState, useEffect, useMemo, Icon, Tile, Progress, Empty, NO_DATA, ScrubBars, ScrubPace, CashFlowChart, ShareStrip, Heatmap, HeatLegend,
  Readout, Hint, Legend, TxRow, shekel, signed, short, pct, fill, ink, look, TONE, Flat } from './ui.js';

const cache = new Map(); let cacheSrc = null;
function cached(data, period, incomeMode, category, now, offset) {
  if (cacheSrc !== data.transactions || cache.goals !== data.goals) { cache.clear(); cacheSrc = data.transactions; cache.goals = data.goals; }
  const k = `${period}|${incomeMode}|${category || ''}|${offset}|${D.startOfDay(now).getTime()}`;
  if (!cache.has(k)) cache.set(k, D.computeStats(data.transactions, data.goals, period, incomeMode, category, now, offset));
  return cache.get(k);
}

const Section = ({ title, sub, children }) => html`<${Flat}><h2>${title}</h2>${sub && html`<div class="small">${sub}</div>`}<div class="section-body">${children}</div></${Flat}>`;

export function Stats({ data, now, initialCategory, openEdit }) {
  const [period, setPeriod] = useState('month'); const [offset, setOffset] = useState(0);
  const [incomeMode, setIncome] = useState(false); const [category, setCategory] = useState(initialCategory || null);
  useEffect(() => setCategory(initialCategory || null), [initialCategory]);
  const r = cached(data, period, incomeMode, category, now, offset);
  const empty = r.count === 0 && r.cumPrevious.every((v) => !v);

  return html`<main class="screen stats" tabindex="-1">
    <div class="row"><h1 class="grow1">סטטיסטיקה</h1>
      <div class="pill-toggle" role="group" aria-label="סוג">${[[false, 'הוצאות'], [true, 'הכנסות']].map(([v, l]) => html`
        <button aria-pressed=${incomeMode === v} class=${incomeMode === v ? 'on' : ''} onClick=${() => setIncome(v)}>${l}</button>`)}</div></div>
    <div class="row controls">
      <div class="text-tabs" role="group" aria-label="תקופה">${D.PERIODS.map(([p, l]) => html`
        <button aria-pressed=${p === period} class=${p === period ? 'on' : ''} onClick=${() => { setPeriod(p); setOffset(0); }}>${l}</button>`)}</div>
      <span class="grow1" />
      ${category ? html`<span class="cat-chip" style=${`background:${fill(category)};color:${ink(category)}`}>${category}
          <button aria-label="הסרת סינון הקטגוריה" onClick=${() => setCategory(null)}><${Icon} name="x" size=${16} color=${ink(category)} /></button></span>`
        : html`<label class="select small-select"><select value="" onChange=${(e) => setCategory(e.target.value || null)} aria-label="קטגוריה">
          <option value="">כל הקטגוריות</option>${D.ALL_CATEGORIES.map((c) => html`<option value=${c}>${c}</option>`)}</select><${Icon} name="down" size=${18} color="var(--text2)" /></label>`}
    </div>

    <div class="period-nav">
      <button class="icon-btn" aria-label="התקופה הקודמת" disabled=${!r.canGoBack} onClick=${() => setOffset(offset - 1)}><${Icon} name="chev-right" /></button>
      <b class="grow1" aria-live="polite">${r.label}</b>
      <button class="icon-btn" aria-label="התקופה הבאה" disabled=${r.isCurrent} onClick=${() => setOffset(offset + 1)}><${Icon} name="chev-left" /></button>
    </div>

    <${Hero} r=${r} incomeMode=${incomeMode} category=${category} />

    ${empty ? html`<${Empty}>אין נתונים בתקופה הזו. נסו תקופה אחרת או הוסיפו תנועה.</${Empty}>` : html`
      <${Section} title="קצב" sub=${`מצטבר מתחילת התקופה, מול ${D.previousLabel(period)}`}><${PaceSection} key=${period + offset + incomeMode + category} r=${r} incomeMode=${incomeMode} /></${Section}>
      <${Section} title=${period === 'year' ? 'לפי חודש' : 'לפי יום'} sub=${incomeMode ? null : 'בלי הוצאות קבועות כמו שכר דירה ומנויים'}><${BarsSection} key=${period + offset + incomeMode + category} r=${r} incomeMode=${incomeMode} /></${Section}>
      ${category == null ? html`<${Section} title=${incomeMode ? 'מקורות' : 'קטגוריות'} sub="לחיצה על קטגוריה מסננת את כל העמוד"><${CategoriesSection} key=${period + offset + incomeMode} r=${r} incomeMode=${incomeMode} onPick=${setCategory} /></${Section}>`
        : html`<${Section} title="התנועות"><${CategoryTransactions} data=${data} r=${r} category=${category} incomeMode=${incomeMode} openEdit=${openEdit} /></${Section}>`}
      <${Section} title="תזרים" sub="הכנסות מול הוצאות בחצי השנה האחרונה"><${CashFlowSection} key=${period + offset + category} r=${r} /></${Section}>
      <${Section} title="מתי" sub=${incomeMode ? 'ממוצע הכנסה לפי יום בשבוע' : 'ממוצע הוצאה לפי יום בשבוע ושעות השיא, בלי הוצאות קבועות'}><${WhenSection} key=${period + offset + incomeMode + category} r=${r} incomeMode=${incomeMode} /></${Section}>
      ${r.merchants.length > 1 && html`<${Section} title=${incomeMode ? 'ממי נכנס הכי הרבה' : 'איפה הוצאת הכי הרבה'}><${Merchants} r=${r} /></${Section}>`}
      ${r.notes.length > 0 && html`<${Section} title="שווה לדעת"><${Notes} notes=${r.notes} /></${Section}>`}
      ${!incomeMode && category == null && r.isCurrent && html`<${Section} title="ציון בריאות פיננסית"><${HealthSection} h=${r.health} /></${Section}>`}`}
  </main>`;
}

function Hero({ r, incomeMode, category }) {
  const value = r.primary, prev = r.primaryPrev;
  let compare = null;
  if (prev > 0) {
    const diff = value - prev, good = (diff <= 0) !== incomeMode, pin = D.prevIn(r.period);
    const where = r.isCurrent ? `מאשר באותה נקודה ${pin}` : `מאשר ${pin}`;
    compare = Math.abs(diff) < 1 ? html`<div class="small strong">בדיוק כמו ${pin}</div>`
      : html`<div class="small strong" style=${`color:${good ? 'var(--good)' : 'var(--bad)'}`}>${shekel(Math.abs(diff))} ${diff < 0 ? 'פחות' : 'יותר'} ${where}</div>`;
  }
  const year = r.period === 'year';
  const budget = r.totalBudget, over = budget != null && r.forecastMonth > budget;
  return html`<section class="hero" aria-label="סיכום התקופה">
    <div class="secondary">${incomeMode ? 'נכנסו' : category ? `הוצאת על ${category}` : 'הוצאת'}</div>
    <div class="display num">${shekel(value)}</div>
    ${compare}
    <div class="facts">
      <div><b class="num">${shekel(year ? r.avgPerDay * 30.44 : r.avgPerDay)}</b><span class="small">ממוצע ל${year ? 'חודש' : 'יום'}</span></div>
      ${incomeMode ? html`<div><b class="num">${signed(r.net)}</b><span class="small">נטו</span></div>`
        : html`<div><b class="num">${r.income > 0 ? pct(r.savingsRate) : '—'}</b><span class="small">נשאר מההכנסה</span></div>`}
      <div><b class="num">${r.count}</b><span class="small">תנועות</span></div>
    </div>
    ${r.isCurrent && r.period === 'month' && !incomeMode && html`<div class=${'forecast' + (over ? ' over' : '')}>
      <div class="grow1"><div class="small">צפי לסוף החודש</div><b class="num">${shekel(r.forecastMonth)}</b></div>
      ${budget != null && html`<span class="small strong" style=${`color:${over ? 'var(--bad)' : 'var(--good)'}`}>${over ? `${shekel(r.forecastMonth - budget)} מעל התקציב` : `${shekel(budget - r.forecastMonth)} מתחת לתקציב`}</span>`}
    </div>`}
  </section>`;
}

const dayCaption = (r, i) => { const d = D.addDays(r.ranges.current.start, i); return `${D.WEEKDAYS[d.getDay()]}, ${d.getDate()} ב${D.MONTHS[d.getMonth()]}`; };

function PaceSection({ r, incomeMode }) {
  const [sel, setSel] = useState(null);
  const prevName = D.previousLabel(r.period);
  let readout;
  if (sel == null) {
    const last = r.cumCurrent[r.cumCurrent.length - 1] || 0, prevSame = r.cumPrevious[r.cumCurrent.length - 1];
    readout = html`<${Readout} caption=${`עד ${r.isCurrent ? 'היום' : 'סוף התקופה'}`} value=${shekel(last)} trailing=${prevSame != null ? `לעומת ${shekel(prevSame)}` : null} />`;
  } else {
    const cur = r.cumCurrent[sel], prev = r.cumPrevious[sel];
    readout = cur != null ? html`<${Readout} caption=${`עד ${dayCaption(r, sel)}`} value=${shekel(cur)} trailing=${prev != null ? `${prevName}: ${shekel(prev)}` : null} />`
      : html`<${Readout} caption=${`${prevName}, עד אותו יום`} value=${prev != null ? shekel(prev) : '—'} color="var(--text2)" trailing="התקופה הנוכחית עוד לא הגיעה לשם" />`;
  }
  const budget = !incomeMode && r.period === 'month' ? r.totalBudget : null;
  return html`${readout}
    <${ScrubPace} current=${r.cumCurrent} previous=${r.cumPrevious} length=${r.cumLength} selected=${sel} onSelect=${setSel} budget=${budget}
      endLabel=${r.cumCurrent.length ? short(r.cumCurrent[r.cumCurrent.length - 1]) : null} dayLabel=${(i) => dayCaption(r, i)} />
    <${Legend} items=${[['var(--accent)', r.label], ['var(--text3)', prevName, true]]} /><${Hint} />`;
}

function BarsSection({ r, incomeMode }) {
  const [sel, setSel] = useState(null);
  const values = (incomeMode ? r.buckets : r.variableBuckets).map((b) => (incomeMode ? b.income : b.expenses));
  const past = r.buckets.filter((b) => !b.future).length;
  const avg = past > 0 ? values.slice(0, past).reduce((a, b) => a + b, 0) / past : 0;
  const maxI = values.length ? values.indexOf(Math.max(...values)) : -1;
  let readout;
  if (sel != null) {
    const d = values[sel] - avg;
    readout = html`<${Readout} caption=${r.buckets[sel].long} value=${shekel(values[sel])} trailing=${avg > 0 ? `${shekel(Math.abs(d))} ${d >= 0 ? 'מעל' : 'מתחת ל'}ממוצע` : null}
      trailingColor=${values[sel] > avg ? (incomeMode ? 'var(--good)' : 'var(--bad)') : 'var(--text2)'} />`;
  } else readout = html`<${Readout} caption=${maxI >= 0 && values[maxI] > 0 ? `הכי ${incomeMode ? 'גבוה' : 'יקר'}: ${r.buckets[maxI].long}` : 'אין תנועות'} value=${maxI >= 0 ? shekel(values[maxI]) : '—'} />`;
  const today = r.isCurrent && r.bucketing === 'day' ? past - 1 : null;
  return html`${readout}<${ScrubBars} values=${values} labels=${r.buckets.map((b) => b.label)} longLabels=${r.buckets.map((b) => b.long)} selected=${sel} onSelect=${setSel}
    color=${incomeMode ? 'var(--income-bar)' : 'var(--expense-bar)'} average=${avg} today=${today} description=${r.period === 'year' ? 'סכום לפי חודש' : 'סכום לפי יום'} />`;
}

function CategoriesSection({ r, incomeMode, onPick }) {
  const list = r.byCategory; const [sel, setSel] = useState(null);
  if (!list.length) return html`<${Empty}>${NO_DATA}</${Empty}>`;
  const rest = list.slice(7);
  const strip = [...list.slice(0, 7), ...(rest.length ? [{ category: D.OTHERS, amount: rest.reduce((a, s) => a + s.amount, 0), pct: rest.reduce((a, s) => a + s.pct, 0) }] : [])];
  const selCat = sel != null ? strip[sel] : null;
  return html`<${ShareStrip} shares=${strip.map((s) => ({ category: s.category, amount: s.amount, color: look(s.category)[1] }))} selected=${sel} onSelect=${setSel} />
    ${selCat && html`<div class="small strong dark gap-top">${selCat.category} · ${shekel(selCat.amount)} · ${pct(selCat.pct)}</div>`}
    <div class="gap-top">${list.map((s, idx) => {
      const dim = sel != null && selCat.category !== s.category && !(sel === 7 && idx >= 7);
      const prev = r.prevByCategory[s.category], diff = prev > 0 ? s.amount - prev : null;
      const meaningful = diff != null && Math.abs(diff) >= 1 && Math.abs(diff) / prev >= 0.1;
      return html`<button class=${'cat-line' + (dim ? ' dim' : '')} onClick=${() => onPick(s.category)}>
        <${Tile} category=${s.category} size=${36} />
        <div class="grow1"><b class="ellipsis">${s.category}</b><div class="small">${pct(s.pct)} מהסך</div></div>
        <div class="end"><b class="num">${shekel(s.amount)}</b>
          ${meaningful && !dim && html`<div class="small num" style=${`color:${(diff > 0) !== incomeMode ? 'var(--bad)' : 'var(--good)'}`}>${diff > 0 ? '▲' : '▼'} ${shekel(Math.abs(diff))}</div>`}</div></button>`; })}</div>`;
}

function CategoryTransactions({ data, r, category, incomeMode, openEdit }) {
  const from = r.ranges.current.start.getTime(), to = r.ranges.current.end.getTime();
  const txs = data.transactions.filter((t) => t.category === category && t.timestamp >= from && t.timestamp < to && t.isIncome === incomeMode).sort((a, b) => b.amount - a.amount);
  if (!txs.length) return html`<${Empty}>אין תנועות בקטגוריה הזו בתקופה.</${Empty}>`;
  return html`<div class="small">${txs.length} תנועות, מהגדולה לקטנה</div>
    ${txs.slice(0, 12).map((t) => html`<${TxRow} tx=${t} showDate onClick=${openEdit ? () => openEdit(t) : null} />`)}
    ${txs.length > 12 && html`<div class="small">ועוד ${txs.length - 12}</div>`}`;
}

function CashFlowSection({ r }) {
  const [sel, setSel] = useState(null);
  const months = r.cashFlow.map((b) => ({ name: D.MONTHS[b.start.getMonth()].slice(0, 3), long: b.long, income: b.income, expenses: b.expenses }));
  const b = r.cashFlow[sel ?? r.cashFlow.length - 1];
  const net = b ? b.income - b.expenses : 0;
  return html`${b && html`<${Readout} caption=${`נטו ב${b.long}`} value=${signed(net, true)} color=${net >= 0 ? 'var(--good)' : 'var(--bad)'} />
      <${Legend} items=${[['var(--income-bar)', `הכנסות ${shekel(b.income)}`], ['var(--expense-bar)', `הוצאות ${shekel(b.expenses)}`]]} />`}
    <${CashFlowChart} months=${months} selected=${sel} onSelect=${setSel} />`;
}

function WhenSection({ r, incomeMode }) {
  const [sel, setSel] = useState(null); const [hs, setHs] = useState(null);
  if (r.weekday.every((v) => !v)) return html`<${Empty}>${NO_DATA}</${Empty}>`;
  const hi = r.weekday.indexOf(Math.max(...r.weekday)), i = sel ?? hi;
  // Days are categorical; Sunday sits on the right like a Hebrew calendar.
  const rev = (l) => [...l].reverse();
  const heatAny = r.heat.some((row) => row.some((v) => v > 0));
  let cell = hs;
  if (!cell && heatAny) { let best = null; r.heat.forEach((row, d) => row.forEach((v, b2) => { if (!best || v > best[2]) best = [d, b2, v]; })); cell = [best[0], best[1]]; }
  const hours = (b2) => `${String(b2 * 4).padStart(2, '0')}:00–${String(b2 * 4 + 4).padStart(2, '0')}:00`;
  return html`<${Readout} caption=${sel == null ? `היום ${incomeMode ? 'החזק' : 'היקר'} בשבוע: ${D.WEEKDAYS[i]}` : `ימי ${D.WEEKDAYS[i]}, בממוצע`} value=${shekel(r.weekday[i])} />
    <${ScrubBars} values=${rev(r.weekday)} labels=${rev(D.WEEKDAYS_SHORT)} longLabels=${rev(D.WEEKDAYS.map((w) => 'ימי ' + w))} selected=${sel == null ? null : 6 - sel}
      onSelect=${(x) => setSel(x == null ? null : 6 - x)} color=${incomeMode ? 'var(--income-bar)' : 'var(--expense-bar)'} height=${140} description="ממוצע לפי יום בשבוע" />
    ${!incomeMode && heatAny && html`<div class="gap-top-lg">
      <${Readout} caption=${hs == null ? 'שעות השיא' : `ימי ${D.WEEKDAYS[cell[0]]}`} value=${hours(cell[1])} trailing=${(hs == null ? `ימי ${D.WEEKDAYS[cell[0]]} · ` : '') + shekel(r.heat[cell[0]][cell[1]])} />
      <${Heatmap} heat=${r.heat} selected=${hs} onSelect=${setHs} /><${HeatLegend} /></div>`}`;
}

function Merchants({ r }) {
  const max = Math.max(...r.merchants.map((x) => x.total));
  return html`<ol class="plain">${r.merchants.map((x) => html`<li class="merchant">
    <div class="row"><b class="grow1 ellipsis">${x.name}</b><b class="num">${shekel(x.total)}</b></div>
    <${Progress} value=${x.total / max} color="var(--accent-soft)" height=${5} />
    <div class="small">${x.count} ${x.count === 1 ? 'פעם' : 'פעמים'} · ${shekel(x.total / x.count)} בממוצע</div></li>`)}</ol>`;
}

const Notes = ({ notes }) => html`<ul class="plain notes">${notes.map((n) => html`<li>
  <i class="dot" style=${`background:${n.tone === 'neutral' ? 'var(--text3)' : TONE[n.tone]}`} aria-hidden="true" />
  <div><b>${n.title}</b><p class="secondary">${n.text}</p></div></li>`)}</ul>`;

function HealthSection({ h }) {
  return html`<div class="row-base"><b class="display-sm num">${h.score}</b><span class="secondary">/ 100 · ${h.label}</span></div>
    <div class="stack gap-top">${[['כמה נשאר מההכנסה', h.savings, 50], ['עמידה בתקציבים', h.budgets, 25], ['בלי חריגות בתקופה', h.stability, 25]].map(([l, v, p]) => html`
      <div class="health-line"><span class="small dark">${l}</span><${Progress} value=${v} color="var(--accent-soft)" height=${6} /><span class="small num">${Math.round(v * p)}/${p}</span></div>`)}</div>`;
}
