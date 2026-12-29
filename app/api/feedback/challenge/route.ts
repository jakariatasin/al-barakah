import { NextResponse } from 'next/server'
import { issueChallenge } from '@/lib/feedback-challenge'

export const dynamic = 'force-dynamic'

export async function GET() {
  const challenge = issueChallenge()
  if (!challenge) {
    return NextResponse.json({ error: 'মতামত ফর্ম এখন চালু নেই।' }, { status: 503 })
  }
  return NextResponse.json(challenge)
}
