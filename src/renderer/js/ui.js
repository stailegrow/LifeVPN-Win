// Базовые элементы интерфейса: перенос Glass.swift, Components.swift и
// HUDControls.swift мак-версии 3.x.

import { html, useState, useEffect, useLayoutEffect, useRef, createContext, useContext } from '../vendor/preact-htm.js';
import { Icon } from './icons.js';
import { s, ts, css } from './theme.js';

export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

// ---------------------------------------------------------------------------
// Типографика: роли шрифтов, как Typography.swift. В 3.x — обычный
// системный шрифт без скруглённых гарнитур; на Windows это Segoe UI.
// ---------------------------------------------------------------------------

const ROLE = {
  hero: { family: 'var(--sans)', weight: 700 },
  heading: { family: 'var(--sans)', weight: 600 },
  label: { family: 'var(--sans)', weight: 500 },
  body: { family: 'var(--sans)', weight: 400 },
  code: { family: 'var(--mono)', weight: 400 },
  heavy: { family: 'var(--sans)', weight: 800 },
  bold: { family: 'var(--sans)', weight: 700 }
};

/** Стиль шрифта роли. Кегль проходит через общий масштаб текста. */
export function font(role, size, extra = {}) {
  const r = ROLE[role];
  return { fontFamily: r.family, fontWeight: r.weight, fontSize: `${ts(size)}px`, ...extra };
}

export const px = (v) => `${v}px`;

// ---------------------------------------------------------------------------
// Стекло и карточки
// ---------------------------------------------------------------------------

/** Мелкая подпись раздела капсом с разрядкой — «МЕНЮ», «ПОДПИСКА». */
export function SectionLabel({ text, style }) {
  return html`<div class="section-label truncate" style=${{ fontSize: px(ts(9.5)), ...style }}>${text}</div>`;
}

/** Стеклянная карточка с необязательной подписью раздела сверху. */
export function Card({ title, children, style, class: className, fill }) {
  return html`
    <div class=${`card glass module-frame ${fill ? 'fill' : ''} ${className || ''}`} style=${style}>
      ${title && html`<${SectionLabel} text=${title} />`}
      ${children}
    </div>`;
}

// ---------------------------------------------------------------------------
// Кнопки
// ---------------------------------------------------------------------------

export function AccentButton({ children, onClick, disabled, title }) {
  return html`<button type="button" class="btn-accent" style=${font('heading', 12)} onClick=${onClick} disabled=${disabled} title=${title}>${children}</button>`;
}

export function OutlineButton({ children, onClick, disabled, title, busy }) {
  return html`
    <button type="button" class="btn-outline" style=${font('heading', 12)}
            onClick=${onClick} disabled=${disabled || busy} title=${title} aria-busy=${busy}>
      ${busy ? html`<span class="button-label">${children}</span><${Spinner} />` : children}
    </button>`;
}

export function DangerButton({ children, onClick }) {
  return html`<button type="button" class="btn-danger" style=${font('heading', 11)} onClick=${onClick}>${children}</button>`;
}

/** Круглая кнопка со значком — как CircleIconButton. */
export function CircleIconButton({ icon, onClick, title, size = 28 }) {
  const diameter = px(Math.round(s(size)));
  return html`
    <button type="button" class="circle-btn" style=${{ width: diameter, height: diameter }} onClick=${onClick} title=${title}>
      <${Icon} name=${icon} size=${13} />
    </button>`;
}

export function Spinner({ small }) {
  return html`<span class=${small ? 'spinner small' : 'spinner'} aria-hidden="true" />`;
}

// ---------------------------------------------------------------------------
// Переключатель — свой: системный крупнее всего остального в интерфейсе.
// ---------------------------------------------------------------------------

export function Toggle({ label, value, onChange }) {
  return html`
    <button type="button" class="toggle" role="switch" aria-checked=${Boolean(value)}
            onClick=${() => onChange(!value)} style=${font('body', 12)}>
      <span>${label}</span>
      <span class="toggle-track" aria-hidden="true"><span class="toggle-knob" /></span>
    </button>`;
}

// ---------------------------------------------------------------------------
// Переключатель разделов
// ---------------------------------------------------------------------------

export function Segmented({ value, options, onChange }) {
  return html`
    <div class="segmented">
      ${options.map((o) => html`
        <button key=${o.value} type="button" class="segment" style=${font('heading', 11)}
                aria-pressed=${o.value === value} onClick=${() => onChange(o.value)}>${o.title}</button>`)}
    </div>`;
}

