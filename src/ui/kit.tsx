/**
 * v0.8.0 ortak bileşenler. Ekranlar yalnız bunları ve styles.css'teki tasarım sistemini kullanır.
 */
import { useEffect, useState, type ReactNode } from 'react';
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

export function Bar({ pct, thick }: { pct: number; thick?: boolean }) {
  return <div className={'bar' + (thick ? ' thick' : '')} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}><i style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} /></div>;
}

/** Açılır alt panel. Esc ve arka plana dokunuş kapatır; telefonda alttan, tablette ortada. */
export function Sheet({ open, onClose, title, children, label }: { open: boolean; onClose(): void; title?: ReactNode; children: ReactNode; label?: string }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    document.documentElement.classList.add('has-modal');
    return () => { removeEventListener('keydown', k); document.documentElement.classList.remove('has-modal'); };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <>
      <div className="sheet-scrim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label ?? (typeof title === 'string' ? title : undefined)}>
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
  useEffect(() => {
    document.documentElement.classList.add('has-modal');
    return () => document.documentElement.classList.remove('has-modal');
  }, []);
  return (
    <div className="overlay" onClick={() => onClose?.()}>
      <div className={'modal' + (className ? ' ' + className : '')} role={role} aria-modal="true" aria-labelledby={labelledBy} onClick={(e) => e.stopPropagation()}>{children}</div>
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
