import { useEffect, useState } from 'react';
import { X, CheckCircle2, AlertTriangle, Info, Loader2 } from 'lucide-react';
import { useApp } from '../lib/app';

export function RasdLogo({ size = 48, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-label="Al Hidd Control">
      <defs>
        <linearGradient id="rg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1d3a5c" /><stop offset="1" stopColor="#0e1e31" />
        </linearGradient>
        <linearGradient id="gg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ecd7a8" /><stop offset="1" stopColor="#c49a55" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#rg)" />
      <rect x="2.5" y="2.5" width="59" height="59" rx="15.5" fill="none" stroke="#D6B67C" strokeOpacity=".35" />
      <circle cx="32" cy="32" r="19" fill="none" stroke="url(#gg)" strokeWidth="4" />
      {[0, 90, 180, 270].map((a) => (
        <line key={a} x1="32" y1="15.5" x2="32" y2="18.5" stroke="#D6B67C" strokeWidth="2" strokeLinecap="round" transform={`rotate(${a} 32 32)`} />
      ))}
      <path d="M23.5 32.5l6 6 11.5-12.5" fill="none" stroke="#fff" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const variants = {
  primary: 'bg-navy-800 text-white hover:bg-navy-700 shadow-sm shadow-navy-900/20 dark:bg-gold-400 dark:text-navy-950 dark:hover:bg-gold-300',
  gold: 'bg-gold-400 text-navy-950 hover:bg-gold-300 shadow-sm',
  ghost: 'text-navy-600 hover:bg-navy-50 dark:text-navy-200 dark:hover:bg-navy-800',
  outline: 'border border-navy-200 bg-white text-navy-700 hover:border-gold-400 hover:bg-gold-50 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-100 dark:hover:bg-navy-800',
  success: 'bg-ok-500 text-white hover:bg-ok-600',
  danger: 'bg-bad-500 text-white hover:bg-bad-600',
  dangerGhost: 'text-bad-500 hover:bg-bad-500/10',
};
export function Button({ variant = 'primary', size = 'md', icon: Icon, loading, className = '', children, ...rest }) {
  const sz = size === 'sm' ? 'h-8 px-3 text-xs gap-1.5' : size === 'lg' ? 'h-12 px-6 text-base gap-2' : 'h-10 px-4 text-sm gap-2';
  return (
    <button
      className={`inline-flex shrink-0 items-center justify-center rounded-xl font-semibold transition active:scale-[.98] disabled:pointer-events-none disabled:opacity-50 ${sz} ${variants[variant]} ${className}`}
      disabled={loading || rest.disabled}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : Icon ? <Icon className={size === 'sm' ? 'size-3.5' : 'size-4'} /> : null}
      {children}
    </button>
  );
}

export function IconButton({ icon: Icon, title, className = '', variant = 'ghost', ...rest }) {
  return (
    <button title={title} aria-label={title}
      className={`inline-flex size-9 items-center justify-center rounded-xl transition ${variants[variant]} ${className}`} {...rest}>
      <Icon className="size-4" />
    </button>
  );
}

export function Field({ label, hint, children, className = '', required }) {
  return (
    <label className={`block ${className}`}>
      {label && <span className="label">{label}{required && <span className="text-bad-500"> *</span>}</span>}
      {children}
      {hint && <span className="mt-1 block text-[11px] text-navy-400">{hint}</span>}
    </label>
  );
}

export const Input = ({ className = '', ...p }) => <input className={`input ${className}`} {...p} />;
export const Textarea = ({ className = '', ...p }) => <textarea className={`input h-auto min-h-20 py-2 ${className}`} {...p} />;
export function Select({ className = '', children, ...p }) {
  return <select className={`input cursor-pointer ${className}`} {...p}>{children}</select>;
}

export function Toggle({ checked, onChange, label, hint }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-2">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-xs text-navy-400">{hint}</span>}
      </span>
      <button type="button" onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition ${checked ? 'bg-ok-500' : 'bg-navy-200 dark:bg-navy-700'}`}>
        <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${checked ? 'start-[22px]' : 'start-0.5'}`} />
      </button>
    </label>
  );
}

const badgeTones = {
  green: 'bg-ok-500/10 text-ok-600 dark:text-emerald-300',
  red: 'bg-bad-500/10 text-bad-500 dark:text-red-300',
  gold: 'bg-gold-400/20 text-gold-700 dark:text-gold-300',
  navy: 'bg-navy-100 text-navy-700 dark:bg-navy-800 dark:text-navy-200',
  blue: 'bg-sky-500/10 text-sky-700 dark:text-sky-300',
  gray: 'bg-gray-500/10 text-gray-600 dark:text-gray-300',
};
export const Badge = ({ tone = 'navy', children, className = '' }) => <span className={`chip ${badgeTones[tone]} ${className}`}>{children}</span>;

