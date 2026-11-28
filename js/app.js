// CashView web app entry point.
import { render } from '../vendor/htm-preact.js';
import * as D from './domain.js';
import { Store } from './store.js';
import { html, useState, useEffect, Icon, Sheet, setDark } from './ui.js';
import { Home, AddForm, EditForm, Transactions, Plan, Settings, shareBackup } from './screens.js';
import { Stats } from './stats.js';
import { Tour } from './tour.js';

// ?now=2026-11-20T19:30 pins the clock (used for screenshots and tests).
const fixedNow = new URLSearchParams(location.search).get('now');
const clock = () => (fixedNow ? new Date(fixedNow) : new Date());
const store = new Store(clock);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const darkQuery = matchMedia('(prefers-color-scheme: dark)');

const TABS = [['home', 'בית', 'home'], ['transactions', 'תנועות', 'list'], ['stats', 'סטטיסטיקה', 'chart'], ['plan', 'תכנון', 'calendar']];

function inQuiet(now, start, end) { const h = now.getHours(); return start > end ? h >= start || h < end : h >= start && h < end; }

/** A system notification while the app is open, where the browser allows it (not Safari on iPhone outside the home screen). */
async function systemNotify(alert, settings) {
  if (!settings.notifications || !('Notification' in window) || Notification.permission !== 'granted' || inQuiet(clock(), settings.quietStart, settings.quietEnd)) return;
  try { const reg = await navigator.serviceWorker?.ready; await reg.showNotification(alert.title, { body: alert.text, icon: 'icons/icon-192.png', tag: alert.key, lang: 'he', dir: 'rtl' }); }
  catch (e) { /* not supported here */ }
}

function applyTheme(theme, systemDark) {
  const dark = theme === 2 || (theme === 0 && systemDark);
  setDark(dark);
  const root = document.documentElement;
  if (theme === 0) root.removeAttribute('data-theme'); else root.setAttribute('data-theme', dark ? 'dark' : 'light');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1B1517' : '#FBF3EC');
}

