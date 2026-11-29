// Shared UI components and interactive SVG charts (Preact + htm, no build step).
import { html, useState, useEffect, useRef, useLayoutEffect, useMemo } from '../vendor/htm-preact.js';
import { ICONS } from './icons.js';
import * as D from './domain.js';

export { html, useState, useEffect, useRef, useMemo };

// ---------- theme ----------
let dark = false;
/** Set by the app before each render: tiles and charts use it to pick colors. */
export const setDark = (v) => { dark = v; };
export const isDark = () => dark;

// ---------- formatting ----------
export const shekel = D.money;
/** Signed amount isolated left-to-right so the sign stays put inside Hebrew text. */
export const signed = (v, plus = false) => '⁦' + (Math.round(v) < 0 ? '-' : plus && Math.round(v) > 0 ? '+' : '') + shekel(v) + '⁩';
export const short = (v) => (Math.abs(v) >= 1e6 ? '₪' + +(v / 1e6).toFixed(1) + 'M' : Math.abs(v) >= 1000 ? '₪' + +(v / 1000).toFixed(1) + 'K' : shekel(v));
export const pct = (v) => Math.round(v * 100) + '%';
export const hhmm = (d) => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');

// ---------- category look (warm pastel) ----------
const N = ['#E6D9D3', '#6E5C57'];
export const STYLE = {
  'תחבורה': ['car', '#B4CBEA', '#3D5F8F'], 'אוכל בחוץ': ['coffee', '#F9B99A', '#A4502C'], 'מזון ומכולת': ['cart', '#BCDDB0', '#3F7A3C'],
  'חשבונות': ['bolt', '#F6D78A', '#8A6410'], 'דיור': ['home', '#F4AFC1', '#9A3E5E'], 'קניות': ['bag', '#D6BFEA', '#6A4A9E'],
  'בילויים': ['ticket', '#AEDBD0', '#2E7368'], 'בריאות': ['health', ...N], 'חינוך': ['school', ...N], 'מנויים': ['renew', ...N],
  'משפחה וילדים': ['baby', ...N], 'חיסכון והשקעות': ['savings', ...N], 'אחר': ['category', ...N],
  [D.INCOME]: ['income', '#B5E0BE', '#2F7A48'], [D.TOTAL]: ['wallet', '#F6C3B0', '#B4553A'], [D.OTHERS]: ['more', ...N],
};
export const look = (c) => STYLE[c] || STYLE['אחר'];
/** Tile background: the pastel itself on light, a soft tint of it on dark (as on Android). */
export const fill = (c) => (dark ? look(c)[1] + '38' : look(c)[1]);
/** Icon/text color on that background. */
export const ink = (c) => (dark ? look(c)[1] : look(c)[2]);
export const catLabel = (c) => (c === D.TOTAL ? 'כל ההוצאות' : c);
export const STATE = {
  ok: { label: 'בטווח', color: 'var(--good)', bg: 'var(--good-bg)', icon: 'check' },
  near: { label: 'מתקרב לגבול', color: 'var(--warn)', bg: 'var(--warn-bg)', icon: 'warn' },
  over: { label: 'חריגה', color: 'var(--bad)', bg: 'var(--bad-bg)', icon: 'error' },
};
export const TONE = { good: 'var(--good)', warn: 'var(--warn)', bad: 'var(--bad)', neutral: 'var(--text2)' };

// ---------- primitives ----------
export const Icon = ({ name, size = 22, color = 'currentColor', label, stroke = 1.8 }) => html`
  <svg class="icon" width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke=${color} stroke-width=${stroke}
    stroke-linecap="round" stroke-linejoin="round" role=${label ? 'img' : undefined} aria-label=${label} aria-hidden=${label ? undefined : 'true'}
    dangerouslySetInnerHTML=${{ __html: ICONS[name] || '' }} />`;

