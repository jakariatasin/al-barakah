export const SESSION_COOKIE = 'albarakah_session'
export const APPROVED_COOKIE = 'albarakah_approved'

function writeCookie(name: string, active: boolean) {
  if (typeof document === 'undefined') return
  document.cookie = active
    ? `${name}=1; Path=/; SameSite=Lax; Max-Age=2592000`
    : `${name}=; Path=/; SameSite=Lax; Max-Age=0`
}

/** Middleware uses these flags only as a UX gate. RLS remains the data boundary. */
export function setSessionCookie(active: boolean) {
  writeCookie(SESSION_COOKIE, active)
  if (!active) writeCookie(APPROVED_COOKIE, false)
}

export function setApprovedCookie(active: boolean) {
  writeCookie(APPROVED_COOKIE, active)
}
