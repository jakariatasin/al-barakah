export const SESSION_COOKIE = 'albarakah_session'

/** Middleware uses this flag only as a UX gate. RLS remains the data boundary. */
export function setSessionCookie(active: boolean) {
  if (typeof document === 'undefined') return
  document.cookie = active
    ? `${SESSION_COOKIE}=1; Path=/; SameSite=Lax; Max-Age=2592000`
    : `${SESSION_COOKIE}=; Path=/; SameSite=Lax; Max-Age=0`
}