export const Tile = ({ category, size = 40 }) => html`<div class="tile" style=${`width:${size}px;height:${size}px;border-radius:${size * 0.325}px;background:${fill(category)}`}>
    <${Icon} name=${look(category)[0]} size=${size * 0.55} color=${ink(category)} /></div>`;

export const Glass = ({ children, class: cls = '', ...p }) => html`<section class=${'glass ' + cls} ...${p}>${children}</section>`;
/** A section that sits on the page, separated by a thin line (the Android 1.1+ look). */
export const Flat = ({ children, class: cls = '', ...p }) => html`<section class=${'flat ' + cls} ...${p}>${children}</section>`;

export const SectionTitle = ({ title, sub, action }) => html`
  <div class="section-title"><div class="grow1"><h2>${title}</h2>${sub && html`<div class="small">${sub}</div>`}</div>${action}</div>`;

export const LinkButton = ({ onClick, children }) => html`<button class="link" onClick=${onClick}>${children}</button>`;

export function Segmented({ options, value, onChange, label }) {
  return html`<div class="segmented" role="group" aria-label=${label}>
    ${options.map(([v, l]) => html`<button aria-pressed=${v === value} class=${v === value ? 'on' : ''} onClick=${() => onChange(v)}>${l}</button>`)}
  </div>`;
}

export const Pill = ({ state }) => { const s = STATE[state]; return html`
  <span class="pill" style=${`color:${s.color};background:${s.bg}`}><${Icon} name=${s.icon} size=${14} />${s.label}</span>`; };

export function Ring({ value, color, size = 58, stroke = 7, children }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, v = Math.max(0, Math.min(1, value));
  return html`<div class="ring" style=${`width:${size}px;height:${size}px`}>
    <svg width=${size} height=${size} aria-hidden="true"><circle cx=${size / 2} cy=${size / 2} r=${r} fill="none" stroke="var(--track)" stroke-width=${stroke} />
      <circle cx=${size / 2} cy=${size / 2} r=${r} fill="none" stroke=${color} stroke-width=${stroke} stroke-linecap="round"
        stroke-dasharray=${`${c * v} ${c}`} transform=${`rotate(-90 ${size / 2} ${size / 2})`} /></svg>
    <div class="ring-center">${children}</div></div>`;
}

/** Bar that fills from the start side (right in RTL). marker/ghost are fractions. */
export const Progress = ({ value, color, marker, ghost, height = 8 }) => html`
  <div class="progress" style=${`height:${height}px`}>
    ${ghost != null && html`<div class="fill" style=${`width:${Math.min(100, ghost * 100)}%;background:${color};opacity:.35`} />`}
    <div class="fill grow" style=${`width:${Math.min(100, Math.max(0, value) * 100)}%;background:${color}`} />
    ${marker != null && html`<div class="marker" style=${`inset-inline-start:${Math.min(100, marker * 100)}%`} />`}
  </div>`;

export function CategoryGrid({ categories, value, onChange, auto }) {
  return html`<div class="cat-grid" role="group" aria-label="קטגוריה">
    ${categories.map((c) => html`<button aria-pressed=${c === value} class=${'cat' + (c === value ? ' on' : '')} onClick=${() => onChange(c)}>
      <${Tile} category=${c} size=${38} /><span>${catLabel(c)}</span>${c === value && auto && html`<em>(זוהתה אוטומטית)</em>`}</button>`)}
  </div>`;
}

// The control the user last used. When a sheet opens, the page behind it becomes inert and the browser drops
// focus before our code runs, so the opener has to be remembered ahead of time (keyboard focus or a tap).
let lastControl = null;
const controlOf = (t) => (t instanceof Element ? t.closest('button, a[href], input, select, textarea, [tabindex="0"]') : null);
document.addEventListener('focusin', (e) => { const c = controlOf(e.target); if (c && !c.closest('.sheet-wrap')) lastControl = c; });
document.addEventListener('pointerdown', (e) => { const c = controlOf(e.target); if (c && !c.closest('.sheet-wrap')) lastControl = c; }, true);