function App() {
  const [data, setData] = useState(store.state);
  const [now, setNow] = useState(clock());
  const [systemDark, setSystemDark] = useState(darkQuery.matches);
  const [route, setRoute] = useState({ tab: 'home', category: null, planTab: 'budgets' });
  const [sheet, setSheet] = useState(null); // {type:'add'|'edit'|'settings', tx}
  const [snackbar, setSnackbar] = useState(null);
  const [banner, setBanner] = useState(null);
  const [backupBanner, setBackupBanner] = useState(false);
  const [tour, setTour] = useState(!store.state.settings.tourDone);
  const [hint, setHint] = useState(isIOS && !standalone() && !store.state.settings.installHintDismissed);
  applyTheme(data.settings.theme, systemDark);

  const snack = (message, action, onAction) => setSnackbar({ message, action, onAction, id: Math.random() });
  const notify = (alerts) => { if (!alerts?.length) return; setBanner(alerts[alerts.length - 1]); alerts.forEach((a) => systemNotify(a, store.state.settings)); };

  useEffect(() => {
    const unsub = store.subscribe(setData);
    notify(store.start());
    setBackupBanner(store.backupDue());
    if (store.saveFailed) snack('לא הצלחתי לשמור. ייתכן שהאחסון בדפדפן מלא או חסום.');
    const tick = () => { setNow(clock()); if (store.applyRecurring()) notify(store.dueAlerts()); setBackupBanner(store.backupDue()); };
    const id = setInterval(tick, 60000);
    const vis = () => document.visibilityState === 'visible' && tick();
    document.addEventListener('visibilitychange', vis);
    const dq = (e) => setSystemDark(e.matches); darkQuery.addEventListener?.('change', dq);
    return () => { unsub(); clearInterval(id); document.removeEventListener('visibilitychange', vis); darkQuery.removeEventListener?.('change', dq); };
  }, []);
  // Messages with an action (undo) stay long enough to be reached; banners stay until they are closed.
  useEffect(() => { if (!snackbar) return; const t = setTimeout(() => setSnackbar(null), snackbar.action ? 10000 : 6000); return () => clearTimeout(t); }, [snackbar]);
  useEffect(() => { window.scrollTo(0, 0); document.title = 'CashView · ' + TABS.find((t) => t[0] === route.tab)[1]; }, [route.tab]);

  const go = (tab, category = null, planTab = 'budgets') => setRoute({ tab, category, planTab });
  const deleteTx = (tx) => { store.deleteTx(tx); snack('התנועה נמחקה', 'ביטול', () => store.restoreTx(tx)); };
  const updateTx = (old, tx) => {
    notify(store.updateTx(tx));
    if (old.category !== tx.category && !tx.isIncome) {
      store.learnRule(tx.description, tx.category);
      snack('לסווג גם תנועות דומות?', 'כן', () => snack(`עודכנו ${store.recategorizeSimilar(tx.description, tx.category)} תנועות`));
    }
  };
  const openEdit = (tx) => setSheet({ type: 'edit', tx });
  const endTour = () => { setTour(false); store.setSettings({ tourDone: true }); };
  const startTour = () => { setSheet(null); setRoute({ tab: 'home', category: null, planTab: 'budgets' }); setTimeout(() => setTour(true), 50); };
  const dismissBackup = () => { store.setSettings({ reminderMonth: D.monthIndex(clock()) }); setBackupBanner(false); };

  const screen = {
    home: html`<${Home} data=${data} now=${now} go=${go} openAdd=${() => setSheet({ type: 'add' })} openSettings=${() => setSheet({ type: 'settings' })} openEdit=${openEdit} />`,
    transactions: html`<${Transactions} data=${data} now=${now} openEdit=${openEdit} onDelete=${deleteTx} />`,
    stats: html`<${Stats} data=${data} now=${now} initialCategory=${route.category} openEdit=${openEdit} />`,
    plan: html`<${Plan} data=${data} now=${now} store=${store} notify=${notify} snack=${snack} initialTab=${route.planTab} />`,
  }[route.tab];

  return html`
    ${hint && !tour && html`<div class="install-hint" role="region" aria-label="הוראות התקנה" inert=${!!sheet}><${Icon} name="phone" color="var(--accent)" />
      <span class="grow1">כדי שהנתונים יישמרו לאורך זמן, הוסיפו למסך הבית: <b>שיתוף</b> <${Icon} name="share" size=${16} /> ואז <b>הוספה למסך הבית</b>.</span>
      <button class="icon-btn" aria-label="סגירה" onClick=${() => { setHint(false); store.setSettings({ installHintDismissed: true }); }}><${Icon} name="x" /></button></div>`}
    <div inert=${!!sheet || tour}>${screen}</div>
    ${!tour && html`<div class="banners" inert=${!!sheet}>
      ${banner && html`<div class="banner" role="alert"><${Icon} name="warn" color=${banner.key.endsWith('100') ? 'var(--bad)' : 'var(--warn)'} />
        <div class="grow1"><b>${banner.title}</b><div class="small dark">${banner.text}</div></div><button class="link" onClick=${() => setBanner(null)}>סגור</button></div>`}
      ${!banner && backupBanner && html`<div class="banner" role="region" aria-label="תזכורת גיבוי"><${Icon} name="upload" color="var(--accent)" />
        <div class="grow1"><b>חודש חדש התחיל</b><div class="small dark">לשלוח גיבוי של הנתונים, למשל לקבוצת ווצאפ?</div></div>
        <button class="link" onClick=${async () => { if (await shareBackup(store, clock())) { setBackupBanner(false); snack('הגיבוי מוכן'); } }}>שליחה</button>
        <button class="link" onClick=${dismissBackup}>לא עכשיו</button></div>`}
    </div>`}
    <div class="bottom">
      ${snackbar && html`<div class="snackbar" role="status"><span class="grow1">${snackbar.message}</span>
        ${snackbar.action && html`<button onClick=${() => { const f = snackbar.onAction; setSnackbar(null); f?.(); }}>${snackbar.action}</button>`}</div>`}
      <nav class="navbar" aria-label="ניווט ראשי" inert=${!!sheet || tour}>
        ${TABS.slice(0, 2).map(([id, l, i]) => html`<${Tab} id=${id} label=${l} icon=${i} on=${route.tab === id} go=${go} />`)}
        <span class="nav-gap" />
        ${TABS.slice(2).map(([id, l, i]) => html`<${Tab} id=${id} label=${l} icon=${i} on=${route.tab === id} go=${go} />`)}
        <button class="fab" aria-label="הוספת תנועה" onClick=${() => setSheet({ type: 'add' })}><${Icon} name="plus" size=${30} color="#3B2F33" stroke=${2.4} /></button>
      </nav>
    </div>
    ${sheet?.type === 'add' && html`<${Sheet} title="תנועה חדשה" onClose=${() => setSheet(null)}><${AddForm} data=${data} now=${now}
      onLearn=${(d, c) => store.learnRule(d, c)} onSave=${(tx) => { setSheet(null); notify(store.addTx(tx)); snack('נשמר'); }} /></${Sheet}>`}
    ${sheet?.type === 'edit' && html`<${Sheet} title="עריכת תנועה" onClose=${() => setSheet(null)}><${EditForm} tx=${sheet.tx} onSave=${(tx) => { updateTx(sheet.tx, tx); setSheet(null); }} onDelete=${(tx) => { deleteTx(tx); setSheet(null); }} /></${Sheet}>`}
    ${tour && html`<${Tour} onClose=${endTour} standalone=${standalone()} />`}
    ${sheet?.type === 'settings' && html`<${Sheet} title="הגדרות" onClose=${() => setSheet(null)}><${Settings} data=${data} store=${store} snack=${snack} installed=${standalone()} now=${now} startTour=${startTour} /></${Sheet}>`}`;
}

const Tab = ({ id, label, icon, on, go }) => html`<button class=${'tab' + (on ? ' on' : '')} aria-current=${on ? 'page' : undefined} onClick=${() => go(id)}>
  <${Icon} name=${icon} size=${24} color=${on ? 'var(--accent)' : 'var(--text2)'} /><span>${label}</span></button>`;

render(html`<${App} />`, document.getElementById('app'));

if ('serviceWorker' in navigator && !fixedNow) navigator.serviceWorker.register('sw.js').catch(() => {});
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
