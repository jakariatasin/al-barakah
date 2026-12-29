import Image from 'next/image'
import Link from 'next/link'
import { SITE_NAME } from '@/lib/constants'

export default function NotFound() {
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-brand">
          <Image src="/logo.jpg" alt="" width={56} height={56} />
          <div>
            <strong>{SITE_NAME}</strong>
            <span>পাতাটি খুঁজে পাওয়া যায়নি</span>
          </div>
        </div>
        <h1 className="auth-title">৪০৪ — পাতা নেই</h1>
        <p className="auth-sub">
          আপনি যে পাতাটি খুঁজছেন সেটি সরানো হয়েছে অথবা ঠিকানাটি ভুল লেখা হয়েছে।
        </p>
        <div className="actions">
          <Link href="/" className="btn btn-primary">হোম পাতায় যান</Link>
          <Link href="/contact" className="btn btn-outline">যোগাযোগ করুন</Link>
        </div>
      </div>
    </div>
  )
}
