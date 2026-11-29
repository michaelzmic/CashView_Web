// Screens: home, add, edit, transactions, plan (budgets, recurring, savings), settings. Stats live in stats.js.
import * as D from './domain.js';
import { html, useState, useEffect, useRef, useMemo, Icon, Tile, Glass, Flat, SectionTitle, LinkButton, Segmented, Pill, Ring, Progress, CategoryGrid,
  Sheet, Empty, TxRow, ScrubBars, Readout, ShareRow, shekel, signed, catLabel, STATE, TONE, fill, ink } from './ui.js';

const greeting = (h) => (h >= 5 && h <= 11 ? 'בוקר טוב' : h >= 12 && h <= 16 ? 'צהריים טובים' : h >= 17 && h <= 21 ? 'ערב טוב' : 'לילה טוב');
const num = (s) => parseFloat(String(s).replace(/,/g, ''));
const isoDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// ---------------- file helpers ----------------
export function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
/** Opens the share sheet with a file (Safari supports files). Falls back to a download. Returns true unless the user cancelled. */
export async function shareFile(name, text, type) {
  const f = new File([text], name, { type });
  if (navigator.canShare?.({ files: [f] })) {
    try { await navigator.share({ files: [f], title: 'CashView' }); return true; } catch (e) { if (e?.name === 'AbortError') return false; }
  }
  download(name, text, type); return true;
}
export async function shareBackup(store, now) {
  const ok = await shareFile(D.backupFileName(now), store.backupJson(), 'application/json');
  if (ok) store.markBackedUp();
  return ok;
}

// ---------------- Home ----------------
export function Home({ data, now, go, openAdd, openSettings, openEdit }) {
  const s = D.monthSummary(data.transactions, data.goals, now);
  const statuses = D.budgetStatuses(data.goals, data.transactions, now);
  const month = D.MONTHS[now.getMonth()];
  const [f, t] = D.monthRange(now);
  const exp = data.transactions.filter((x) => !x.isIncome && x.timestamp >= f && x.timestamp < t);
  const total = exp.reduce((a, x) => a + x.amount, 0);
  const byCat = {}; exp.forEach((x) => (byCat[x.category] = (byCat[x.category] || 0) + x.amount));
  const top = Object.entries(byCat).map(([c, v]) => ({ category: c, amount: v, pct: total ? v / total : 0 })).sort((a, b) => b.amount - a.amount).slice(0, 6);
  const last14 = [...Array(14)].map((_, i) => { const d = D.addDays(D.startOfDay(now), i - 13), e = D.addDays(d, 1);
    return { v: data.transactions.filter((x) => !x.isIncome && x.timestamp >= d && x.timestamp < e).reduce((a, x) => a + x.amount, 0), d }; });
  const recent = [...data.transactions].sort((a, b) => b.timestamp - a.timestamp).slice(0, 5);
  const [sel, setSel] = useState(null);
  const total14 = last14.reduce((a, x) => a + x.v, 0);
  const dayName = (d, i) => (i === 13 ? 'היום' : `יום ${D.WEEKDAYS[d.getDay()]}, ${d.getDate()}.${d.getMonth() + 1}`);

  return html`<main class="screen" tabindex="-1">
    <header class="top"><div><div class="secondary">${greeting(now.getHours())}</div><h1>החודש שלך ב${month}</h1></div>
      <button class="icon-btn" data-tour="settings" aria-label="הגדרות" onClick=${openSettings}><${Icon} name="settings" color="var(--text2)" /></button></header>

    <section class="note" data-tour="balance" aria-label="יתרה">
      <${Guilloche} />
      <div class="watermark" aria-hidden="true">₪</div><div class="holo" aria-hidden="true" />
      <div class="note-body">
        <div class="serial num">סדרה ${now.getMonth() + 1}/${now.getFullYear()}</div>
        <div class="secondary dark">יתרה ל${month}</div>
        <div class="display num">${signed(s.balance)}</div>
        <div class="inner-row">
          <div class="inner"><div class="small"><i class="dot" style="background:var(--good)" />הכנסות</div><b class="amount num">${shekel(s.income)}</b></div>
          <div class="inner"><div class="small"><i class="dot" style="background:var(--bad)" />הוצאות</div><b class="amount num">${shekel(s.expenses)}</b></div>
        </div>
        ${s.overBy > 0 ? html`<b class="bad">${shekel(s.overBy)} מעל ${s.hasBudget ? 'התקציב החודשי' : 'ההכנסות החודש'}</b>`
          : html`<div class="per-day">אפשר להוציא ביום <b class="amount num">${shekel(s.perDay)}</b></div>`}
        <${Progress} value=${s.daysPassed / (s.daysPassed + s.daysLeft)} color="var(--note-bar)" height=${6} />
        <div class="small">עברו ${s.daysPassed} ימים, נשארו ${s.daysLeft}</div>
      </div>
    </section>

    <button class="quick-add" data-tour="quick" onClick=${openAdd}><${Icon} name="edit" size=${20} color="var(--accent)" /><span>מה הוצאת? למשל: קפה ומאפה 32</span></button>

    <div data-tour="budgets"><${SectionTitle} title="תקציבים" action=${html`<${LinkButton} onClick=${() => go('plan')}>לתכנון</${LinkButton}>`} />
      ${statuses.length === 0 ? html`<button class="glass wide row" onClick=${() => go('plan')}><${Icon} name="bell" color="var(--accent)" />הגדר תקציב חודשי וקבל התראה ב-80%</button>`
        : html`<div class="hscroll">${statuses.map((b) => html`<button class="glass budget-mini" onClick=${() => go('plan')}>
            <${Ring} value=${b.ratio} color=${STATE[b.state].color}><span class="small num dark">${Math.round(b.ratio * 100)}%</span></${Ring}>
            <b class="ellipsis">${catLabel(b.goal.category)}</b><span class="small">${b.left >= 0 ? 'נשארו ' + shekel(b.left) : shekel(-b.left) + ' מעל'}</span><${Pill} state=${b.state} /></button>`)}</div>`}
    </div>

    ${data.savings.length > 0 && html`<${Flat}><${SectionTitle} title="יעדי חיסכון" action=${html`<${LinkButton} onClick=${() => go('plan', null, 'savings')}>לכל היעדים</${LinkButton}>`} />
      ${data.savings.slice(0, 3).map((g) => { const p = D.savingsProgress(g, data.deposits, now); const [line] = D.savingsStatusLine(p); return html`
        <button class="goal-line" onClick=${() => go('plan', null, 'savings')}>
          <div class="row"><b class="grow1 ellipsis">${g.name}</b><span class="small dark num">${shekel(p.saved)} מתוך ${shekel(g.target)}</span></div>
          <${Progress} value=${p.fraction} color=${p.status === 'behind' ? 'var(--warn)' : 'var(--good)'} height=${6} />
          <div class="small ellipsis">${line}</div></button>`; })}
    </${Flat}>`}

    <${Flat}><${SectionTitle} title="לאן הכסף הולך" sub="לחיצה פותחת את הסטטיסטיקה של הקטגוריה" />
      ${top.length ? top.map((sh) => html`<${ShareRow} share=${sh} onClick=${() => go('stats', sh.category)} />`) : html`<${Empty}>עוד אין הוצאות החודש. הוסף הוצאה ראשונה בכפתור הפלוס.</${Empty}>`}
    </${Flat}>

    <${Flat} data-tour="chart"><${SectionTitle} title="14 הימים האחרונים" />
      ${sel == null ? html`<${Readout} caption="סה״כ ב-14 הימים" value=${shekel(total14)} trailing=${`${shekel(total14 / 14)} ליום בממוצע`} />`
        : html`<${Readout} caption=${dayName(last14[sel].d, sel)} value=${shekel(last14[sel].v)} />`}
      <${ScrubBars} values=${last14.map((x) => x.v)} labels=${last14.map((x) => String(x.d.getDate()))} longLabels=${last14.map((x, i) => dayName(x.d, i))}
        selected=${sel} onSelect=${setSel} today=${13} height=${140} average=${total14 / 14} description="הוצאה יומית ב-14 הימים האחרונים" />
    </${Flat}>

    <${Flat}><${SectionTitle} title="תנועות אחרונות" action=${html`<${LinkButton} onClick=${() => go('transactions')}>לכל התנועות</${LinkButton}>`} />
      ${recent.length ? recent.map((tx) => html`<${TxRow} tx=${tx} showDate onClick=${() => openEdit(tx)} />`) : html`<${Empty}>עוד אין תנועות. הוסף הוצאה ראשונה בכפתור הפלוס.</${Empty}>`}
    </${Flat}>
  </main>`;
}

