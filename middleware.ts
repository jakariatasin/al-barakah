import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { APPROVED_COOKIE, SESSION_COOKIE } from '@/lib/session-cookie'

const PUBLIC_PATHS = ['/', '/about', '/contact', '/login', '/signup']

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((path) => pathname === path || (path !== '/' && pathname.startsWith(`${path}/`)))
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const signedIn = request.cookies.get(SESSION_COOKIE)?.value === '1'
  const approved = request.cookies.get(APPROVED_COOKIE)?.value === '1'

  if (pathname === '/admin/login' || pathname.startsWith('/admin/login/')) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = ''
    return NextResponse.redirect(url)
  }

  if (pathname.startsWith('/api/auth/') || pathname.startsWith('/api/feedback')) {
    return NextResponse.next()
  }

  if (pathname.startsWith('/api/')) {
    if (!signedIn || !approved) {
      return NextResponse.json({ error: 'লগইন প্রয়োজন।' }, { status: 401 })
    }
    return NextResponse.next()
  }

  if (pathname === '/pending' || pathname.startsWith('/pending/')) {
    if (!signedIn) {
      const url = request.nextUrl.clone()
      url.pathname = '/login'
      return NextResponse.redirect(url)
    }
    if (approved) {
      const url = request.nextUrl.clone()
      url.pathname = '/dashboard'
      return NextResponse.redirect(url)
    }
    return NextResponse.next()
  }

  if (isPublicPath(pathname)) {
    if (signedIn && approved && pathname === '/login') {
      const url = request.nextUrl.clone()
      url.pathname = '/dashboard'
      url.search = ''
      return NextResponse.redirect(url)
    }
    if (signedIn && !approved && pathname === '/') {
      const url = request.nextUrl.clone()
      url.pathname = '/pending'
      url.search = ''
      return NextResponse.redirect(url)
    }
    return NextResponse.next()
  }

  if (!signedIn) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.searchParams.set('next', pathname)
    return NextResponse.redirect(url)
  }

  if (!approved) {
    const url = request.nextUrl.clone()
    url.pathname = '/pending'
    url.search = ''
    return NextResponse.redirect(url)
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|woff2|ttf|txt)$).*)',
  ],
}
