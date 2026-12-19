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
      'melofuse_session',
      'oauth_state',
      'Spotify',
      'Last.fm',
      'Soundiiz',
      'Cloudflare',
      'Cloudflare Web Analytics',
      'Core Web Vitals',
      'Railway',
      'OpenAI',
      'Langfuse',
      'MusicBrainz',
      'open.spotify.com',
      'melofuse_terms',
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
    expect(text).not.toMatch(/or until Melofuse deletes the account/)
    expect(text).not.toMatch(/hasta que Melofuse elimine la cuenta/)
    expect(text).not.toMatch(/até o Melofuse excluir a conta/)
  })

  it.each([
    ['en', 'your display name and your profile image', 'Spotify user ID'],
    ['es', 'tu nombre visible y tu imagen de perfil', 'ID de usuario de Spotify'],
    ['pt', 'seu nome de exibição e sua imagem de perfil', 'ID de usuário do Spotify'],
  ] as const)('says what a rejected authorization removes and what stays (%s)', (locale, removed, kept) => {
    const rejection = PRIVACY_POLICY[locale].sections
      .flatMap((section) => section.body)
      .flat()
      .find((block) => block.includes('spotify.com/account/apps') && block.includes(removed))
    expect(rejection).toContain(kept)
    expect(rejection).toContain('{email}')
  })

  it.each([
    ['en', 'within 5 days', 'cannot be recovered', 'new, empty account'],
    ['es', 'en un plazo de 5 días', 'no se pueden recuperar', 'cuenta nueva y vacía'],
    ['pt', 'em até 5 dias', 'não podem ser recuperadas', 'conta nova e vazia'],
  ] as const)('says that a reported disconnection deletes the whole account (%s)', (locale, deadline, loss, restart) => {
    const report = PRIVACY_POLICY[locale].sections
      .flatMap((section) => section.body)
      .flat()
      .find((block) => block.includes(deadline))
    expect(report).toContain('{email}')
    expect(report).toContain(loss)
    expect(report).toContain(restart)
  })

  it.each([
    ['en', 'Spotify explicitly informs', 'on its own is not such a notice', 'without asking you first'],
    ['es', 'Spotify informa expresamente', 'por sí sola, no es ese aviso', 'sin consultarte antes'],
    ['pt', 'o Spotify informar expressamente', 'por si só, não é esse aviso', 'sem consultar você antes'],
  ] as const)('separates a confirmed revocation from a rejection (%s)', (locale, notice, rejection, later) => {
    const text = JSON.stringify(PRIVACY_POLICY[locale])
    expect(text).toContain(notice)
    expect(text).toContain(rejection)
    expect(text).toContain(later)
  })

  it.each(LOCALES)('does not claim it can tell why an authorization stopped working (%s)', (locale) => {
    const text = JSON.stringify(PRIVACY_POLICY[locale])
    expect(text).not.toMatch(/can tell when it has expired|para saber si venció|para saber se ele expirou/)
  })

  it.each([
    ['en', 'can still be stored until Melofuse clears them'],
    ['es', 'pueden seguir guardados hasta que Melofuse los limpie'],
    ['pt', 'ainda podem estar guardados até o Melofuse limpá-los'],
  ] as const)('does not claim that earlier rejections are already erased (%s)', (locale, pending) => {
    expect(JSON.stringify(PRIVACY_POLICY[locale])).toContain(pending)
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

  it.each(LOCALES)('states that Melofuse is not affiliated with Spotify (%s)', (locale) => {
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
