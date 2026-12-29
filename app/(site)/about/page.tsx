import type { Metadata } from 'next'
import { AboutClient } from './about-client'

export const metadata: Metadata = { title: 'আমাদের সম্পর্কে' }

export default function AboutPage() {
  return <AboutClient />
}
