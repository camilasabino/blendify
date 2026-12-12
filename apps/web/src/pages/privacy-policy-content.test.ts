import { LOCALES } from '@/i18n/messages'
import {
  formatLegalDate,
  type LegalDocument,
} from '@/components/legal/legal-document'
import { PRIVACY_POLICY, PRIVACY_POLICY_UPDATED } from './privacy-policy-content'

const SAMPLE_ISO_DATE = '2026-09-25'

function shape(policy: LegalDocument) {
  return policy.sections.map((section) =>
    section.body.map((block) =>
      typeof block === 'string' ? 'paragraph' : block.length,
    ),
  )
}

describe('PRIVACY_POLICY', () => {
  it('covers the same sections and blocks in every locale', () => {
    for (const locale of LOCALES) {
      expect(shape(PRIVACY_POLICY[locale])).toEqual(shape(PRIVACY_POLICY.en))
      expect(PRIVACY_POLICY[locale].updated).toContain('{date}')
      expect(PRIVACY_POLICY[locale].contactLink).toContain('{email}')
      expect(JSON.stringify(PRIVACY_POLICY[locale].sections)).toContain(
        '{email}',
      )
    }
  })

  it.each(LOCALES)('offers the same external resources (%s)', (locale) => {
    expect(PRIVACY_POLICY[locale].resources.map((r) => r.href)).toEqual(
      PRIVACY_POLICY.en.resources.map((r) => r.href),
    )
    for (const resource of PRIVACY_POLICY[locale].resources) {
      expect(resource.href).toMatch(/^(https:\/\/|\/terms$)/)
      expect(resource.label.length).toBeGreaterThan(0)
    }
  })

  it.each(LOCALES)('names every stored cookie and external service (%s)', (locale) => {
    const text = JSON.stringify(PRIVACY_POLICY[locale])
    for (const term of [
      'blendify_session',
      'oauth_state',
      'Spotify',
      'Last.fm',
      'Soundiiz',
      'Cloudflare',
      'Cloudflare Web Analytics',
      'Core Web Vitals',
      'Railway',
      'Google Fonts',
      'OpenAI',
      'Langfuse',
      'MusicBrainz',
      'open.spotify.com',
      'blendify_terms',
    ]) {
      expect(text).toContain(term)
    }
  })

  it.each(LOCALES)('avoids absolute privacy claims (%s)', (locale) => {
    const text = JSON.stringify(PRIVACY_POLICY[locale]).toLowerCase()
    for (const term of [
      'portfolio',
      '100%',
      'military',
      'gdpr',
      'ccpa',
      'lgpd',
      'anonymous',
      'anónimo',
      'anônimo',
    ]) {
      expect(text).not.toContain(term)
    }
  })

  it.each(LOCALES)('describes Create with AI without retention or training claims (%s)', (locale) => {
    const text = JSON.stringify(PRIVACY_POLICY[locale]).toLowerCase()
    expect(text).toContain('30')
    expect(text).toContain('openai')
    for (const term of [
      'zero retention',
      'no retention',
      'never stores',
      'does not train',
      'not used to train',
      'retención cero',
      'no entrena',
      'retenção zero',
      'não treina',
    ]) {
      expect(text).not.toContain(term)
    }
  })

  it.each([
    ['en', '09-25-2026'],
    ['es', '25/09/2026'],
    ['pt', '25/09/2026'],
  ] as const)('formats a policy date for %s', (locale, expected) => {
    expect(formatLegalDate(SAMPLE_ISO_DATE, locale)).toBe(expected)
  })

  it('formats the published updated date without leaking the ISO form', () => {
    expect(PRIVACY_POLICY_UPDATED).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(formatLegalDate(PRIVACY_POLICY_UPDATED, 'es')).not.toContain('-')
  })
})

describe('PRIVACY_POLICY reconciliation with the application', () => {
  it.each(LOCALES)('no longer promises automatic deletion after Spotify access is withdrawn (%s)', (locale) => {
    const text = JSON.stringify(PRIVACY_POLICY[locale])
    expect(text).not.toMatch(
      /(elimine|exclua|deletes) (the|la|a) (account|cuenta|conta) (tras|após|after)/i,
    )
    expect(text).not.toMatch(/or until Blendify deletes the account/)
    expect(text).not.toMatch(/hasta que Blendify elimine la cuenta/)
    expect(text).not.toMatch(/até o Blendify excluir a conta/)
  })

  it.each(LOCALES)('describes the 7-day deletion marker and the 5-day backup limit (%s)', (locale) => {
    const text = JSON.stringify(PRIVACY_POLICY[locale])
    expect(text).toContain('7 ')
    expect(text).toContain('5 ')
    expect(text).not.toContain('180')
    expect(text).toMatch(/internal identifier|identificador interno/)
  })

  it.each(LOCALES)('does not claim a self-service data export (%s)', (locale) => {
    const text = JSON.stringify(PRIVACY_POLICY[locale])
    expect(text).not.toMatch(/download your data|descargar tus datos|baixar seus dados/i)
  })

  it.each(LOCALES)('links to the Terms of Use and keeps the contact placeholder (%s)', (locale) => {
    expect(PRIVACY_POLICY[locale].resources.map((r) => r.href)).toContain('/terms')
    expect(JSON.stringify(PRIVACY_POLICY[locale].sections)).toContain('{email}')
  })

  it.each(LOCALES)('states that Blendify is not affiliated with Spotify (%s)', (locale) => {
    expect(JSON.stringify(PRIVACY_POLICY[locale].sections)).toMatch(
      /not affiliated|no está afiliado|não é afiliado/,
    )
  })

  it.each(LOCALES)('never states the on/off state of a feature (%s)', (locale) => {
    const text = JSON.stringify(PRIVACY_POLICY[locale]).toLowerCase()
    for (const term of ['currently disabled', 'actualmente deshabilitad', 'atualmente desativad']) {
      expect(text).not.toContain(term)
    }
  })
})
