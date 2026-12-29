import type { Metadata } from 'next'
import { NoticesClient } from './notices-client'

export const metadata: Metadata = { title: 'ঘোষণা' }

export default function NoticesPage() {
  return <NoticesClient />
}
