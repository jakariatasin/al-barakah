import type { ReactNode } from 'react'

export function cls(...names: (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(' ')
}

export function Card({
  title,
  subtitle,
  action,
  children,
  className,
  id,
}: {
  title?: ReactNode
  subtitle?: ReactNode
  action?: ReactNode
  children?: ReactNode
  className?: string
  id?: string
}) {
  return (
    <section className={cls('card', className)} id={id}>
      {(title || action) && (
        <div className="card-head">
          <div className="card-head-text">
            {title && <h2 className="card-title">{title}</h2>}
            {subtitle && <p className="card-sub">{subtitle}</p>}
          </div>
          {action && <div className="card-action">{action}</div>}
        </div>
      )}
      {children}
    </section>
  )
}

export function SectionHead({
  title,
  subtitle,
  action,
}: {
  title: ReactNode
  subtitle?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="section-head">
      <div>
        <h2 className="section-title">{title}</h2>
        {subtitle && <p className="section-sub">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

const TONES = ['navy', 'green', 'amber', 'red', 'blue'] as const
export type Tone = (typeof TONES)[number]

export function Stat({
  label,
  value,
  hint,
  tone = 'navy',
  icon,
}: {
  label: ReactNode
  value: ReactNode
  hint?: ReactNode
  tone?: Tone
  icon?: ReactNode
}) {
  return (
    <div className={cls('stat', `stat-${tone}`)}>
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        {icon && <span className="stat-icon" aria-hidden>{icon}</span>}
      </div>
      <strong className="stat-value">{value}</strong>
      {hint && <span className="stat-hint">{hint}</span>}
    </div>
  )
}

export type BadgeTone = 'neutral' | 'green' | 'amber' | 'red' | 'blue' | 'gold'

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: BadgeTone }) {
  return <span className={cls('badge', `badge-${tone}`)}>{children}</span>
}

export function Notice({
  tone = 'info',
  children,
  title,
}: {
  tone?: 'info' | 'success' | 'warn' | 'error'
  children: ReactNode
  title?: ReactNode
}) {
  return (
    <div className={cls('notice', `notice-${tone}`)} role={tone === 'error' ? 'alert' : 'status'}>
      {title && <strong className="notice-title">{title}</strong>}
      <div>{children}</div>
    </div>
  )
}

export function Field({
  label,
  hint,
  required,
  children,
  className,
}: {
  label: ReactNode
  hint?: ReactNode
  required?: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <label className={cls('field', className)}>
      <span className="field-label">
        {label}
        {required && <span className="req" aria-hidden> *</span>}
      </span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>
}

export function Table({
  head,
  children,
  minWidth = 640,
  caption,
}: {
  head: ReactNode[]
  children: ReactNode
  minWidth?: number
  caption?: string
}) {
  return (
    <div className="table-wrap">
      <table className="table" style={{ minWidth }}>
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

export function Tabs({
  tabs,
  value,
  onChange,
}: {
  tabs: { id: string; label: string; badge?: number }[]
  value: string
  onChange: (id: string) => void
}) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={value === t.id}
          className={cls('tab', value === t.id && 'active')}
          onClick={() => onChange(t.id)}
        >
          {t.label}
          {typeof t.badge === 'number' && t.badge > 0 && <span className="tab-badge">{t.badge}</span>}
        </button>
      ))}
    </div>
  )
}

export function Modal({
  open,
  title,
  onClose,
  children,
  wide,
}: {
  open: boolean
  title: ReactNode
  onClose: () => void
  children: ReactNode
  wide?: boolean
}) {
  if (!open) return null
  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className={cls('modal', wide && 'modal-wide')}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="বন্ধ করুন">✕</button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  )
}

export function Loading({ label = 'লোড হচ্ছে…' }: { label?: string }) {
  return (
    <div className="loading" role="status">
      <span className="spinner" aria-hidden />
      <span>{label}</span>
    </div>
  )
}

export function PageHead({
  title,
  subtitle,
  action,
}: {
  title: ReactNode
  subtitle?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="page-head">
      <div>
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="page-sub">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

export function Progress({ value, max, tone = 'green' }: { value: number; max: number; tone?: Tone }) {
  const pctValue = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0
  return (
    <div className={cls('progress', `progress-${tone}`)} role="progressbar" aria-valuenow={pctValue} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${pctValue}%` }} />
    </div>
  )
}
