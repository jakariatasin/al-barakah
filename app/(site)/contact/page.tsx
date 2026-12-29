import type { Metadata } from 'next'
import { ContactClient } from './contact-client'

export const metadata: Metadata = { title: 'যোগাযোগ' }

export default function ContactPage() {
  return <ContactClient />
}