// ---------------------------------------------------------------------------
// Поля ввода
// ---------------------------------------------------------------------------

export function TextField({ placeholder, value, onInput, monospaced, autoFocus, onEnter }) {
  const ref = useRef(null);
  useEffect(() => {
    if (autoFocus && ref.current) ref.current.focus();
  }, []);
  return html`
    <input ref=${ref} class="field" type="text" spellcheck=${false}
           style=${monospaced ? font('code', 11.5) : font('body', 12)}
           placeholder=${placeholder} value=${value}
           onInput=${(e) => onInput(e.currentTarget.value)}
           onKeyDown=${(e) => { if (e.key === 'Enter' && onEnter) { e.preventDefault(); onEnter(); } }} />`;
}

export function TextArea({ value, onInput, height = 130, autoFocus }) {
  const ref = useRef(null);
  useEffect(() => {
    if (autoFocus && ref.current) ref.current.focus();
  }, []);
  return html`
    <textarea ref=${ref} class="field" spellcheck=${false}
              style=${{ ...font('code', 11), height: px(height) }}
              value=${value} onInput=${(e) => onInput(e.currentTarget.value)} />`;
}

// ---------------------------------------------------------------------------
// Каркас окна — общий для всех отдельных окон (SheetChrome).
// ---------------------------------------------------------------------------

export function Sheet({ title, subtitle, children, footer, onClose }) {
  const { palette: p } = useApp();
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && onClose) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return html`
    <div class="sheet-backdrop" onMouseDown=${(e) => { if (e.target === e.currentTarget && onClose) onClose(); }}>
      <div class="sheet module-frame">
        <div class="sheet-head">
          <span style=${font('heading', 13, { color: css(p.textPrimary) })}>${title}</span>
        </div>
        <div class="sheet-rule" />
        <div class="sheet-body">
          ${subtitle && html`<div style=${font('body', 11, { color: css(p.textSecondary), lineHeight: 1.35 })}>${subtitle}</div>`}
          ${children}
        </div>
        <div class="sheet-rule" />
        <div class="sheet-foot">${footer}</div>
      </div>
    </div>`;
}

// ---------------------------------------------------------------------------
// Своё меню — системное всплывающее не поддаётся оформлению. Якорь — у
// кнопки «плюс» в боковой панели.
// ---------------------------------------------------------------------------

export function MenuPanel({ items, onDismiss, anchor, label }) {
  const { palette: p } = useApp();
  const panel = useRef(null);
  const originalFocus = useRef(null);
  useLayoutEffect(() => {
    const node=panel.current;
    if (!node) return;
    originalFocus.current=document.activeElement;
    // Keep popup geometry unchanged but clamp it inside the actual window
    // when the user opens a context menu near a right/bottom edge.
    const clamp=()=>{
      const rect=node.getBoundingClientRect();
      node.style.left=px(Math.max(8,Math.min(rect.left,window.innerWidth-rect.width-8)));
      node.style.top=px(Math.max(8,Math.min(rect.top,window.innerHeight-rect.height-8)));
    };
    clamp();
    node.querySelector('button')?.focus({preventScroll:true});
    window.addEventListener('resize',clamp);
    return ()=>window.removeEventListener('resize',clamp);
  }, [anchor.left,anchor.top]);
  const restoreFocus=()=>{if(originalFocus.current?.isConnected)originalFocus.current.focus({preventScroll:true});};
  const dismiss = () => {restoreFocus();onDismiss();};
  // React/Preact installs the actual DOM key handler together with the
  // popup, before initial focus. No asynchronous effect registration gap.
  const onKey = (e) => {
    if(e.key==='Escape' || e.key==='Tab'){e.preventDefault();e.stopPropagation();dismiss();return;}
    if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key) || !panel.current?.contains(document.activeElement))return;
    const buttons=[...panel.current.querySelectorAll('button:not(:disabled)')];
    if(!buttons.length)return;
    const current=buttons.indexOf(document.activeElement);
    const next=e.key==='Home'?0:e.key==='End'?buttons.length-1:
      (current+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;
    e.preventDefault();e.stopPropagation();buttons[next].focus({preventScroll:true});
  };
  return html`
    <div class="overlay-layer" onMouseDown=${(e) => { if (e.target === e.currentTarget) dismiss(); }}>
      <div class="menu-panel module-frame" ref=${panel} style=${anchor} onKeyDown=${onKey} role="menu" aria-label=${label}>
        ${items.map((item) => html`
          ${item.separatorAbove && html`<div class="menu-separator" role="separator" />`}
          <button type="button" class="menu-row" role="menuitem" onClick=${()=>{restoreFocus();item.action();}}>
            <${Icon} name=${item.icon} size=${s(11) * 1.25} />
            <span class="col" style="gap:1px">
              <span style=${font('body', 12, { color: css(item.destructive ? p.bad : p.textPrimary) })}>${item.title}</span>
              ${item.subtitle && html`<span style=${font('code', 9, { color: css(p.textSecondary, 0.8) })}>${item.subtitle}</span>`}
            </span>
          </button>`)}
      </div>
    </div>`;
}

