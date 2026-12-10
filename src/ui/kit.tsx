/**
 * v0.8.0 ortak bileşenler. Ekranlar yalnız bunları ve styles.css'teki tasarım sistemini kullanır.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './components/Icon';
import { back } from './router';

export function TopBar({ title, sub, onBack, backTo, actions, large }: { title: ReactNode; sub?: ReactNode; onBack?: () => void; backTo?: string; actions?: ReactNode; large?: boolean }) {
  const showBack = onBack || backTo !== undefined;
  return (
    <header className={'topbar' + (large ? ' large' : '')}>
      {showBack && <button className="icon-btn" onClick={onBack ?? (() => back(backTo))} aria-label="Geri"><Icon name="back" /></button>}
      <div className="title"><h1>{title}</h1>{sub ? <div className="sub">{sub}</div> : null}</div>
      {actions ? <div className="actions">{actions}</div> : null}
    </header>
  );
}

export function SectionHead({ title, more, onMore, aside }: { title: ReactNode; more?: string; onMore?: () => void; aside?: ReactNode }) {
  return (
    <div className="section-head">
      <h2>{title}</h2>
      {more && onMore ? <button className="more" onClick={onMore}>{more}<Icon name="chevron" /></button> : aside}
    </div>
  );
}

export function Bar({ pct, thick, label = 'İlerleme' }: { pct: number; thick?: boolean; label?: string }) {
  return <div className={'bar' + (thick ? ' thick' : '')} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}><i style={{ ['--p' as string]: `${Math.max(0, Math.min(100, pct))}%` }} /></div>;
}

/**
 * v0.8.2 G5: pencere ve alt panel odak yönetimi. Açılınca odak kutunun kendisine taşınır (ekran okuyucu
 * pencereyi duyurur; telefonda klavye kendiliğinden açılmaz), Tab/Shift+Tab kutunun içinde döner,
 * kapanınca odak açan öğeye geri döner.
 */
export function useFocusTrap(ref: { current: HTMLElement | null }, active = true) {
  useEffect(() => {
    const el = ref.current;
    if (!active || !el) return;
    const prev = document.activeElement as HTMLElement | null;
    if (!el.contains(document.activeElement)) el.focus({ preventScroll: true });
    const sel = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const items = [...el.querySelectorAll<HTMLElement>(sel)].filter((x) => x.offsetParent !== null || x === document.activeElement);
      if (!items.length) { e.preventDefault(); return; }
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      else if (!el.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      if (prev && prev.isConnected && typeof prev.focus === 'function') prev.focus({ preventScroll: true });
    };
  }, [ref, active]);
}

/** Açılır alt panel. Esc ve arka plana dokunuş kapatır; telefonda alttan, tablette ortada.
 *  v0.8.2 G4: telefonda aşağı sürükleyerek kapanır. Kaydırmayla çakışmaz: sürükleme yalnız içerik en
 *  üstteyken, parmak aşağı ve ağırlıkla dikey hareket ettiğinde başlar; içerik kaydırılmışken ya da
 *  yukarı/yatay harekette tarayıcının normal kaydırması sürer. */
export function Sheet({ open, onClose, title, children, label }: { open: boolean; onClose(): void; title?: ReactNode; children: ReactNode; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, open);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    document.documentElement.classList.add('has-modal');
    return () => { removeEventListener('keydown', k); document.documentElement.classList.remove('has-modal'); };
  }, [open, onClose]);
  useEffect(() => {
    const el = ref.current;
    if (!open || !el) return;
    let x0 = 0, y0 = 0, t0 = 0, dy = 0, mode: 'idle' | 'drag' | 'scroll' = 'idle';
    const phone = () => matchMedia('(max-width: 767px)').matches;
    const set = (y: number) => {
      el.style.transform = y ? `translateY(${y}px)` : '';
      if (scrim.current) scrim.current.style.opacity = y ? String(Math.max(0, 1 - y / (el.offsetHeight || 1))) : '';
    };
    const start = (e: TouchEvent) => {
      if (e.touches.length !== 1 || !phone()) { mode = 'scroll'; return; }
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = performance.now(); dy = 0;
      // Tutamaçtan ya da en üstteyken başlayan dokunuş sürüklemeye aday; kaydırılmış içerik hep kaydırır
      mode = el.scrollTop <= 0 || (e.target as Element).closest?.('.grab') ? 'idle' : 'scroll';
    };
    const move = (e: TouchEvent) => {
      if (mode === 'scroll') return;
      const ddx = e.touches[0].clientX - x0, ddy = e.touches[0].clientY - y0;
      if (mode === 'idle') {
        if (Math.abs(ddy) < 8 && Math.abs(ddx) < 8) return;
        if (ddy <= 0 || Math.abs(ddx) > Math.abs(ddy) || el.scrollTop > 0) { mode = 'scroll'; return; }
        mode = 'drag';
        el.classList.add('dragging'); el.classList.remove('settle');
      }
      e.preventDefault();
      dy = Math.max(0, ddy);
      set(dy);
    };
    const end = () => {
      if (mode !== 'drag') { mode = 'idle'; return; }
      mode = 'idle';
      el.classList.remove('dragging');
      const v = dy / Math.max(1, performance.now() - t0);
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (dy > Math.min(140, el.offsetHeight * 0.3) || v > 0.6) {
        if (reduce) { onClose(); return; }
        el.classList.add('settle');
        set(el.offsetHeight);
        setTimeout(onClose, 180);
      } else {
        el.classList.add('settle');
        set(0);
      }
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end); };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <>
      <div className="sheet-scrim" ref={scrim} onClick={onClose} />
      <div className="sheet" ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={label ?? (typeof title === 'string' ? title : undefined)}>
        <div className="grab" aria-hidden />
        {title ? <h3>{title}</h3> : null}
        {children}
      </div>
    </>,
    document.body,
  );
}

