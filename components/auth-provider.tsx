'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, supabaseReady } from '@/lib/supabase'
import { CONTACT_EMAIL_DOMAIN } from '@/lib/constants'
import type { Member } from '@/lib/types'

type SignInResult = { error: string | null; isAdmin?: boolean }

type AuthValue = {
  ready: boolean
  session: Session | null
  member: Member | null
  memberLoading: boolean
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
  const alive = useRef(true)

  const loadMember = useCallback(async (userId: string | null | undefined) => {
    if (!supabaseReady || !userId) {
      setMember(null)
      setMemberLoading(false)
      return
    }
    setMemberLoading(true)
    const { data } = await supabase().from('members').select('*').eq('auth_id', userId).maybeSingle()
    if (!alive.current) return
    setMember((data as Member | null) ?? null)
    setMemberLoading(false)
  }, [])

  useEffect(() => {
    alive.current = true
    if (!supabaseReady) {
      setReady(true)
      return
    }
    supabase()
      .auth.getSession()
      .then(({ data }) => {
        if (!alive.current) return
        setSession(data.session)
        setReady(true)
        void loadMember(data.session?.user.id)
      })

    const { data: sub } = supabase().auth.onAuthStateChange((_event, next) => {
      if (!alive.current) return
      setSession(next)
      setReady(true)
      // auth কলব্যাকের ভেতরে সরাসরি অন্য কুয়েরি চালানো নিরাপদ নয়
      setTimeout(() => {
        if (alive.current) void loadMember(next?.user.id)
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
      const digits = phone.replace(/[^0-9]/g, '')
      if (!/^01[3-9][0-9]{8}$/.test(digits)) {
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
          : error.message
        return { error: message }
      }

      const uid = data.user?.id
      let isAdmin = false
      if (uid) {
        const { data: row } = await supabase()
          .from('members')
          .select('is_admin')
          .eq('auth_id', uid)
          .maybeSingle()
        isAdmin = Boolean(row?.is_admin)
        await loadMember(uid)
      }
      return { error: null, isAdmin }
    },
    [loadMember],
  )

  const signOut = useCallback(async () => {
    if (supabaseReady) await supabase().auth.signOut()
    setMember(null)
    setSession(null)
  }, [])

  const reloadMember = useCallback(async () => {
    await loadMember(session?.user.id)
  }, [loadMember, session])

  const value = useMemo(
    () => ({ ready, session, member, memberLoading, signIn, signOut, reloadMember }),
    [ready, session, member, memberLoading, signIn, signOut, reloadMember],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