// ---------------------------------------------------------------------------
// Всплывающее уведомление — снизу: сверху оно закрывало заголовок раздела.
// ---------------------------------------------------------------------------

export function NoticeBanner({ text, isError, leaving }) {
  const { palette: p } = useApp();
  const tint = isError ? p.bad : p.good;
  return html`
    <div class=${`notice glass elevated module-frame ${leaving ? 'leaving' : ''}`}>
      <${Icon} name=${isError ? 'exclamationmark.triangle.fill' : 'checkmark.circle.fill'} size=${s(12) * 1.25}
               style=${{ color: css(tint), marginTop: '1px' }} />
      <span style=${font('body', 11.5, { color: css(p.textPrimary), lineHeight: 1.3 })}>${text}</span>
    </div>`;
}

// ---------------------------------------------------------------------------
// Анимация и время
// ---------------------------------------------------------------------------

/** Хук анимационного цикла: вызывает `frame(time)` ~30 раз в секунду. */
export function useTicker(active, frame, fps = 30) {
  const frameRef = useRef(frame);
  frameRef.current = frame;
  useEffect(() => {
    if (!active) return undefined;
    let raf = 0;
    let last = 0;
    const interval = 1000 / fps;
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      if (now - last < interval - 1) return;
      last = now;
      frameRef.current(performance.timeOrigin / 1000 + now / 1000);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active, fps]);
}

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** «00:42:19» — время сессии целиком, как HeroConnectCard.uptime. */
export function uptime(startISO, now) {
  const total = Math.max(0, Math.floor((now - new Date(startISO).getTime()) / 1000));
  const two = (v) => String(v).padStart(2, '0');
  return `${two(Math.floor(total / 3600))}:${two(Math.floor((total % 3600) / 60))}:${two(total % 60)}`;
}

// ---------------------------------------------------------------------------
// Диалог подтверждения (confirmationDialog на маке)
// ---------------------------------------------------------------------------

export function Confirm({ title, message, buttons, onCancel }) {
  const { palette: p } = useApp();
  const panel=useRef(null);
  const cancelRef=useRef(onCancel);
  cancelRef.current=onCancel;
  useLayoutEffect(()=>{
    const previous=document.activeElement;
    // Focus Cancel (the non-destructive choice) instead of an action.
    panel.current?.querySelector('button:last-child')?.focus({preventScroll:true});
    const escape=(event)=>{
      if(event.key!=='Escape')return;
      event.preventDefault();event.stopImmediatePropagation();cancelRef.current();
    };
    window.addEventListener('keydown',escape,true);
    return()=>{
      window.removeEventListener('keydown',escape,true);
      if(previous?.isConnected)previous.focus({preventScroll:true});
    };
  },[]);
  return html`
    <div class="confirm-backdrop" onMouseDown=${(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <div class="confirm module-frame" ref=${panel} role="alertdialog" aria-modal="true" aria-label=${title}>
        <div style=${font('heading', 12.5, { color: css(p.textPrimary), textAlign: 'center' })}>${title}</div>
        <div style=${font('body', 11, { color: css(p.textSecondary), textAlign: 'center', marginBottom: '4px' })}>${message}</div>
        ${buttons.map((b) => (b.role === 'destructive'
          ? html`<${DangerButton} onClick=${b.action}>${b.title}<//>`
          : b.role === 'default'
            ? html`<${AccentButton} onClick=${b.action}>${b.title}<//>`
            : html`<${OutlineButton} onClick=${b.action}>${b.title}<//>`))}
      </div>
    </div>`;
}