export function Sheet({ onClose, children, title }) {
  const box = useRef();
  useEffect(() => {
    const opener = lastControl;                        // give focus back to where it came from
    const k = (e) => e.key === 'Escape' && onClose(); document.addEventListener('keydown', k);
    document.body.classList.add('locked');
    box.current?.focus({ preventScroll: true });       // screen readers start reading at the dialog
    // iPhone: the keyboard covers the page instead of shrinking it. Fit the sheet to the visible area above
    // the keyboard, so everything in it can still be scrolled to while typing.
    const vv = window.visualViewport;
    const fit = () => {
      const sheet = box.current, w = sheet?.parentElement; if (!w || !vv) return;
      w.style.height = vv.height + 'px'; w.style.top = vv.offsetTop + 'px';
      // Fallback for any browser where the sheet still ends up under the keyboard: add that much room at the bottom,
      // so everything can be scrolled above it.
      sheet.style.paddingBottom = '';
      const hidden = sheet.getBoundingClientRect().bottom - (vv.offsetTop + vv.height);
      if (hidden > 1) sheet.style.paddingBottom = `calc(${hidden}px + 24px)`;
    };
    const onFocus = (e) => { if (e.target.matches?.('input, textarea')) setTimeout(fit, 300); };
    box.current?.addEventListener('focusin', onFocus);
    vv?.addEventListener('resize', fit); vv?.addEventListener('scroll', fit); fit();
    return () => {
      vv?.removeEventListener('resize', fit); vv?.removeEventListener('scroll', fit); box.current?.removeEventListener('focusin', onFocus);
      document.removeEventListener('keydown', k);
      if (!document.querySelector('.sheet-wrap ~ .sheet-wrap, .sheet-wrap .sheet-wrap')) document.body.classList.remove('locked');
      // After the page behind the sheet is no longer inert (next tick), not before.
      setTimeout(() => {
        const target = opener && document.contains(opener) ? opener : document.querySelector('main');
        target?.focus({ preventScroll: true });
      }, 0);
    };
  }, []);
  return html`<div class="sheet-wrap" onClick=${(e) => e.target === e.currentTarget && onClose()}>
    <div class="sheet" ref=${box} tabindex="-1" role="dialog" aria-modal="true" aria-label=${title}>
      <div class="handle" /><button class="sheet-close" aria-label="סגירה" onClick=${onClose}><${Icon} name="x" /></button>${children}</div></div>`;
}

export const Empty = ({ children }) => html`<p class="empty">${children}</p>`;
export const NO_DATA = 'אין נתונים בתקופה הזו.';

export function TxRow({ tx, onClick, showDate }) {
  const d = new Date(tx.timestamp); const tags = D.tagList(tx);
  return html`<button class="tx-row" onClick=${onClick} disabled=${!onClick}>
    <${Tile} category=${tx.category} />
    <div class="grow1"><div class="row-title"><b class="ellipsis">${tx.description}</b>${tx.recurringId != null && html`<${Icon} name="repeat" size=${15} color="var(--text3)" label="תנועה קבועה" />`}${tx.note && html`<${Icon} name="note" size=${15} color="var(--text3)" label="יש הערה" />`}</div>
      <div class="small ellipsis">${tx.category} · ${showDate ? `${d.getDate()}.${d.getMonth() + 1} · ` : ''}${hhmm(d)}${tags.length ? html` · <span class="accent">${tags.map((t) => '#' + t).join(' ')}</span>` : ''}</div></div>
    <span class=${'num amount-sm' + (tx.isIncome ? ' good' : '')}>${tx.isIncome ? signed(tx.amount, true) : shekel(tx.amount)}</span>
  </button>`;
}

