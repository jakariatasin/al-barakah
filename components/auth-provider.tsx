'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, supabaseReady } from '@/lib/supabase'
import { CONTACT_EMAIL_DOMAIN } from '@/lib/constants'
import { setApprovedCookie, setSessionCookie } from '@/lib/session-cookie'
import { normalizeBdPhone } from '@/lib/phone'
import type { Member } from '@/lib/types'

type SignInResult = { error: string | null; isAdmin?: boolean; pending?: boolean }

type AuthValue = {
  ready: boolean
  session: Session | null
  member: Member | null
  memberLoading: boolean
  memberError: string | null
  signIn: (phone: string, password: string) => Promise<SignInResult>
  signOut: () => Promise<void>
  reloadMember: () => Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [member, setMember] = useState<Member | null>(null)
  const [memberLoading, setMemberLoading] = useState(false)
  const [memberError, setMemberError] = useState<string | null>(null)
  const alive = useRef(true)
  const loadedUserId = useRef<string | null>(null)
  const requestSeq = useRef(0)

  const loadMember = useCallback(async (userId: string | null | undefined, force = false) => {
    if (!supabaseReady || !userId) {
      loadedUserId.current = null
      setMember(null)
      setMemberError(null)
      setMemberLoading(false)
      return
    }
    if (!force && loadedUserId.current === userId) return

    const seq = ++requestSeq.current
    setMemberLoading(true)
    const { data, error } = await supabase().from('members').select('*').eq('auth_id', userId).maybeSingle()
    if (!alive.current || seq !== requestSeq.current) return
    if (error) {
      setMemberError(error.message)
      setMember(null)
      setMemberLoading(false)
      return
    }
    loadedUserId.current = userId
    const row = (data as Member | null) ?? null
    setMember(row)
    setMemberError(data ? null : 'missing')
    setMemberLoading(false)
    setApprovedCookie(Boolean(row?.login_status === 'approved' && row.active))
  }, [])

  useEffect(() => {
    alive.current = true
    if (!supabaseReady) {
      setReady(true)
      return
    }

    const { data: sub } = supabase().auth.onAuthStateChange((event, next) => {
      if (!alive.current) return
      setSession(next)
      setReady(true)
      const nextId = next?.user.id ?? null
      setSessionCookie(Boolean(nextId))
      if (event === 'SIGNED_OUT' || !nextId) {
        loadedUserId.current = null
        setMember(null)
        setMemberError(null)
        setMemberLoading(false)
        return
      }
      if (event === 'TOKEN_REFRESHED' && loadedUserId.current === nextId) return
      setTimeout(() => {
        if (alive.current) void loadMember(nextId)
      }, 0)
    })

    return () => {
      alive.current = false
      sub.subscription.unsubscribe()
    }
  }, [loadMember])

  const signIn = useCallback(
    async (phone: string, password: string): Promise<SignInResult> => {
      if (!supabaseReady) {
        return { error: 'সাইটটি এখনো ডেটাবেজের সঙ্গে যুক্ত হয়নি। অ্যাডমিনের সঙ্গে যোগাযোগ করুন।' }
      }
      const digits = normalizeBdPhone(phone)
      if (!digits) {
        return { error: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর লিখুন (যেমন: 01712345678)।' }
      }
      if (!password) return { error: 'পাসওয়ার্ড লিখুন।' }

      const { data, error } = await supabase().auth.signInWithPassword({
        email: `${digits}@${CONTACT_EMAIL_DOMAIN}`,
        password,
      })
      if (error) {
        const message = /invalid login credentials/i.test(error.message)
          ? 'মোবাইল নম্বর বা পাসওয়ার্ড মেলেনি।'
          : /banned|disabled/i.test(error.message)
            ? 'এই অ্যাকাউন্ট নিষ্ক্রিয় করা হয়েছে। অ্যাডমিনের সঙ্গে যোগাযোগ করুন।'
            : error.message
        return { error: message }
      }

      const uid = data.user?.id
      let isAdmin = false
      if (uid) {
        const { data: row } = await supabase()
          .from('members')
          .select('is_admin,active,login_status,member_no')
          .eq('auth_id', uid)
          .maybeSingle()
        if (row && !row.active) {
          await supabase().auth.signOut()
          setSessionCookie(false)
          return { error: 'এই সদস্যপদ নিষ্ক্রিয় করা হয়েছে। অ্যাডমিনের সঙ্গে যোগাযোগ করুন।' }
        }
        if (row?.login_status === 'rejected') {
          await loadMember(uid, true)
          setSessionCookie(true)
          setApprovedCookie(false)
          return { error: null, pending: true }
        }
        if (!row || row.login_status !== 'approved') {
          await loadMember(uid, true)
          setSessionCookie(true)
          setApprovedCookie(false)
          return { error: null, pending: true }
        }
        isAdmin = Boolean(row.is_admin && row.active && row.member_no === 0)
        await loadMember(uid, true)
      }
      setSessionCookie(true)
      setApprovedCookie(true)
      return { error: null, isAdmin }
    },
    [loadMember],
  )

  const signOut = useCallback(async () => {
    requestSeq.current += 1
    loadedUserId.current = null
    if (supabaseReady) await supabase().auth.signOut()
    setSessionCookie(false)
    setApprovedCookie(false)
    setMember(null)
    setSession(null)
    setMemberError(null)
  }, [])

  const reloadMember = useCallback(async () => {
    await loadMember(session?.user.id, true)
  }, [loadMember, session])

  const value = useMemo(
    () => ({ ready, session, member, memberLoading, memberError, signIn, signOut, reloadMember }),
    [ready, session, member, memberLoading, memberError, signIn, signOut, reloadMember],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
