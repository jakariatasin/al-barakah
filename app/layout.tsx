import type { Metadata, Viewport } from 'next'
import './globals.css'
import { kalpurush } from '@/app/fonts'
import { AuthProvider } from '@/components/auth-provider'
import { BootSplash } from '@/components/boot-splash'
import { SITE_NAME, SITE_TAGLINE } from '@/lib/constants'

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  title: {
    default: `${SITE_NAME} | ${SITE_TAGLINE}`,
    template: `%s | ${SITE_NAME}`,
  },
  description:
    'আল-বারাকাহ ওয়েলফেয়ার অ্যাসোসিয়েশন — পারস্পরিক সহযোগিতা, নিয়মিত সঞ্চয়, স্বচ্ছ হিসাব ও কল্যাণমূলক উদ্যোগে সদস্যদের সম্মিলিত অগ্রযাত্রা।',
  applicationName: SITE_NAME,
  icons: { icon: '/logo.jpg', apple: '/logo.jpg' },
  openGraph: {
    title: SITE_NAME,
    description: 'পারস্পরিক মেলবন্ধনে সমৃদ্ধ আগামী',
    images: ['/header.jpg'],
    locale: 'bn_BD',
    type: 'website',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#123e5e',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bn" className={kalpurush.variable}>
      <body className={kalpurush.className}>
        <BootSplash />
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  )
}