/** Caption above a chart, then the number it is pointing at. */
export const Readout = ({ caption, value, color, trailing, trailingColor }) => html`
  <div class="readout" aria-live="polite"><div class="small ellipsis">${caption}</div>
    <div class="row-base"><b class="amount readout-v num" style=${color ? `color:${color}` : ''}>${value}</b>
      ${trailing && html`<span class="small" style=${trailingColor ? `color:${trailingColor}` : ''}>${trailing}</span>`}</div></div>`;

export const Hint = () => html`<div class="small hint">גררו על הגרף כדי לראות סכום בכל נקודה</div>`;

export const Legend = ({ items }) => html`<div class="legend">${items.map(([c, l, dashed]) => html`
  <span>${dashed ? html`<i class="dash" style=${`border-color:${c}`} />` : html`<i style=${`background:${c}`} />`}${l}</span>`)}</div>`;

/** Data behind a chart, for screen readers. rows: [[label, value, value…], …] */
export const SrTable = ({ caption, head, rows }) => html`<div class="sr-only"><table><caption>${caption}</caption>
  ${head && html`<thead><tr>${head.map((h) => html`<th scope="col">${h}</th>`)}</tr></thead>`}
  <tbody>${rows.map((r) => html`<tr><th scope="row">${r[0]}</th>${r.slice(1).map((c) => html`<td>${c}</td>`)}</tr>`)}</tbody></table></div>`;

// ---------- charts ----------
function useWidth() {
  const ref = useRef(); const [w, setW] = useState(320);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(200, e.contentRect.width))); ro.observe(el); setW(el.clientWidth || 320);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

export function niceMax(v) {
  if (v <= 0) return 100;
  const mag = 10 ** Math.floor(Math.log10(v)), n = v / mag;
  return [1, 2, 2.5, 4, 5, 8, 10].find((s) => n <= s) * mag;
}

/** Rounded-top bar path (4px). */
const bar = (x, w, bottom, h) => { if (h <= 0.5) return ''; const r = Math.min(4, w / 2, h);
  return `M${x},${bottom}V${bottom - h + r}Q${x},${bottom - h} ${x + r},${bottom - h}H${x + w - r}Q${x + w},${bottom - h} ${x + w},${bottom - h + r}V${bottom}Z`; };

/**
 * Touch handling for charts, built to respond on the first touch (as in Android 1.2):
 * - the slot under the finger is selected on press, and follows the finger sideways;
 * - the first real movement decides: sideways locks the page (no scrolling until the finger lifts),
 *   mostly vertical hands the gesture to the page scroll and the previous selection comes back;
 * - a quick tap on the already-selected slot clears it.
 * Touch uses native touch events (a non-passive touchmove is the only way to stop the scroll on iPhone);
 * the mouse uses pointer events; arrow keys move the selection for keyboard users.
 */
