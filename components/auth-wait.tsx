'use client'

export function AuthWait({
  label = 'নম্বর যাচাই করা হচ্ছে…',
}: {
  label?: string
}) {
  return (
    <div className="auth-wait" role="status" aria-live="polite" aria-busy="true">
      <div className="auth-wait-mark" aria-hidden="true">
        <svg viewBox="0 0 72 72" width="72" height="72">
          <circle className="auth-wait-track" cx="36" cy="36" r="28" />
          <circle className="auth-wait-ring" cx="36" cy="36" r="28" />
          <path
            className="auth-wait-crescent"
            d="M42.5 20.5c-8.2 1.4-14.2 8.4-14.2 16.8 0 8.3 5.9 15.3 14 16.8-2.4 1.2-5.1 1.9-8 1.9-9.4 0-17-7.6-17-17s7.6-17 17-17c2.9 0 5.6.7 8.2 1.5z"
          />
        </svg>
        <span className="auth-wait-dots">
          <i />
          <i />
          <i />
        </span>
      </div>
      <p className="auth-wait-label">{label}</p>
    </div>
  )
}
