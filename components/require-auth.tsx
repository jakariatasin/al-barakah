'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/components/auth-provider'
import { Loading } from '@/components/ui'

export function RequireAuth({
  children,
  adminOnly = false,
}: {
  children: React.ReactNode
  adminOnly?: boolean
}) {
  const { ready, session, member, memberLoading } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (!ready) return
    if (!session) {
      router.replace(adminOnly ? '/admin/login' : '/login')
      return
    }
    if (memberLoading) return
    if (!member) return
    if (adminOnly && (!member.is_admin || !member.active)) {
      router.replace('/dashboard')
    }
  }, [ready, session, member, memberLoading, adminOnly, router])

  if (!ready || !session || memberLoading) {
    return <Loading label="অনুমতি যাচাই হচ্ছে…" />
  }

  if (!member) {
    return <Loading label="সদস্য তথ্য যাচাই হচ্ছে…" />
  }

  if (adminOnly && (!member.is_admin || !member.active)) {
    return <Loading label="সদস্য প্যানেলে পাঠানো হচ্ছে…" />
  }

  return <>{children}</>
}