function useScrub(count, selected, onSelect) {
  const st = useRef({}); st.current = { count, selected, onSelect };
  const g = useRef(null);
  const idx = (el, x) => { const r = el.getBoundingClientRect(), n = st.current.count; return Math.max(0, Math.min(n - 1, Math.floor(((x - r.left) / r.width) * n))); };
  const touch = useMemo(() => ({
    start(e) {
      const s = st.current; if (!s.count || e.touches.length > 1) { g.current = null; return; }
      const t = e.touches[0], i = idx(e.currentTarget, t.clientX);
      g.current = { before: s.selected, first: i, x: t.clientX, y: t.clientY, mode: null }; s.onSelect(i);
    },
    move(e) {
      const s = g.current; if (!s) return;
      const t = e.touches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
      if (!s.mode) {
        if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
        s.mode = Math.abs(dx) >= Math.abs(dy) * 0.7 ? 'x' : 'y';
        if (s.mode === 'y') { g.current = null; st.current.onSelect(s.before); return; } // the page scroll wins
      }
      if (e.cancelable) e.preventDefault();
      st.current.onSelect(idx(e.currentTarget, t.clientX));
    },
    end() { const s = g.current; g.current = null; if (s && !s.mode && s.before === s.first) st.current.onSelect(null); },
    cancel() { const s = g.current; g.current = null; if (s && s.mode !== 'x') st.current.onSelect(s.before); },
  }), []);
  const mouse = (f) => (e) => { if (e.pointerType === 'touch') return; f(e); };
  return {
    touch,
    onPointerDown: mouse((e) => { if (e.button > 0 || !count) return; const i = idx(e.currentTarget, e.clientX); g.current = { before: selected, first: i, moved: false, x: e.clientX }; onSelect(i); }),
    onPointerMove: mouse((e) => { const s = g.current; if (!s) return; if (Math.abs(e.clientX - s.x) > 4) s.moved = true; if (s.moved) onSelect(idx(e.currentTarget, e.clientX)); }),
    onPointerUp: mouse(() => { const s = g.current; g.current = null; if (s && !s.moved && s.before === s.first) onSelect(null); }),
    onPointerLeave: mouse(() => { g.current = null; }),
    onKeyDown: (e) => {
      if (!count) return;
      const cur = selected ?? (e.key === 'ArrowLeft' ? count : -1);
      const next = { ArrowRight: cur + 1, ArrowLeft: cur - 1, Home: 0, End: count - 1, Escape: null }[e.key];
      if (next === undefined) return;
      e.preventDefault(); onSelect(next == null ? null : Math.max(0, Math.min(count - 1, next)));
    },
  };
}

/** Wraps an interactive chart: a focusable slider for keyboard and screen readers, the drawing itself hidden from them. */
function ChartBox({ refEl, label, valueText, count, selected, handlers, children }) {
  useEffect(() => {
    const el = refEl.current, t = handlers.touch; if (!el) return;
    el.addEventListener('touchstart', t.start, { passive: true }); el.addEventListener('touchmove', t.move, { passive: false });
    el.addEventListener('touchend', t.end); el.addEventListener('touchcancel', t.cancel);
    return () => { el.removeEventListener('touchstart', t.start); el.removeEventListener('touchmove', t.move); el.removeEventListener('touchend', t.end); el.removeEventListener('touchcancel', t.cancel); };
  }, []);
  return html`
  <div ref=${refEl} class="chart" tabindex="0" role="slider" aria-label=${label} aria-valuemin="0" aria-valuemax=${Math.max(0, count - 1)}
    aria-valuenow=${selected ?? undefined} aria-valuetext=${valueText} onKeyDown=${handlers.onKeyDown}>${children}</div>`;
}

