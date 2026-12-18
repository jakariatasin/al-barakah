import type { BadgeTone } from '@/components/ui'
import type { Investment, Opinion, Project } from '@/lib/types'

export const METHODS = ['নগদ', 'ব্যাংক', 'মোবাইল ব্যাংকিং'] as const

export const INVESTMENT_STATUS: Record<Investment['status'], { label: string; tone: BadgeTone }> = {
  pending: { label: 'পর্যালোচনাধীন', tone: 'amber' },
  approved: { label: 'অনুমোদিত', tone: 'green' },
  rejected: { label: 'বাতিল', tone: 'red' },
  closed: { label: 'সম্পন্ন', tone: 'neutral' },
}

export const OPINION_STATUS: Record<Opinion['status'], { label: string; tone: BadgeTone }> = {
  new: { label: 'নতুন', tone: 'amber' },
  read: { label: 'পঠিত', tone: 'blue' },
  answered: { label: 'উত্তর দেওয়া', tone: 'green' },
}

export const PROJECT_STATUS: Record<Project['status'], { label: string; tone: BadgeTone }> = {
  ongoing: { label: 'চলমান', tone: 'green' },
  planned: { label: 'পরিকল্পিত', tone: 'blue' },
  completed: { label: 'সম্পন্ন', tone: 'neutral' },
}

export function depositLabel(kind: 'monthly' | 'annual', period: string, monthText: string): string {
  return kind === 'annual' ? `বার্ষিক এককালীন ${period.slice(0, 4)}` : monthText
}

export const ACTION_LABELS: Record<string, string> = {
  INSERT: 'যোগ',
  UPDATE: 'সম্পাদনা',
  DELETE: 'মুছে ফেলা',
}

export const ENTITY_LABELS: Record<string, string> = {
  members: 'সদস্য',
  deposits: 'জমা',
  projects: 'প্রকল্প',
  documents: 'নথি',
  announcements: 'ঘোষণা',
  opinions: 'মতামত',
  investments: 'বিনিয়োগ',
  installments: 'কিস্তি',
  ledger: 'আয়-ব্যয়',
}
