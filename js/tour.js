// First-run tour: highlights the real parts of the home screen one at a time, with skip and back.
// Shown once (also to existing users after the update); can be replayed from Settings.
import { html, useState, useEffect, useRef, Icon } from './ui.js';

export const STEPS = [
  { title: 'ברוכים הבאים ל-CashView', text: 'מעקב הוצאות והכנסות שנשמר רק בטלפון שלכם. אין שרת ואין חשבון. בסיור קצר נעבור על מה שחשוב. כרגע מוצגים נתוני דמו, ואפשר למחוק אותם בהגדרות.' },
  { sel: '[data-tour="balance"]', title: 'היתרה של החודש', text: 'כמה נכנס, כמה יצא, וכמה אפשר להוציא ביום עד סוף החודש בלי לחרוג.' },
  { sel: '[data-tour="quick"]', title: 'הוספה בשורה אחת', text: 'כותבים כמו בהודעה: "קפה ומאפה 32". הקטגוריה מזוהה לבד, ואם תתקנו אותה, האפליקציה תזכור. אפשר להוסיף #תגית, למשל #חופשה.' },
  { sel: '.fab', title: 'כפתור הפלוס', text: 'אותה הוספה מכל מסך באפליקציה.' },
  { sel: '[data-tour="budgets"]', title: 'תקציבים', text: 'מגדירים סכום חודשי לקטגוריה או לכל ההוצאות. מקבלים התראה ב-80%, בחריגה, וכשהקצב צפוי לחרוג.' },
  { sel: '[data-tour="chart"]', title: 'גרפים שאפשר לגעת בהם', text: 'גוררים את האצבע לצדדים על כל גרף כדי לראות את הסכום בכל יום. נגיעה נוספת מנקה את הבחירה.' },
  { sel: 'nav .tab:nth-of-type(2)', title: 'תנועות', text: 'כל התנועות עם חיפוש, גם בהערות ובתגיות. החלקה לצד מוחקת, ואפשר לבטל.' },
  { sel: 'nav .tab:nth-of-type(3)', title: 'סטטיסטיקה', text: 'שבוע, חודש או שנה, עם חצים לתקופות קודמות. השוואה הוגנת לאותה נקודה בתקופה הקודמת, ו"שווה לדעת" עם תובנות מהנתונים שלכם.' },
  { sel: 'nav .tab:nth-of-type(4)', title: 'תכנון', text: 'תקציבים, תנועות קבועות כמו שכר דירה ומשכורת שנרשמות לבד כל חודש, ויעדי חיסכון שאומרים כמה לשים בצד.' },
  { sel: '[data-tour="settings"]', title: 'הגדרות וגיבוי', text: 'מצב כהה, גיבוי ושחזור, מחיקת נתוני הדמו, והסיור הזה שוב. כדאי לשלוח גיבוי פעם בחודש, למשל לווצאפ.' },
  { web: true, title: 'חשוב באייפון', text: 'כדי ש-Safari לא ימחק את הנתונים, הוסיפו את האתר למסך הבית: שיתוף ← "הוספה למסך הבית", ופתחו מהאייקון.' },
];

export function Tour({ onClose, standalone }) {
  const steps = STEPS.filter((s) => !(s.web && standalone));
  const [i, setI] = useState(0); const [rect, setRect] = useState(null); const box = useRef();
  const step = steps[i], last = i === steps.length - 1;

  useEffect(() => {
    let el = step.sel ? document.querySelector(step.sel) : null;
    if (el) {
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      const measure = () => { const r = el.getBoundingClientRect(); setRect({ x: r.left - 6, y: r.top - 6, w: r.width + 12, h: r.height + 12 }); };
      measure(); const t = setTimeout(measure, 60);
      window.addEventListener('resize', measure);
      box.current?.focus({ preventScroll: true });
      return () => { clearTimeout(t); window.removeEventListener('resize', measure); };
    }
    setRect(null); box.current?.focus({ preventScroll: true });
  }, [i]);
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); else if (e.key === 'ArrowLeft' && !last) setI(i + 1); else if (e.key === 'ArrowRight' && i > 0) setI(i - 1); };
    document.addEventListener('keydown', k); document.body.classList.add('locked');
    return () => { document.removeEventListener('keydown', k); document.body.classList.remove('locked'); };
  }, [i]);

  // The bubble goes below the highlight when there is room, else above it; centered when nothing is highlighted.
  const vh = window.innerHeight;
  const below = rect && rect.y + rect.h + 220 < vh;
  const pos = !rect ? 'top:50%;transform:translateY(-50%)' : below ? `top:${rect.y + rect.h + 12}px` : `bottom:${vh - rect.y + 12}px`;
  return html`<div class="tour" role="dialog" aria-modal="true" aria-label="סיור באפליקציה">
    ${rect ? html`<div class="tour-hole" style=${`left:${rect.x}px;top:${rect.y}px;width:${rect.w}px;height:${rect.h}px`} />` : html`<div class="tour-dim" />`}
    <div class="tour-bubble" ref=${box} tabindex="-1" style=${pos} aria-live="polite">
      <div class="row"><b class="grow1">${step.title}</b><span class="small num">${i + 1}/${steps.length}</span></div>
      <p class="secondary dark">${step.text}</p>
      <div class="row tour-actions">
        ${!last && html`<button class="link" onClick=${onClose}>דלג</button>`}<span class="grow1" />
        ${i > 0 && html`<button class="secondary-btn" onClick=${() => setI(i - 1)}>הקודם</button>`}
        <button class="primary small-primary" onClick=${() => (last ? onClose() : setI(i + 1))}>${last ? 'סיום' : 'הבא'}</button>
      </div>
    </div>
  </div>`;
}