/** Guilloche waves and rosette, drawn once in SVG. */
function Guilloche() {
  const lines = [...Array(14)].map((_, i) => { let d = ''; for (let x = 0; x <= 400; x += 6) {
    const y = ((i + 0.5) / 14) * 260 + Math.sin((x / 400) * Math.PI * 6 + i * 0.6) * 9 + Math.sin((x / 400) * Math.PI * 14 + i) * 2.6;
    d += (x ? 'L' : 'M') + x + ',' + y.toFixed(1); } return d; });
  const ros = [0, 1, 2].map((l) => { const k = 9 + l * 2, R = 88 * (1 - l * 0.18); let d = '';
    for (let t = 0; t <= Math.PI * 2 + 0.01; t += 0.02) { const r = R * (0.72 + 0.28 * Math.cos(k * t)); d += (t ? 'L' : 'M') + (290 + r * Math.cos(t)).toFixed(1) + ',' + (100 + r * Math.sin(t)).toFixed(1); }
    return d + 'Z'; });
  return html`<svg class="guilloche" viewBox="0 0 400 260" preserveAspectRatio="none" aria-hidden="true">
    ${lines.map((d) => html`<path d=${d} />`)}${ros.map((d) => html`<path d=${d} class="ros" />`)}<circle cx="290" cy="100" r="18" class="ros" /></svg>`;
}

// ---------------- Add ----------------
export function frequent(txs, n = 6) {
  const g = {}; txs.filter((t) => t.recurringId == null && t.description !== D.NO_DESCRIPTION).forEach((t) => { const k = D.normalize(t.description); (g[k] ||= [t.description, 0])[1]++; });
  return Object.values(g).sort((a, b) => b[1] - a[1]).slice(0, n).map((x) => x[0]);
}

/** Why this category, and what else it could be. Quiet when the match is obvious. */
function Why({ s, overridden, onPick }) {
  const line = overridden ? 'אזכור את הבחירה לפעם הבאה.' : s.reason === 'word' && s.matched ? `זוהתה לפי "${s.matched}"` : s.reason === 'rule' ? 'לפי תיקון קודם שלך'
    : s.reason === 'history' ? 'לפי ההוצאות הקודמות שלך' : s.reason === 'none' ? 'לא זיהיתי את התיאור. בחרו קטגוריה, ואזכור אותה בפעם הבאה.' : null;
  return html`<div class="why">
    ${line && html`<div class=${'small' + (s.reason === 'none' && !overridden ? ' warn' : '')} aria-live="polite">${line}</div>`}
    ${!overridden && s.alternatives.length > 0 && html`<div class="chips alt"><span class="small">${s.reason === 'none' ? 'הנפוצות שלך:' : 'אולי:'}</span>
      ${s.alternatives.map((c) => html`<button class="chip with-tile" onClick=${() => onPick(c)}><${Tile} category=${c} size=${28} />${c}</button>`)}</div>`}
  </div>`;
}

