import { MIN_PASSWORD_LENGTH } from '@/lib/constants'

export function passwordIssue(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `পাসওয়ার্ড অন্তত ${MIN_PASSWORD_LENGTH} অক্ষরের হতে হবে।`
  }
  if (!/[A-Za-z\u0980-\u09FF]/.test(password) || !/[0-9]/.test(password)) {
    return 'পাসওয়ার্ডে অক্ষর ও সংখ্যা দুটোই থাকতে হবে।'
  }
  return null
}
