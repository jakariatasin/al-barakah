import type { Metadata } from 'next'
import { DocumentsClient } from './documents-client'

export const metadata: Metadata = { title: 'নথিপত্র' }

export default function DocumentsPage() {
  return <DocumentsClient />
}
