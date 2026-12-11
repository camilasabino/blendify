import { TERMS_VERSION } from '@blendify/contracts'
import { formatLegalDate, type LegalDocument } from '@/components/legal/legal-document'
import { LOCALES } from '@/i18n/messages'
import { TERMS_OF_USE, TERMS_OF_USE_EFFECTIVE } from './terms-of-use-content'

function shape(document: LegalDocument) {
  return document.sections.map((section) =>
    section.body.map((block) =>
      typeof block === 'string' ? 'paragraph' : block.length,
    ),
  )
}

describe('TERMS_OF_USE', () => {
  it('covers the same sections and blocks in every locale', () => {
    for (const locale of LOCALES) {
      expect(shape(TERMS_OF_USE[locale])).toEqual(shape(TERMS_OF_USE.en))
      expect(TERMS_OF_USE[locale].updated).toContain('{version}')
      expect(TERMS_OF_USE[locale].updated).toContain('{date}')
      expect(TERMS_OF_USE[locale].contactLink).toContain('{email}')
    }
  })

  it.each(LOCALES)('offers the same resources and links to the Privacy Policy (%s)', (locale) => {
    expect(TERMS_OF_USE[locale].resources.map((r) => r.href)).toEqual(
      TERMS_OF_USE.en.resources.map((r) => r.href),
    )
    expect(TERMS_OF_USE[locale].resources.map((r) => r.href)).toContain('/privacy')
  })

  it.each(LOCALES)('contains the verified contact placeholder and no invented company data (%s)', (locale) => {
    const text = JSON.stringify(TERMS_OF_USE[locale])
    expect(text).toContain('{email}')
    for (const term of ['S.A.', 'S.R.L.', 'Ltda', 'LLC', 'Inc.', 'CUIT', 'CNPJ']) {
      expect(text).not.toContain(term)
    }
  })

  it.each(LOCALES)('states the non-affiliation with Spotify (%s)', (locale) => {
    expect(JSON.stringify(TERMS_OF_USE[locale])).toMatch(
      /not affiliated|no está afiliado|não é afiliado/,
    )
  })

  describe('Spotify minimum provisions', () => {
    const PROVISIONS: Record<string, RegExp[]> = {
      en: [
        /warranty[^"]*on Spotify’s behalf/i,
        /implied warranties/i,
        /derivative works/i,
        /reverse engineer/i,
        /except to the extent that applicable law allows/i,
        /Blendify, not Spotify, is responsible/i,
        /not liable to you/i,
        /third-party beneficiary/i,
      ],
      es: [
        /en nombre de Spotify/i,
        /garantías y condiciones implícitas/i,
        /obras derivadas/i,
        /ingeniería inversa/i,
        /salvo en la medida en que la ley aplicable/i,
        /Blendify, y no Spotify, es responsable/i,
        /Spotify no responde ante ti/i,
        /beneficiario tercero/i,
      ],
      pt: [
        /em nome do Spotify/i,
        /garantias e condições implícitas/i,
        /obras derivadas/i,
        /engenharia reversa/i,
        /exceto na medida em que a lei aplicável/i,
        /O Blendify, e não o Spotify, é responsável/i,
        /o Spotify não responde perante você/i,
        /beneficiário terceiro/i,
      ],
    }

    it.each(LOCALES)('contains every minimum provision (%s)', (locale) => {
      const text = JSON.stringify(TERMS_OF_USE[locale])
      for (const provision of PROVISIONS[locale]) {
        expect(text).toMatch(provision)
      }
    })

    it.each(LOCALES)('does not restrict Blendify’s own source code (%s)', (locale) => {
      const text = JSON.stringify(TERMS_OF_USE[locale])
      expect(text).toMatch(/source code|código fuente|código-fonte/)
      expect(text).not.toMatch(/open[- ]source|código abierto|código aberto/i)
    })
  })

  it('publishes a version and an effective date in the same ISO form', () => {
    expect(TERMS_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(TERMS_OF_USE_EFFECTIVE).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(TERMS_OF_USE_EFFECTIVE >= TERMS_VERSION).toBe(true)
    expect(formatLegalDate(TERMS_OF_USE_EFFECTIVE, 'es')).not.toContain('-')
  })
})