/** Single-series bars (per day or per month). The selected bar is solid, the rest fade; a dashed line marks the average. */
export function ScrubBars({ values, labels, longLabels, selected, onSelect, color = 'var(--expense-bar)', average, today, height = 170, description }) {
  const [ref, w] = useWidth(); const h = height, bottom = h - 18, top = 14, n = values.length;
  const max = niceMax(Math.max(0, ...values, average || 0));
  const slot = w / Math.max(1, n), gap = Math.max(1, Math.min(6, slot * 0.22)), bw = Math.min(22, slot - gap);
  const every = n > 20 ? 5 : n > 12 ? 2 : 1;
  const hd = useScrub(n, selected, onSelect);
  const vt = selected != null ? `${(longLabels || labels)[selected]}: ${shekel(values[selected])}` : 'לבחירה: חיצים ימינה ושמאלה';
  const avgY = average > 0 ? bottom - (average / max) * (bottom - top) : null;
  return html`<${ChartBox} refEl=${ref} label=${description} valueText=${vt} count=${n} selected=${selected} handlers=${hd}>
    <${SrTable} caption=${description} head=${['', 'סכום']} rows=${values.map((v, i) => [(longLabels || labels)[i], shekel(v)])} />
    <svg width=${w} height=${h} dir="ltr" aria-hidden="true" class="scrub" onPointerDown=${hd.onPointerDown} onPointerMove=${hd.onPointerMove} onPointerUp=${hd.onPointerUp} onPointerLeave=${hd.onPointerLeave}>
      <line x1="0" x2=${w} y1=${bottom} y2=${bottom} class="gridline" />
      ${values.map((v, i) => { const x = i * slot + (slot - bw) / 2, on = selected == null || selected === i;
        const c = selected === i || (i === today && selected == null) ? 'var(--accent)' : color;
        const show = i === selected || (selected == null && ((n - 1 - i) % every === 0 || i === 0));
        return html`<path d=${bar(x, bw, bottom, (v / max) * (bottom - top))} fill=${c} fill-opacity=${on ? 1 : 0.45} />
          ${show && html`<text x=${Math.max(8, Math.min(w - 8, x + bw / 2))} y=${h - 3} text-anchor="middle" class=${'axis' + (i === selected ? ' strong' : '')}>${labels[i]}</text>`}`; })}
      ${avgY != null && html`<line x1="0" x2=${w} y1=${avgY} y2=${avgY} class="avgline" />
        <text x=${w} y=${Math.max(10, avgY - 3)} text-anchor="end" class="axis tiny">ממוצע ${short(average)}</text>`}
      ${selected != null && values[selected] != null && html`<text x=${Math.max(18, Math.min(w - 18, selected * slot + slot / 2))} y=${Math.max(11, bottom - (values[selected] / max) * (bottom - top) - 4)} text-anchor="middle" class="axis strong">${short(values[selected])}</text>`}
    </svg></${ChartBox}>`;
}

/** Cumulative pace: this period (solid, filled) vs the previous one (dashed) and an optional budget line. */
export function ScrubPace({ current, previous, length, selected, onSelect, budget, endLabel, dayLabel }) {
  const [ref, w] = useWidth(); const h = 190, bottom = h - 4, top = 16;
  const span = Math.max(1, length, previous.length);
  const max = niceMax(Math.max(0, ...current, ...previous, budget || 0) * 1.05);
  const step = w / Math.max(1, span - 1);
  const pt = (i, v) => [i * step, bottom - (v / max) * (bottom - top)];
  const path = (l) => l.map((v, i) => (i ? 'L' : 'M') + pt(i, v).map((x) => x.toFixed(1)).join(',')).join('');
  const reach = Math.max(current.length, previous.length);
  const hd = useScrub(span, selected, (i) => onSelect(i == null ? null : Math.min(i, reach - 1)));
  const end = current.length ? pt(current.length - 1, current[current.length - 1]) : null;
  const vt = selected != null ? `${dayLabel(selected)}: ${current[selected] != null ? shekel(current[selected]) : '—'}${previous[selected] != null ? `, בתקופה הקודמת ${shekel(previous[selected])}` : ''}` : 'לבחירה: חיצים ימינה ושמאלה';
  const by = budget > 0 ? pt(0, budget)[1] : null;
  return html`<${ChartBox} refEl=${ref} label="קצב מצטבר מול התקופה הקודמת" valueText=${vt} count=${span} selected=${selected} handlers=${hd}>
    <svg width=${w} height=${h} dir="ltr" aria-hidden="true" class="scrub" onPointerDown=${hd.onPointerDown} onPointerMove=${hd.onPointerMove} onPointerUp=${hd.onPointerUp} onPointerLeave=${hd.onPointerLeave}>
      <defs><linearGradient id="cumfill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".2" /><stop offset="1" stop-color="var(--accent)" stop-opacity="0" /></linearGradient></defs>
      ${[1, 2, 3].map((k) => { const y = bottom - ((bottom - top) * k) / 3; return html`<line x1="0" x2=${w} y1=${y} y2=${y} class="gridline" />`; })}
      ${by != null && html`<line x1="0" x2=${w} y1=${by} y2=${by} class="budgetline" /><text x="0" y=${Math.max(10, by - 3)} class="axis tiny bad-fill">תקציב ${short(budget)}</text>`}
      ${previous.length > 0 && html`<path d=${path(previous)} fill="none" stroke="var(--text3)" stroke-width="1.8" stroke-dasharray="6 5" />`}
      ${end && html`<path d=${path(current) + `L${end[0]},${bottom}L0,${bottom}Z`} fill="url(#cumfill)" />
        <path d=${path(current)} fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
        ${selected == null && html`<circle cx=${end[0]} cy=${end[1]} r="6" fill="var(--bg)" /><circle cx=${end[0]} cy=${end[1]} r="4" fill="var(--accent)" />
          ${endLabel && html`<text x=${Math.min(w - 26, Math.max(26, end[0]))} y=${Math.max(12, end[1] - 10)} text-anchor="middle" class="axis strong">${endLabel}</text>`}`}`}
      ${selected != null && html`<line x1=${selected * step} x2=${selected * step} y1=${top - 8} y2=${bottom} class="cursor" />
        ${previous[selected] != null && html`<circle cx=${selected * step} cy=${pt(selected, previous[selected])[1]} r="5" fill="var(--bg)" /><circle cx=${selected * step} cy=${pt(selected, previous[selected])[1]} r="3.5" fill="var(--text3)" />`}
        ${current[selected] != null && html`<circle cx=${selected * step} cy=${pt(selected, current[selected])[1]} r="6" fill="var(--bg)" /><circle cx=${selected * step} cy=${pt(selected, current[selected])[1]} r="4.5" fill="var(--accent)" />`}`}
    </svg></${ChartBox}>`;
}

