import type { Metadata } from 'next'
import { Card, Notice } from '@/components/ui'
import { OpinionForm } from '@/components/opinion-form'
import { getSettings } from '@/lib/content'
import { SITE_MOTTO, SITE_NAME } from '@/lib/constants'
import { safeHttpUrl } from '@/lib/urls'
import { Building2, Globe, Mail, MapPin, Phone } from 'lucide-react'
import { Icon } from '@/components/icon'

export const revalidate = 60

export const metadata: Metadata = { title: 'যোগাযোগ' }

export default async function ContactPage() {
  const settings = await getSettings()

  const address = settings.data.address?.trim()
  const phone = settings.data.phone?.trim()
  const email = settings.data.email?.trim()
  const facebook = safeHttpUrl(settings.data.facebook)

  return (
    <div className="page">
      <div>
        <h1 className="page-title">যোগাযোগ</h1>
        <p className="page-sub">প্রশ্ন, পরামর্শ বা সদস্য হওয়ার আগ্রহ জানান</p>
      </div>

      <div className="contact-grid">
        <Card title="সমিতির ঠিকানা" subtitle={SITE_MOTTO}>
          <div className="contact-item">
            <span className="ci-icon"><Icon icon={Building2} /></span>
            <div>
              <b>সমিতি</b>
              <span>{settings.data.org_name || SITE_NAME}</span>
            </div>
          </div>
          <div className="contact-item">
            <span className="ci-icon"><Icon icon={MapPin} /></span>
            <div>
              <b>ঠিকানা</b>
              <span>{address || 'শীঘ্রই যুক্ত করা হবে'}</span>
            </div>
          </div>
          <div className="contact-item">
            <span className="ci-icon"><Icon icon={Phone} /></span>
            <div>
              <b>মোবাইল</b>
              <span>
                {phone ? (
                  <a href={`tel:${phone.replace(/[^0-9+]/g, '')}`}>{phone}</a>
                ) : (
                  'শীঘ্রই যুক্ত করা হবে'
                )}
              </span>
            </div>
          </div>
          <div className="contact-item">
            <span className="ci-icon"><Icon icon={Mail} /></span>
            <div>
              <b>ইমেইল</b>
              <span>
                {email ? <a href={`mailto:${email}`}>{email}</a> : 'শীঘ্রই যুক্ত করা হবে'}
              </span>
            </div>
          </div>
          {facebook && (
            <div className="contact-item">
              <span className="ci-icon"><Icon icon={Globe} /></span>
              <div>
                <b>ফেসবুক</b>
                <span>
                  <a href={facebook} target="_blank" rel="noopener noreferrer">{facebook}</a>
                </span>
              </div>
            </div>
          )}
          <Notice tone="info" title="সদস্য লগইন">
            সদস্য হলে মোবাইল নম্বর ও পাসওয়ার্ড দিয়ে সদস্য প্যানেলে প্রবেশ করুন।
            পাসওয়ার্ড না থাকলে অ্যাডমিনের সঙ্গে যোগাযোগ করুন।
          </Notice>
        </Card>

        <Card title="মতামত ও প্রশ্ন পাঠান" subtitle="আপনার বার্তা সরাসরি সমিতির অ্যাডমিনের কাছে যাবে">
          <OpinionForm />
        </Card>
      </div>
    </div>
  )
}
