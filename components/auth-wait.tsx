'use client'

import { BrandLoader } from '@/components/brand-loader'

export function AuthWait({
  label = 'নম্বর যাচাই করা হচ্ছে…',
}: {
  label?: string
}) {
  return <BrandLoader size="md" label={label} />
}