/** Income vs expenses per month, with the net under each month. months: [{name, long, income, expenses}] */
export function CashFlowChart({ months, selected, onSelect }) {
  const [ref, w] = useWidth(); const h = 200, bottom = h - 36, top = 6, n = months.length;
  const max = niceMax(Math.max(0, ...months.map((x) => Math.max(x.income, x.expenses))));
  const slot = w / Math.max(1, n), gap = 3, bw = Math.min(16, (slot * 0.62 - gap) / 2);
  const hd = useScrub(n, selected, onSelect);
  const vt = selected != null ? `${months[selected].long}: הכנסות ${shekel(months[selected].income)}, הוצאות ${shekel(months[selected].expenses)}` : 'לבחירה: חיצים ימינה ושמאלה';
  return html`<${ChartBox} refEl=${ref} label="הכנסות מול הוצאות בחודשים האחרונים" valueText=${vt} count=${n} selected=${selected} handlers=${hd}>
    <${SrTable} caption="הכנסות מול הוצאות לפי חודש" head=${['חודש', 'הכנסות', 'הוצאות']} rows=${months.map((x) => [x.long, shekel(x.income), shekel(x.expenses)])} />
    <svg width=${w} height=${h} dir="ltr" aria-hidden="true" class="scrub" onPointerDown=${hd.onPointerDown} onPointerMove=${hd.onPointerMove} onPointerUp=${hd.onPointerUp} onPointerLeave=${hd.onPointerLeave}>
      <line x1="0" x2=${w} y1=${bottom} y2=${bottom} class="gridline" />
      ${months.map((x, i) => { const cx = i * slot + slot / 2, dim = selected != null && selected !== i, net = x.income - x.expenses; return html`
        ${selected === i && html`<rect x=${i * slot + 2} y="0" width=${slot - 4} height=${h} rx="10" fill="var(--track)" />`}
        <path d=${bar(cx - gap / 2 - bw, bw, bottom, (x.income / max) * (bottom - top))} fill="var(--income-bar)" fill-opacity=${dim ? 0.4 : 1} />
        <path d=${bar(cx + gap / 2, bw, bottom, (x.expenses / max) * (bottom - top))} fill="var(--expense-bar)" fill-opacity=${dim ? 0.4 : 1} />
        <text x=${cx} y=${bottom + 14} text-anchor="middle" class=${'axis' + (selected === i ? ' strong' : '')}>${x.name}</text>
        <text x=${cx} y=${bottom + 29} text-anchor="middle" class=${'axis tiny ' + (net >= 0 ? 'good-fill' : 'bad-fill')}>${(net >= 0 ? '+' : '−') + short(Math.abs(net))}</text>`; })}
    </svg></${ChartBox}>`;
}

