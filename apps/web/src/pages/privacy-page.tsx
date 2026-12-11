import { LegalDocumentView } from '@/components/legal/legal-document-view'
import {
  PRIVACY_POLICY,
  PRIVACY_POLICY_UPDATED,
} from './privacy-policy-content'

export function PrivacyPage() {
  return (
    <LegalDocumentView
      documents={PRIVACY_POLICY}
      updatedIso={PRIVACY_POLICY_UPDATED}
    />
  )
}
