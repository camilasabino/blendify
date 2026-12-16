import { TERMS_VERSION } from '@melofuse/contracts'
import { GENERAL_CONTACT_EMAIL } from '@/components/legal/legal-document'
import { LegalDocumentView } from '@/components/legal/legal-document-view'
import { TERMS_OF_USE, TERMS_OF_USE_EFFECTIVE } from './terms-of-use-content'

export function TermsPage() {
  return (
    <LegalDocumentView
      documents={TERMS_OF_USE}
      contactEmail={GENERAL_CONTACT_EMAIL}
      updatedIso={TERMS_OF_USE_EFFECTIVE}
      version={TERMS_VERSION}
    />
  )
}