export function AddForm({ data, now, onSave, onLearn, initialText = '', autoFocus = true }) {
  const [text, setText] = useState(initialText);
  const [incomeOverride, setIncome] = useState(null);
  const [catOverride, setCat] = useState(null);
  const [when, setWhen] = useState('today');
  const [other, setOther] = useState(isoDate(D.addDays(now, -2)));
  const [note, setNote] = useState(''); const [showNote, setShowNote] = useState(false);
  const input = useRef();
  useEffect(() => { if (autoFocus) setTimeout(() => input.current?.focus(), 50); }, []);
  const classifier = useMemo(() => new D.Classifier(data.rules, data.transactions), [data.rules, data.transactions]);
  const chips = useMemo(() => frequent(data.transactions), [data.transactions]);
  const knownTags = useMemo(() => D.allTags(data.transactions), [data.transactions]);
  const p = D.parse(text);
  const description = p.ok ? p.description : D.extractTags(text)[0];
  const isIncome = incomeOverride ?? (p.ok ? p.isIncome : D.isIncomeText(description));
  const suggestion = useMemo(() => classifier.suggest(description, isIncome), [classifier, description, isIncome]);
  const category = isIncome ? D.INCOME : catOverride ?? suggestion.category;
  const lastWord = text.split(' ').pop();
  const partial = lastWord.startsWith('#') ? lastWord.slice(1) : null;
  const tagHints = partial != null ? knownTags.filter((t) => t.startsWith(partial) && t !== partial).slice(0, 6) : [];

  const save = () => {
    if (!p.ok) return;
    const day = when === 'today' ? now : when === 'yesterday' ? D.addDays(now, -1) : (() => { const [y, mo, d] = other.split('-').map(Number); return new Date(y, mo - 1, d, now.getHours(), now.getMinutes()); })();
    // A manual choice is remembered, so next time the same words are filed correctly.
    if (!isIncome && catOverride != null && catOverride !== suggestion.category && p.description !== D.NO_DESCRIPTION) onLearn?.(p.description, category);
    // Tags can be typed in the note too: there they become real tags and leave the note text.
    const [noteText, noteTags] = D.extractTags(note);
    onSave({ amount: p.amount, description: p.description, category, isIncome, timestamp: day.getTime(), note: noteText, tags: D.joinTags([...p.tags, ...noteTags]) });
  };
  const pickText = (v) => { setText(v); input.current?.focus(); };
  return html`<div class="form">
    <h1>תנועה חדשה</h1>
    <input ref=${input} class="field big" value=${text} onInput=${(e) => setText(e.target.value)} onKeyDown=${(e) => e.key === 'Enter' && save()}
      placeholder="מה ובכמה, למשל: קפה ומאפה 32" aria-label="מה ובכמה" enterkeyhint="done" autocomplete="off" />
    ${tagHints.length > 0 ? html`<div class="chips">${tagHints.map((t) => html`<button class="chip accent" onClick=${() => pickText(text.slice(0, text.length - lastWord.length) + '#' + t + ' ')}>#${t}</button>`)}</div>`
      : chips.length > 0 && html`<div class="chips">${chips.map((c) => html`<button class="chip" onClick=${() => { pickText(c + ' '); setCat(null); setIncome(null); }}>${c}</button>`)}</div>`}
    <div class="glass preview">
      <div class="row">
        <${Tile} category=${category} size=${48} />
        <div class="grow1"><b class=${'ellipsis' + (description ? '' : ' faint')}>${description || 'תיאור'}</b><div class="small">${category}</div>
          ${p.ok && p.tags.length > 0 && html`<div class="small accent ellipsis">${p.tags.map((t) => '#' + t).join(' ')}</div>`}</div>
        <b class=${'amount big num' + (!p.ok ? ' faint' : isIncome ? ' good' : '')}>${p.ok ? (isIncome ? signed(p.amount, true) : shekel(p.amount)) : '₪0'}</b>
      </div>
      ${text.trim() && !p.ok && html`<div class="small bad">${p.error}. הוסף מספר בסוף, למשל: פיצה 60</div>`}
    </div>
    ${!isIncome && description && description !== D.NO_DESCRIPTION && html`<${Why} s=${suggestion} overridden=${catOverride != null} onPick=${setCat} />`}
    <${Segmented} options=${[[false, 'הוצאה'], [true, 'הכנסה']]} value=${isIncome} onChange=${setIncome} label="סוג" />
    ${!isIncome && html`<h2 class="sub">קטגוריה</h2><${CategoryGrid} categories=${D.EXPENSE_CATEGORIES} value=${category} onChange=${setCat} auto=${catOverride == null && !!description} />`}
    ${!showNote ? html`<button class="link start" onClick=${() => setShowNote(true)}>+ הוספת הערה או #תגית</button>`
      : html`<label class="lbl">הערה<textarea class="field area" rows="2" value=${note} onInput=${(e) => setNote(e.target.value)} /></label>
        <div class="small">אפשר לכתוב כאן או בשדה למעלה #תגית, למשל #חופשה_באילת</div>`}
    <h2 class="sub">מתי</h2>
    <${Segmented} options=${[['today', 'היום'], ['yesterday', 'אתמול'], ['other', 'תאריך אחר']]} value=${when} onChange=${setWhen} label="מתי" />
    ${when === 'other' && html`<input type="date" class="field" value=${other} max=${isoDate(now)} onInput=${(e) => setOther(e.target.value)} aria-label="תאריך" />`}
    <button class="primary" disabled=${!p.ok} onClick=${save}>${p.ok ? `הוסף ${isIncome ? 'הכנסה' : 'הוצאה'} של ${shekel(p.amount)}` : 'הקלד תיאור וסכום'}</button>
  </div>`;
}

// ---------------- Edit ----------------
export function EditForm({ tx, onSave, onDelete }) {
  const [description, setDesc] = useState(tx.description);
  const [amount, setAmount] = useState(String(tx.amount));
  const [isIncome, setIncome] = useState(tx.isIncome);
  const [category, setCat] = useState(tx.isIncome ? D.OTHER : tx.category);
  const [note, setNote] = useState(tx.note || '');
  const [tags, setTags] = useState(D.tagList(tx).map((t) => '#' + t).join(' '));
  const a = num(amount); const valid = a > 0 && description.trim();
  const d = new Date(tx.timestamp);
  return html`<div class="form">
    <div class="row"><${Tile} category=${isIncome ? D.INCOME : category} size=${48} /><div><h1>עריכת תנועה</h1>
      <div class="small">${D.dmy(d)} · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}${tx.recurringId != null ? ' · תנועה קבועה' : ''}</div></div></div>
    <label class="lbl">תיאור<input class="field" value=${description} onInput=${(e) => setDesc(e.target.value)} /></label>
    <label class="lbl">סכום (₪)<input class="field" inputmode="decimal" value=${amount} onInput=${(e) => setAmount(e.target.value)} aria-invalid=${!(a > 0)} /></label>
    <label class="lbl">הערה<textarea class="field area" rows="2" value=${note} onInput=${(e) => setNote(e.target.value)} /></label>
    <label class="lbl">תגיות<input class="field" value=${tags} placeholder="#חופשה #עבודה" onInput=${(e) => setTags(e.target.value)} /></label>
    <${Segmented} options=${[[false, 'הוצאה'], [true, 'הכנסה']]} value=${isIncome} onChange=${setIncome} label="סוג" />
    ${!isIncome && html`<h2 class="sub">קטגוריה</h2><${CategoryGrid} categories=${D.EXPENSE_CATEGORIES} value=${category} onChange=${setCat} />`}
    <button class="primary" disabled=${!valid} onClick=${() => onSave({ ...tx, description: description.trim(), amount: a, isIncome, category: isIncome ? D.INCOME : category,
      note: D.extractTags(note)[0], tags: D.joinTags([...tags.split(/[\s,]+/), ...D.extractTags(note)[1]]) })}>שמור שינויים</button>
    <button class="secondary-btn bad" onClick=${() => onDelete(tx)}>מחק תנועה</button>
  </div>`;
}

// ---------------- Transactions ----------------
const dayHeader = (d, today) => { const diff = D.daysBetween(d, today);
  return diff === 0 ? 'היום' : diff === 1 ? 'אתמול' : `יום ${D.WEEKDAYS[d.getDay()]}, ${d.getDate()} ב${D.MONTHS[d.getMonth()]}${d.getFullYear() !== today.getFullYear() ? ' ' + d.getFullYear() : ''}`; };

export function Transactions({ data, now, openEdit, onDelete }) {
  const [q, setQ] = useState(''); const [filter, setFilter] = useState('all'); const [tag, setTag] = useState(null); const [limit, setLimit] = useState(80);
  const sentinel = useRef();
  const knownTags = useMemo(() => D.allTags(data.transactions), [data.transactions]);
  const query = q.trim().toLowerCase(), tq = query.replace(/^#/, '');
  const list = useMemo(() => [...data.transactions].sort((a, b) => b.timestamp - a.timestamp).filter((t) =>
    (filter === 'all' || (filter === 'income') === t.isIncome) && (tag == null || D.tagList(t).includes(tag)) &&
    (!query || t.description.toLowerCase().includes(query) || t.category.includes(query) || (t.note || '').toLowerCase().includes(query) ||
      D.tagList(t).some((x) => x.toLowerCase().includes(tq)))), [data.transactions, filter, tag, query]);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setLimit((l) => l + 80)); if (sentinel.current) io.observe(sentinel.current); return () => io.disconnect();
  }, []);
  const groups = []; for (const t of list.slice(0, limit)) { const k = D.startOfDay(new Date(t.timestamp)).getTime(); const g = groups[groups.length - 1];
    if (g && g.k === k) g.items.push(t); else groups.push({ k, items: [t] }); }
  return html`<main class="screen" tabindex="-1">
    <h1>תנועות</h1>
    <div class="sticky">
      <div class="search"><${Icon} name="search" color="var(--text2)" /><input class="field" type="search" value=${q} onInput=${(e) => setQ(e.target.value)} placeholder="חיפוש לפי תיאור, קטגוריה, הערה או #תגית" aria-label="חיפוש" /></div>
      <${Segmented} options=${[['all', 'הכול'], ['expenses', 'הוצאות'], ['income', 'הכנסות']]} value=${filter} onChange=${setFilter} label="סינון" />
      ${knownTags.length > 0 && html`<div class="chips tight" role="group" aria-label="סינון לפי תגית">${knownTags.map((t) => html`<button class=${'chip tag-chip' + (t === tag ? ' on' : '')} aria-pressed=${t === tag} onClick=${() => setTag(t === tag ? null : t)}>#${t}</button>`)}</div>`}
    </div>
    ${tag && html`<${TagSummary} s=${D.tagSummary(tag, data.transactions)} onClear=${() => setTag(null)} />`}
    ${!list.length && html`<${Empty}>${data.transactions.length ? 'לא נמצאו תנועות. נסה חיפוש אחר.' : 'עוד אין תנועות. הוסף הוצאה ראשונה בכפתור הפלוס.'}</${Empty}>`}
    ${groups.map((g) => { const net = g.items.reduce((a, t) => a + (t.isIncome ? t.amount : -t.amount), 0); return html`
      <div class="day-head"><b>${dayHeader(new Date(g.k), D.startOfDay(now))}</b><span class=${'small num' + (net > 0 ? ' good' : '')}>${signed(net, true)}</span></div>
      ${g.items.map((t) => html`<${SwipeRow} key=${t.id} onDelete=${() => onDelete(t)}><${TxRow} tx=${t} onClick=${() => openEdit(t)} /></${SwipeRow}>`)}`; })}
    <div ref=${sentinel} style="height:1px" />
  </main>`;
}

/** What a tag cost in total, when, and on what. */
function TagSummary({ s, onClear }) {
  const range = s.first ? (D.sameDay(s.first, s.last) ? D.dmy(s.first) : `${s.first.getDate()}.${s.first.getMonth() + 1} – ${D.dmy(s.last)}`) : '';
  return html`<${Glass}><div class="row"><h2 class="grow1 ellipsis accent">#${s.tag}</h2>
      <button class="icon-btn" aria-label="הסרת סינון התגית" onClick=${onClear}><${Icon} name="x" color="var(--text2)" /></button></div>
    <b class="amount big num">${shekel(s.expenses)}</b>
    <div class="small">${s.count} תנועות · ${range}${s.income > 0 ? ` · נכנסו ${shekel(s.income)}` : ''}</div>
    ${s.byCategory.length > 1 && html`<div class="stack gap-top">${s.byCategory.slice(0, 5).map(([c, v]) => html`<div class="row"><${Tile} category=${c} size=${26} /><span class="grow1 small dark">${c}</span><span class="small dark num">${shekel(v)}</span></div>`)}</div>`}
  </${Glass}>`;
}

/** Swipe left or right past a threshold to delete. */
function SwipeRow({ children, onDelete }) {
  const [dx, setDx] = useState(0); const start = useRef(null);
  const down = (e) => { start.current = { x: e.clientX, y: e.clientY, active: false }; };
  const move = (e) => { const s = start.current; if (!s) return; const x = e.clientX - s.x, y = e.clientY - s.y;
    if (!s.active && Math.abs(x) > 12 && Math.abs(x) > Math.abs(y) * 1.5) s.active = true; if (s.active) setDx(x); };
  const up = () => { const s = start.current; start.current = null; if (s?.active && Math.abs(dx) > 110) onDelete(); setDx(0); };
  return html`<div class="swipe">
    <div class="swipe-bg" style=${`justify-content:${dx > 0 ? 'flex-start' : 'flex-end'};direction:ltr;opacity:${Math.min(1, Math.abs(dx) / 110)}`}><${Icon} name="trash" color="var(--bad)" /></div>
    <div class="swipe-fg" style=${`transform:translateX(${dx}px)`} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}
      onClickCapture=${(e) => { if (Math.abs(dx) > 5) e.stopPropagation(); }}>${children}</div></div>`;
}

// ---------------- Plan ----------------
export function Plan({ data, now, store, notify, snack, initialTab = 'budgets' }) {
  const [tab, setTab] = useState(initialTab); const [sheet, setSheet] = useState(null);
  useEffect(() => setTab(initialTab), [initialTab]);
  const statuses = D.budgetStatuses(data.goals, data.transactions, now);
  const recurring = [...data.recurring].sort((a, b) => D.nextRecurringDate(a, now) - D.nextRecurringDate(b, now));
  const inc = data.recurring.filter((r) => r.isIncome).reduce((a, r) => a + r.amount, 0), exp = data.recurring.filter((r) => !r.isIncome).reduce((a, r) => a + r.amount, 0);
  const close = () => setSheet(null);
  const openGoal = sheet?.goalId != null ? data.savings.find((g) => g.id === sheet.goalId) : null;
  return html`<main class="screen" tabindex="-1">
    <h1>תכנון</h1>
    <${Segmented} options=${[['budgets', 'תקציבים'], ['recurring', 'קבועות'], ['savings', 'חיסכון']]} value=${tab} onChange=${setTab} label="תכנון" />
    ${tab === 'budgets' && html`
      ${!statuses.length && html`<${Glass}><${Empty}>עוד אין תקציבים. הגדר תקציב חודשי וקבל התראה כשמגיעים ל-80%.</${Empty}></${Glass}>`}
      ${statuses.map((s) => html`<${Glass}>
        <div class="row"><${Tile} category=${s.goal.category} /><div class="grow1"><b class="ellipsis">${catLabel(s.goal.category)}</b>
          <div class="small num">${shekel(s.spent)} מתוך ${shekel(s.goal.monthlyLimit)}</div></div><${Pill} state=${s.state} />
          <button class="icon-btn" aria-label=${'הסרת התקציב ' + catLabel(s.goal.category)} onClick=${() => { store.deleteGoal(s.goal); snack('התקציב הוסר', 'ביטול', () => store.saveGoal(s.goal)); }}><${Icon} name="trash" color="var(--text3)" /></button></div>
        <${Progress} value=${s.ratio} color=${STATE[s.state].color} marker=${0.8} />
        <div class=${'small' + (s.state === 'over' ? ' bad' : '')}>${s.state === 'over' ? 'חרגת ב-' + shekel(-s.left) : 'אפשר עוד ' + shekel(s.perDay) + ' ליום'}</div>
      </${Glass}>`)}
      <button class="add-outline" onClick=${() => setSheet({ type: 'goal' })}><${Icon} name="plus" />תקציב חדש</button>`}
    ${tab === 'recurring' && html`
      <${Glass}><h2>סיכום חודשי</h2><div class="two">
        <div><div class="small">הכנסות קבועות</div><b class="amount good num">${shekel(inc)}</b></div>
        <div><div class="small">הוצאות קבועות</div><b class="amount bad num">${shekel(exp)}</b></div></div>
        <div class="small">נרשמות כשפותחים את האפליקציה, כולל חודשים שהוחמצו.</div></${Glass}>
      ${!recurring.length && html`<${Glass}><${Empty}>עוד אין תנועות קבועות. הוסף שכר דירה, משכורת או מנוי, והן יירשמו לבד כל חודש.</${Empty}></${Glass}>`}
      ${recurring.map((r) => { const n = D.nextRecurringDate(r, now); return html`<${Glass} class="tight"><div class="row">
        <${Tile} category=${r.category} /><div class="grow1"><b class="ellipsis">${r.description}</b><div class="small ellipsis">${r.category} · הבא ב-${n.getDate()} ב${D.MONTHS[n.getMonth()]}</div></div>
        <span class=${'num' + (r.isIncome ? ' good' : '')}>${r.isIncome ? signed(r.amount, true) : shekel(r.amount)}</span>
        <button class="icon-btn" aria-label=${'הסרת ' + r.description} onClick=${() => { store.deleteRecurring(r); snack('התנועה הקבועה הוסרה. תנועות שכבר נרשמו נשארות.'); }}><${Icon} name="trash" color="var(--text3)" /></button></div></${Glass}>`; })}
      <button class="add-outline" onClick=${() => setSheet({ type: 'recurring' })}><${Icon} name="plus" />תנועה קבועה חדשה</button>`}
    ${tab === 'savings' && html`<${SavingsTab} data=${data} now=${now} onNew=${() => setSheet({ type: 'newSaving' })}
      onDeposit=${(g) => setSheet({ type: 'deposit', goalId: g.id })} onOpen=${(g) => setSheet({ type: 'details', goalId: g.id })} />`}

    ${sheet?.type === 'goal' && html`<${Sheet} title="תקציב חדש" onClose=${close}><${GoalForm} data=${data} now=${now} onSave=${(g) => { notify(store.saveGoal(g)); close(); }} /></${Sheet}>`}
    ${sheet?.type === 'recurring' && html`<${Sheet} title="תנועה קבועה חדשה" onClose=${close}><${RecurringForm} data=${data} now=${now} onSave=${(r) => { notify(store.addRecurring(r)); close(); }} /></${Sheet}>`}
    ${sheet?.type === 'newSaving' && html`<${Sheet} title="יעד חיסכון חדש" onClose=${close}><${NewSavingForm} now=${now} onSave=${(g, s0) => { store.addSavingGoal(g, s0); close(); snack('היעד נוסף'); }} /></${Sheet}>`}
    ${sheet?.type === 'deposit' && openGoal && html`<${Sheet} title=${'הפקדה ל' + openGoal.name} onClose=${close}><${DepositForm} goal=${openGoal} p=${D.savingsProgress(openGoal, data.deposits, now)}
      onSave=${(amount, record) => { notify(store.deposit(openGoal, amount, record)); close();
        snack(amount > 0 ? `הופקדו ${shekel(amount)} ל${openGoal.name}` : `נמשכו ${shekel(-amount)} מ${openGoal.name}`); }} /></${Sheet}>`}
    ${sheet?.type === 'details' && openGoal && html`<${Sheet} title=${openGoal.name} onClose=${close}><${SavingDetails} goal=${openGoal} deposits=${data.deposits.filter((d) => d.goalId === openGoal.id)} now=${now}
      onDeposit=${() => setSheet({ type: 'deposit', goalId: openGoal.id })}
      onDeleteDeposit=${(d) => { const tx = store.deleteDeposit(d); snack('ההפקדה נמחקה', 'ביטול', () => store.restoreDeposit(d, tx)); }}
      onDeleteGoal=${() => { store.deleteSavingGoal(openGoal); close(); snack('היעד נמחק. התנועות שכבר נרשמו נשארות.'); }} /></${Sheet}>`}
  </main>`;
}

function SavingsTab({ data, now, onNew, onDeposit, onOpen }) {
  const list = data.savings.map((g) => D.savingsProgress(g, data.deposits, now));
  const saved = list.reduce((a, p) => a + p.saved, 0), target = list.reduce((a, p) => a + p.goal.target, 0);
  const monthly = list.reduce((a, p) => a + (p.perMonth || 0), 0);
  return html`
    ${list.length > 0 ? html`<${Glass}><div class="small">נחסך עד היום</div>
        <div class="row-base"><b class="amount big num">${shekel(saved)}</b><span class="small">מתוך ${shekel(target)} ב-${list.length} יעדים</span></div>
        ${monthly > 0 && html`<div class="small dark">כדי לעמוד בכל המועדים: ${shekel(monthly)} בחודש</div>`}</${Glass}>`
      : html`<${Glass}><h2>לאן תרצו לחסוך?</h2><p class="secondary">חופשה, רכב, קרן חירום או מתנה גדולה. מגדירים סכום ומועד, ו-CashView אומרת כמה לשים בצד כל חודש ואם אתם בקצב.</p></${Glass}>`}
    ${list.map((p) => html`<${GoalCard} key=${p.goal.id} p=${p} onDeposit=${() => onDeposit(p.goal)} onOpen=${() => onOpen(p.goal)} />`)}
    <button class="add-outline" onClick=${onNew}><${Icon} name="plus" />יעד חיסכון חדש</button>`;
}

function GoalCard({ p, onDeposit, onOpen }) {
  const [line, tone] = D.savingsStatusLine(p);
  // The marker shows where the plan says you should be by now.
  const expected = p.deadline && p.status !== 'done' && p.behindBy > 0 ? (p.saved + p.behindBy) / p.goal.target : null;
  return html`<${Glass}>
    <button class="goal-head" onClick=${onOpen} aria-label=${`${p.goal.name}, ${shekel(p.saved)} מתוך ${shekel(p.goal.target)}. לפרטים`}>
      <div class="row"><span class="ins-icon" aria-hidden="true"><${Icon} name="savings" size=${22} color="var(--accent)" /></span>
        <div class="grow1"><b class="ellipsis">${p.goal.name}</b><div class="small num">${shekel(p.saved)} מתוך ${shekel(p.goal.target)}</div></div>
        <b class="amount num">${Math.round(p.fraction * 100)}%</b></div>
      <${Progress} value=${p.fraction} color=${p.status === 'behind' ? 'var(--warn)' : 'var(--good)'} marker=${expected > 0.01 ? expected : null} />
      <div class="small" style=${`color:${TONE[tone]}`}>${line}</div></button>
    ${p.status !== 'done' && html`<button class="secondary-btn accent wide" onClick=${onDeposit}>הפקדה</button>`}
  </${Glass}>`;
}

function NewSavingForm({ now, onSave }) {
  const [name, setName] = useState(''); const [target, setTarget] = useState(''); const [saved, setSaved] = useState(''); const [months, setMonths] = useState(12);
  const t = num(target) > 0 ? num(target) : null; const s0 = Math.max(0, num(saved) || 0);
  const deadline = months > 0 ? D.addMonths(D.startOfDay(now), months) : null;
  return html`<div class="form"><h1>יעד חיסכון חדש</h1>
    <label class="lbl">למה חוסכים?<input class="field" value=${name} placeholder="חופשה ביוון" onInput=${(e) => setName(e.target.value)} /></label>
    <div class="two"><label class="lbl">סכום היעד (₪)<input class="field" inputmode="numeric" value=${target} onInput=${(e) => setTarget(e.target.value)} /></label>
      <label class="lbl">כבר יש (₪)<input class="field" inputmode="numeric" value=${saved} onInput=${(e) => setSaved(e.target.value)} /></label></div>
    <h2 class="sub">עד מתי?</h2>
    <${Segmented} options=${[[3, '3 חודשים'], [6, 'חצי שנה'], [12, 'שנה'], [24, 'שנתיים'], [0, 'בלי']]} value=${months} onChange=${setMonths} label="עד מתי" />
    ${t && html`<b>${deadline ? `כדי להגיע ב${D.monthLabel(deadline)}: ${shekel(D.monthlyNeeded(t, s0, months))} בחודש` : 'בלי מועד: נראה לכם כמה זמן ייקח לפי הקצב שתפקידו'}</b>`}
    <button class="primary" disabled=${!name.trim() || !t} onClick=${() => onSave({ name: name.trim(), target: t, deadline: deadline ? D.toEpochDay(deadline) : null, createdAt: now.getTime(), isDemo: false }, s0)}>שמירת היעד</button>
  </div>`;
}

function DepositForm({ goal, p, onSave }) {
  const [withdraw, setWithdraw] = useState(false); const [amount, setAmount] = useState(p.perMonth ? String(Math.round(p.perMonth)) : ''); const [record, setRecord] = useState(true);
  const a = num(amount) > 0 ? num(amount) : null;
  return html`<div class="form"><h1>${goal.name}</h1><div class="small">${shekel(p.saved)} מתוך ${shekel(goal.target)}</div>
    <${Segmented} options=${[[false, 'הפקדה'], [true, 'משיכה']]} value=${withdraw} onChange=${setWithdraw} label="סוג" />
    <label class="lbl">סכום (₪)<input class="field" inputmode="numeric" value=${amount} onInput=${(e) => setAmount(e.target.value)} /></label>
    ${!withdraw && p.perMonth && html`<div class="small">ההפקדה החודשית לפי התוכנית: ${shekel(p.perMonth)}</div>`}
    <label class="check-row"><input type="checkbox" checked=${record} onChange=${(e) => setRecord(e.target.checked)} />
      <div><div>לרשום גם בתנועות</div><div class="small">${withdraw ? 'תירשם הכנסה (הכסף חוזר לחשבון)' : 'תירשם הוצאה בקטגוריית חיסכון והשקעות'}</div></div></label>
    <button class="primary" disabled=${!a} onClick=${() => onSave(withdraw ? -a : a, record)}>${a ? (withdraw ? `משיכה של ${shekel(a)}` : `הפקדה של ${shekel(a)}`) : 'הזינו סכום'}</button>
  </div>`;
}

function SavingDetails({ goal, deposits, now, onDeposit, onDeleteDeposit, onDeleteGoal }) {
  const p = D.savingsProgress(goal, deposits, now); const [line, tone] = D.savingsStatusLine(p); const [confirm, setConfirm] = useState(false);
  return html`<div class="form"><h1>${goal.name}</h1>
    <div class="row-base"><b class="display-sm num">${shekel(p.saved)}</b><span class="secondary">מתוך ${shekel(goal.target)}</span></div>
    <${Progress} value=${p.fraction} color="var(--good)" height=${10} />
    <div class="small" style=${`color:${TONE[tone]}`}>${line}</div>
    ${p.recentMonthly > 0 && p.status !== 'noDeadline' && html`<div class="small">בשלושת החודשים האחרונים: ${shekel(p.recentMonthly)} בחודש בממוצע</div>`}
    ${p.status !== 'done' && html`<button class="primary" onClick=${onDeposit}>הפקדה</button>`}
    <h2>הפקדות</h2>
    ${!deposits.length && html`<${Empty}>עוד אין הפקדות.</${Empty}>`}
    <ul class="plain">${[...deposits].sort((a, b) => b.timestamp - a.timestamp).map((d) => html`<li class="row deposit">
      <span class="grow1">${D.dmy(new Date(d.timestamp))}</span>${d.txId != null && html`<span class="small">נרשם בתנועות</span>`}
      <span class=${'num ' + (d.amount < 0 ? 'bad' : 'good')}>${(d.amount < 0 ? '−' : '+') + shekel(d.amount)}</span>
      <button class="icon-btn" aria-label=${`מחיקת ההפקדה מ-${D.dmy(new Date(d.timestamp))}`} onClick=${() => onDeleteDeposit(d)}><${Icon} name="trash" color="var(--text3)" /></button></li>`)}</ul>
    <button class="secondary-btn bad" onClick=${() => (confirm ? onDeleteGoal() : setConfirm(true))}>${confirm ? 'לחצו שוב כדי למחוק את היעד' : 'מחיקת היעד'}</button>
    <div class="small">מחיקת היעד לא מוחקת תנועות שכבר נרשמו.</div>
  </div>`;
}

export function GoalForm({ data, now, onSave }) {
  const firstFree = data.goals.some((g) => g.category === D.TOTAL) ? D.EXPENSE_CATEGORIES.find((c) => !data.goals.some((g) => g.category === c)) || D.OTHER : D.TOTAL;
  const [category, setCat] = useState(firstFree); const [amount, setAmount] = useState('');
  const months = [1, 2, 3].map((i) => D.monthRange(D.addMonths(D.monthStart(now), -i)));
  const avg = months.map(([f, t]) => D.spentFor(category, data.transactions.filter((x) => x.timestamp >= f && x.timestamp < t))).reduce((a, b) => a + b, 0) / 3;
  const v = num(amount);
  return html`<div class="form"><h1>תקציב חדש</h1>
    <${CategoryGrid} categories=${[D.TOTAL, ...D.EXPENSE_CATEGORIES]} value=${category} onChange=${setCat} />
    <label class="lbl">סכום חודשי (₪)<input class="field" inputmode="numeric" value=${amount} onInput=${(e) => setAmount(e.target.value)} /></label>
    <div class="small">${avg > 0 ? `בשלושת החודשים האחרונים הוצאת כאן בממוצע ${shekel(avg)} בחודש.` : 'אין עדיין הוצאות בקטגוריה הזו בחודשים האחרונים.'}</div>
    ${data.goals.some((g) => g.category === category) && html`<div class="small warn">יש כבר תקציב לקטגוריה הזו. שמירה תעדכן אותו.</div>`}
    <button class="primary" disabled=${!(v > 0)} onClick=${() => onSave({ category, monthlyLimit: v })}>${v > 0 ? `שמור תקציב של ${shekel(v)} בחודש` : 'הזן סכום'}</button></div>`;
}

export function RecurringForm({ data, now, onSave }) {
  const [isIncome, setIncome] = useState(false); const [description, setDesc] = useState(''); const [amount, setAmount] = useState('');
  const [day, setDay] = useState(''); const [catOverride, setCat] = useState(null); const [error, setError] = useState(false);
  const classifier = useMemo(() => new D.Classifier(data.rules, data.transactions), [data.rules, data.transactions]);
  const category = isIncome ? D.INCOME : catOverride ?? classifier.classify(description);
  const save = () => { const a = num(amount), d = parseInt(day, 10);
    if (!description.trim() || !(a > 0) || !(d >= 1 && d <= 31)) return setError(true);
    onSave({ description: description.trim(), amount: a, dayOfMonth: d, isIncome, category, lastAppliedMonth: D.initialLastApplied(now), isDemo: false }); };
  return html`<div class="form"><h1>תנועה קבועה חדשה</h1>
    <${Segmented} options=${[[false, 'הוצאה'], [true, 'הכנסה']]} value=${isIncome} onChange=${setIncome} label="סוג" />
    <label class="lbl">תיאור<input class="field" value=${description} onInput=${(e) => setDesc(e.target.value)} /></label>
    <div class="two"><label class="lbl">סכום (₪)<input class="field" inputmode="decimal" value=${amount} onInput=${(e) => setAmount(e.target.value)} /></label>
      <label class="lbl">יום בחודש<input class="field" inputmode="numeric" value=${day} onInput=${(e) => setDay(e.target.value.replace(/\D/g, '').slice(0, 2))} /></label></div>
    ${!isIncome && html`<h2 class="sub">קטגוריה</h2><${CategoryGrid} categories=${D.EXPENSE_CATEGORIES} value=${category} onChange=${setCat} auto=${catOverride == null && !!description.trim()} />`}
    ${error && html`<div class="small bad" role="alert">מלא תיאור, סכום ויום בין 1 ל-31.</div>`}
    <button class="primary" onClick=${save}>הוסף תנועה קבועה</button></div>`;
}

// ---------------- Settings ----------------
export function Settings({ data, store, snack, installed, now, startTour }) {
  const s = data.settings; const [confirm, setConfirm] = useState(false); const file = useRef();
  const toggleNotif = async (on) => {
    if (on && 'Notification' in window && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch (e) { /* ignore */ } }
    store.setSettings({ notifications: on });
  };
  const notifNote = !('Notification' in window) ? (installed ? 'ההתראות יוצגו בתוך האפליקציה, כשפותחים אותה.' : 'באייפון ההתראות מוצגות בתוך האפליקציה, כשפותחים אותה.')
    : 'ב-80%, בחריגה, וכשהקצב צפוי לחרוג. מוצגות כשפותחים את האפליקציה.';
  const hour = (h) => String(h).padStart(2, '0') + ':00';
  const last = s.lastBackupAt ? D.dmy(new Date(s.lastBackupAt)) : null;
  return html`<div class="form"><h1>הגדרות</h1>
    <div class="glass group"><h2 class="sub">מראה</h2>
      <${Segmented} options=${[[0, 'לפי המכשיר'], [1, 'בהיר'], [2, 'כהה']]} value=${s.theme} onChange=${(v) => store.setSettings({ theme: v })} label="מראה" /></div>
    <div class="glass group"><h2 class="sub">התראות</h2>
      <label class="switch-row"><div><div>התראות תקציב</div><div class="small">${notifNote}</div></div>
        <input type="checkbox" role="switch" class="switch" checked=${s.notifications} onChange=${(e) => toggleNotif(e.target.checked)} /></label>
      ${s.notifications && 'Notification' in window && html`<div class="small">שעות שקט: התראות מערכת בשעות האלה לא יישלחו</div>
        <div class="row spread"><span class="stepper">מ-<button class="icon-btn" aria-label="שעת התחלה מוקדמת יותר" onClick=${() => store.setSettings({ quietStart: (s.quietStart + 23) % 24 })}><${Icon} name="minus" /></button><b class="num">${hour(s.quietStart)}</b><button class="icon-btn" aria-label="שעת התחלה מאוחרת יותר" onClick=${() => store.setSettings({ quietStart: (s.quietStart + 1) % 24 })}><${Icon} name="plus" /></button></span>
          <span class="stepper">עד<button class="icon-btn" aria-label="שעת סיום מוקדמת יותר" onClick=${() => store.setSettings({ quietEnd: (s.quietEnd + 23) % 24 })}><${Icon} name="minus" /></button><b class="num">${hour(s.quietEnd)}</b><button class="icon-btn" aria-label="שעת סיום מאוחרת יותר" onClick=${() => store.setSettings({ quietEnd: (s.quietEnd + 1) % 24 })}><${Icon} name="plus" /></button></span></div>`}
    </div>
    <div class="glass group"><h2 class="sub">גיבוי</h2>
      <label class="switch-row"><div><div>תזכורת גיבוי חודשית</div><div class="small">בפתיחה הראשונה של כל חודש תופיע הצעה לשלוח גיבוי, למשל לקבוצת ווצאפ.</div></div>
        <input type="checkbox" role="switch" class="switch" checked=${s.backupReminder} onChange=${(e) => store.setSettings({ backupReminder: e.target.checked })} /></label>
      <button class="secondary-btn" onClick=${async () => { if (await shareBackup(store, now)) snack('הגיבוי מוכן'); }}>שליחת גיבוי עכשיו</button>
      <div class="small">${last ? `גיבוי אחרון: ${last}` : 'עוד לא נשלח גיבוי מהמכשיר הזה.'}</div>
      <div class="small">הגיבוי כולל את כל ההיסטוריה: תנועות, הערות ותגיות, תקציבים, קבועות, יעדי חיסכון והקטגוריות שנלמדו. הקובץ לא מוצפן, אז שלחו אותו רק למקום שרק אתם רואים.</div>
    </div>
    <div class="glass group"><h2 class="sub">ייצוא ושחזור</h2>
      <div class="two"><button class="secondary-btn" onClick=${() => download('cashview.csv', D.toCsv(data.transactions), 'text/csv')}>ייצוא ל-CSV</button>
        <button class="secondary-btn" onClick=${() => shareFile('cashview.csv', D.toCsv(data.transactions), 'text/csv')}>שיתוף CSV</button></div>
      <div class="two"><button class="secondary-btn" onClick=${() => { download(D.backupFileName(now), store.backupJson(), 'application/json'); store.markBackedUp(); }}>גיבוי לקובץ</button>
        <button class="secondary-btn" onClick=${() => file.current.click()}>שחזור מגיבוי</button></div>
      <input ref=${file} type="file" accept="application/json,.json" hidden onChange=${async (e) => { const f = e.target.files[0]; if (!f) return;
        try { store.restoreJson(await f.text()); snack('הנתונים שוחזרו מהגיבוי'); } catch (err) { snack('לא הצלחתי לקרוא את קובץ הגיבוי'); } e.target.value = ''; }} />
      <div class="small">שחזור מחליף את כל הנתונים הקיימים בנתונים מהקובץ. אפשר לשחזר גם גיבוי מאפליקציית האנדרואיד, ולהפך.</div>
      <div class="small">הנתונים נשמרים רק בדפדפן של הטלפון הזה. אם מוחקים את האתר ממסך הבית או את נתוני Safari, הם נמחקים איתו.</div>
    </div>
    <div class="glass group"><h2 class="sub">נתוני דמו</h2>
      <div class="two"><button class="secondary-btn" onClick=${() => { store.loadDemo(); snack('נתוני הדמו נטענו'); }}>טען נתוני דמו</button><button class="secondary-btn" onClick=${() => { store.clearDemo(); snack('נתוני הדמו נמחקו'); }}>נקה נתוני דמו</button></div>
      <div class="small">הניקוי מוחק רק את נתוני הדמו. מה שהזנת בעצמך נשאר.</div></div>
    <div class="glass group"><h2 class="sub">מחיקה</h2>
      <button class="secondary-btn bad" onClick=${() => { if (confirm) { store.deleteAll(); setConfirm(false); snack('כל הנתונים נמחקו'); } else setConfirm(true); }}>${confirm ? 'לחץ שוב כדי למחוק הכול לצמיתות' : 'מחיקת כל הנתונים'}</button></div>
    <div class="glass group"><h2 class="sub">עזרה</h2>
      <button class="secondary-btn" onClick=${startTour}>סיור באפליקציה</button></div>
    <div class="glass group"><h2 class="sub">אודות</h2>
      <a class="link" href="accessibility.html">הצהרת נגישות ופרטיות</a>
      <a class="link" href="LICENSE.txt">רישיון ופרטים משפטיים</a>
    </div>
    <p class="small">גרסה 1.6.5</p>
    <p class="small">CashView שומרת הכול רק בטלפון שלך. אין שרת, אין חשבון ואין פרסומות.</p>
  </div>`;
}