export function Modal({ open, onClose, title, children, footer, size = 'md', icon: Icon }) {
  useEffect(() => {
    if (!open) return undefined;
    const h = (e) => { if (e.key === 'Escape') onClose && onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  const w = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' }[size];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4 backdrop-blur-sm animate-fade" onMouseDown={(e) => e.target === e.currentTarget && onClose && onClose()}>
      <div className={`card flex max-h-[90vh] w-full ${w} flex-col overflow-hidden animate-pop`}>
        <div className="flex items-center justify-between border-b border-navy-100 px-5 py-4 dark:border-navy-800">
          <h3 className="flex items-center gap-2 text-base font-bold">{Icon && <Icon className="size-5 text-gold-500" />}{title}</h3>
          {onClose && <IconButton icon={X} onClick={onClose} title="close" />}
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex items-center justify-end gap-2 border-t border-navy-100 bg-navy-50/40 px-5 py-3 dark:border-navy-800 dark:bg-navy-950/40">{footer}</div>}
      </div>
    </div>
  );
}

/** Confirmation dialog that optionally requires a reason. onConfirm(reason) */
export function ConfirmDialog({ open, title, message, danger, requireReason, confirmText, onConfirm, onClose }) {
  const { t } = useApp();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setReason(''); }, [open]);
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm" icon={AlertTriangle}
      footer={<>
        <Button variant="ghost" onClick={onClose}>{t('cancel')}</Button>
        <Button variant={danger ? 'danger' : 'primary'} loading={busy} disabled={requireReason && !reason.trim()}
          onClick={async () => { setBusy(true); try { await onConfirm(reason); onClose(); } catch (_) { /* toast shown */ } finally { setBusy(false); } }}>
          {confirmText || t('confirm')}
        </Button>
      </>}>
      {message && <p className="mb-3 whitespace-pre-line text-sm text-navy-600 dark:text-navy-300">{message}</p>}
      {requireReason && <Field label={t('reason')} required><Textarea autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('reasonPh')} /></Field>}
    </Modal>
  );
}

export function Toasts() {
  const { toasts } = useApp();
  return (
    <div className="pointer-events-none fixed bottom-5 start-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2 rtl:translate-x-1/2">
      {toasts.map((x) => (
        <div key={x.id} className={`pointer-events-auto flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-xl animate-pop ${x.type === 'error' ? 'bg-bad-500' : x.type === 'info' ? 'bg-navy-700' : 'bg-ok-500'}`}>
          {x.type === 'error' ? <AlertTriangle className="size-4" /> : x.type === 'info' ? <Info className="size-4" /> : <CheckCircle2 className="size-4" />}
          {x.msg}
        </div>
      ))}
    </div>
  );
}

export function PageHeader({ title, subtitle, icon: Icon, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="flex items-center gap-3">
        {Icon && <div className="flex size-11 items-center justify-center rounded-2xl bg-navy-800 text-gold-400 shadow-md shadow-navy-900/20 dark:bg-navy-800"><Icon className="size-5" /></div>}
        <div>
          <h1 className="text-xl font-bold tracking-tight">{title}</h1>
          {subtitle && <p className="text-sm text-navy-400 dark:text-navy-300">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const statTones = {
  navy: 'from-navy-700 to-navy-900 text-white',
  gold: 'from-gold-300 to-gold-500 text-navy-950',
};
export function Stat({ label, value, icon: Icon, tone = 'plain', sub, accent = 'text-gold-500', onClick }) {
  if (tone !== 'plain') {
    return (
      <div onClick={onClick} className={`relative overflow-hidden rounded-2xl bg-gradient-to-br p-4 shadow-lg ${statTones[tone]} ${onClick ? 'cursor-pointer' : ''} animate-fade`}>
        <div className="absolute -end-6 -top-6 size-24 rounded-full bg-white/10" />
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold opacity-80">{label}</span>
          {Icon && <Icon className="size-5 opacity-80" />}
        </div>
        <div className="mt-2 text-3xl font-bold tabular-nums">{value}</div>
        {sub && <div className="mt-1 text-xs opacity-75">{sub}</div>}
      </div>
    );
  }
  return (
    <div onClick={onClick} className={`card p-4 transition hover:-translate-y-0.5 hover:shadow-lg ${onClick ? 'cursor-pointer' : ''} animate-fade`}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-navy-400 dark:text-navy-300">{label}</span>
        {Icon && <span className={`flex size-8 items-center justify-center rounded-lg bg-navy-50 dark:bg-navy-800 ${accent}`}><Icon className="size-4" /></span>}
      </div>
      <div className="mt-2 text-2xl font-bold tabular-nums">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-navy-400">{sub}</div>}
    </div>
  );
}

export function Empty({ icon: Icon = Info, text }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-14 text-navy-300">
      <Icon className="size-10" />
      <span className="text-sm">{text}</span>
    </div>
  );
}

export function Spinner() {
  return <div className="flex justify-center py-16"><Loader2 className="size-7 animate-spin text-gold-500" /></div>;
}

export function Segmented({ value, onChange, options }) {
  return (
    <div className="inline-flex rounded-xl bg-navy-50 p-1 dark:bg-navy-800">
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${value === o.value ? 'bg-white text-navy-900 shadow dark:bg-navy-950 dark:text-white' : 'text-navy-500 hover:text-navy-800 dark:text-navy-300'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function OrgLogo({ src, size = 56, fallback = true }) {
  if (src) return <img src={src} alt="" style={{ width: size, height: size }} className="object-contain" />;
  return fallback ? <RasdLogo size={size} /> : null;
}
