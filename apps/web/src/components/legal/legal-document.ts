import type { Locale } from '@/i18n/messages'

export const PRIVACY_CONTACT_EMAIL = 'privacy@blendifymusic.com'
export const GENERAL_CONTACT_EMAIL = 'hello@blendifymusic.com'

const LEGAL_DATE_SEPARATOR: Record<Locale, string> = {
  en: '-',
  es: '/',
  pt: '/',
}

export function formatLegalDate(iso: string, locale: Locale): string {
  const [year, month, day] = iso.split('-')
  const parts = locale === 'en' ? [month, day, year] : [day, month, year]
  return parts.join(LEGAL_DATE_SEPARATOR[locale])
}

export type LegalBlock = string | readonly string[]

export type LegalSection = Readonly<{
  title: string
  body: readonly LegalBlock[]
}>

export type LegalResource = Readonly<{
  label: string
  href: string
}>

export type LegalDocument = Readonly<{
  title: string
  updated: string
  intro: string
  sections: readonly LegalSection[]
  resources: readonly LegalResource[]
  contactLink: string
}>