/** Ortada pencere (onay, bilgi). */
export function Dialog({ onClose, children, role = 'dialog', labelledBy, className }: { onClose?: () => void; children: ReactNode; role?: 'dialog' | 'alertdialog'; labelledBy?: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref);
  useEffect(() => {
    if (!onClose) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [onClose]);
  useEffect(() => {
    document.documentElement.classList.add('has-modal');
    return () => document.documentElement.classList.remove('has-modal');
  }, []);
  return (
    <div className="overlay" onClick={() => onClose?.()}>
      <div ref={ref} tabIndex={-1} className={'modal' + (className ? ' ' + className : '')} role={role} aria-modal="true" aria-labelledby={labelledBy} onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}

export function Empty({ art, icon, title, text, action }: { art?: string; icon?: string; title?: ReactNode; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      {art ? <img className="art" src={art} alt="" /> : icon ? <Icon name={icon} /> : null}
      {title ? <h3>{title}</h3> : null}
      {text ? <p>{text}</p> : null}
      {action}
    </div>
  );
}

export function Loading({ text }: { text?: string }) {
  return <div className="loading" role="status" aria-live="polite"><div style={{ display: 'grid', justifyItems: 'center', gap: 12 }}><div className="spinner" />{text ? <span className="muted small">{text}</span> : null}</div></div>;
}

export function Group({ title, foot, children, className }: { title?: ReactNode; foot?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={'group' + (className ? ' ' + className : '')}>
      {title ? <h2 className="group-title">{title}</h2> : null}
      <div className="list">{children}</div>
      {foot ? <p className="group-foot">{foot}</p> : null}
    </section>
  );
}

export function Row({ icon, label, hint, children, onClick, danger, chevron }: { icon?: string; label: ReactNode; hint?: ReactNode; children?: ReactNode; onClick?: () => void; danger?: boolean; chevron?: boolean }) {
  const inner = (
    <>
      {icon ? <span className="lead"><Icon name={icon} /></span> : null}
      <span className="lbl"><b>{label}</b>{hint ? <small>{hint}</small> : null}</span>
      {children}
      {chevron ? <Icon name="chevron" className="go" /> : null}
    </>
  );
  return onClick
    ? <button className={'item' + (danger ? ' danger' : '')} onClick={onClick}>{inner}</button>
    : <div className={'item' + (danger ? ' danger' : '')}>{inner}</div>;
}

export function Segmented<T extends string | number>({ value, options, onChange, label, block, className }: { value: T; options: [NoInfer<T>, ReactNode][]; onChange(v: T): void; label?: string; block?: boolean; className?: string }) {
  return (
    <div className={'segmented' + (block ? ' block' : '') + (className ? ' ' + className : '')} role="radiogroup" aria-label={label}>
      {options.map(([k, l]) => (
        <button key={String(k)} className={value === k ? 'on' : ''} role="radio" aria-checked={value === k} onClick={() => onChange(k)}>{l}</button>
      ))}
    </div>
  );
}

export function Chips<T extends string>({ value, options, onChange, label, wrap }: { value: T; options: [NoInfer<T>, ReactNode][]; onChange(v: T): void; label?: string; wrap?: boolean }) {
  return (
    <div className={'chips' + (wrap ? ' wrap' : '')} role="radiogroup" aria-label={label}>
      {options.map(([k, l]) => (
        <button key={k} className={'chip' + (value === k ? ' on' : '')} role="radio" aria-checked={value === k} onClick={() => onChange(k)}>{l}</button>
      ))}
    </div>
  );
}

/**
 * Ekranlar arasında korunan durum (filtreler, sekmeler): bileşen kapanıp açılınca kaldığı yerden
 * sürer; sayfa yenilenince sıfırlanır (kalıcı kayıt değildir).
 */
const sticky = new Map<string, unknown>();
export function useSticky<T>(key: string, init: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => (sticky.has(key) ? (sticky.get(key) as T) : init));
  return [v, (x: T) => { sticky.set(key, x); setV(x); }];
}
