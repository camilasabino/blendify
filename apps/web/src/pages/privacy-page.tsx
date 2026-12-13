import { PRIVACY_CONTACT_EMAIL } from '@/components/legal/legal-document'
import { LegalDocumentView } from '@/components/legal/legal-document-view'
import {
  PRIVACY_POLICY,
  PRIVACY_POLICY_UPDATED,
} from './privacy-policy-content'

export function PrivacyPage() {
  return (
    <LegalDocumentView
      documents={PRIVACY_POLICY}
      contactEmail={PRIVACY_CONTACT_EMAIL}
      updatedIso={PRIVACY_POLICY_UPDATED}
    />
  )
}