/** One horizontal bar split by category share, drawn right to left. Tap a segment to select it. */
export function ShareStrip({ shares, selected, onSelect }) {
  const total = shares.reduce((a, s) => a + s.amount, 0); if (!(total > 0)) return null;
  let acc = 0;
  return html`<div class="strip" role="group" aria-label="חלוקה לפי קטגוריה">${shares.map((s, i) => {
    const wpct = (s.amount / total) * 100; acc += wpct;
    return html`<button class=${'seg' + (selected === i ? ' on' : '')} style=${`width:${wpct}%;background:${s.color};opacity:${selected == null || selected === i ? 1 : 0.35}`}
      aria-pressed=${selected === i} aria-label=${`${s.category}, ${pct(s.amount / total)}`} onClick=${() => onSelect(selected === i ? null : i)} />`; })}</div>`;
}

export function Heatmap({ heat, selected, onSelect }) {
  const [ref, w] = useWidth(); const labelW = 24, bottomH = 18, h = 200, cw = (w - labelW) / 6, ch = (h - bottomH) / 7;
  const max = Math.max(1, ...heat.flat());
  return html`<div ref=${ref}><${SrTable} caption="סכום לפי יום בשבוע ובלוק של ארבע שעות" head=${['יום', '00–04', '04–08', '08–12', '12–16', '16–20', '20–24']}
      rows=${heat.map((row, d) => [D.WEEKDAYS[d], ...row.map((v) => shekel(v))])} />
    <svg width=${w} height=${h} dir="ltr" aria-hidden="true">
    ${heat.map((row, d) => html`${row.map((v, b) => html`<rect x=${b * cw + 1.5} y=${d * ch + 1.5} width=${cw - 3} height=${ch - 3} rx="5"
        fill=${v > 0 ? 'var(--heat)' : 'var(--track)'} fill-opacity=${v > 0 ? 0.12 + 0.88 * (v / max) : 1}
        stroke=${selected && selected[0] === d && selected[1] === b ? 'var(--text)' : 'none'} stroke-width="2"
        onPointerDown=${() => onSelect(selected && selected[0] === d && selected[1] === b ? null : [d, b])} style="cursor:pointer" />`)}
      <text x=${w - labelW / 2} y=${d * ch + ch / 2 + 4} text-anchor="middle" class="axis">${D.WEEKDAYS_SHORT[d]}</text>`)}
    ${[0, 1, 2, 3, 4, 5].map((b) => html`<text x=${b * cw + cw / 2} y=${h - 4} text-anchor="middle" class="axis">${String(b * 4).padStart(2, '0')}</text>`)}
  </svg></div>`;
}

export const HeatLegend = () => html`<div class="heat-legend small" aria-hidden="true">פחות ${[0.12, 0.35, 0.6, 0.8, 1].map((o) => html`<i style=${`opacity:${o}`} />`)} יותר</div>`;

export function ShareRow({ share, onClick, trailing }) {
  return html`<button class="share-row" onClick=${onClick} disabled=${!onClick}>
    <div class="row"><${Tile} category=${share.category} /><b class="grow1 ellipsis">${share.category}</b>${trailing}
      <span class="small num">${pct(share.pct)}</span><span class="num">${shekel(share.amount)}</span></div>
    <div class="indent"><${Progress} value=${share.pct} color=${ink(share.category) + '8C'} height=${6} /></div>
  </button>`;
}
