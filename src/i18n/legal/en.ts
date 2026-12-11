import type { LegalLocaleBundle, LegalSection } from '../types';

function makeSections(prefix: 'privacy' | 'terms'): LegalSection[] {
  if (prefix === 'privacy') {
    return [
      { id: 'section-1', title: '1. Scope & Identity Controller', paragraphs: ['BLACK BOX Accounts ("we", "our", "BLACK BOX Technology") operates the standalone identity, authentication, and session management portal exclusively at accounts.bbtech.cloud.'] },
      { id: 'section-2', title: '2. Establishment Status & Governance', paragraphs: ['BLACK BOX Technology is currently in formal establishment (ESTABLISHMENT IN PROCESS). All technical operations, authentication flows, and user privacy commitments described herein are actively maintained and enforced by the BLACK BOX Technology operations team.'] },
      { id: 'section-3', title: '3. Information We Collect via OAuth Providers', paragraphs: ['We support passwordless authentication exclusively via Google, Facebook, and GitHub. When you sign in, we collect only your verified primary email address, provider user identifier, display name, and public avatar URL where provided.'], bullets: ['No passwords are collected, stored, or processed.', 'Unverified email logins are automatically rejected to protect account integrity.'] },
      { id: 'section-4', title: '4. Canonical Email Unification & Linking', paragraphs: ['To prevent fragmented accounts, canonical verified emails (such as normalizing googlemail.com to gmail.com) automatically link compatible Google, Facebook, and GitHub logins into a single unified BLACK BOX account record.'] },
      { id: 'section-5', title: '5. Session, Device & Browser Telemetry', paragraphs: ['Every active sign-in records session metadata necessary for security monitoring and user-controlled session revocation, including IP address, parsed operating system, browser name and major version, device type, creation time, expiration, and browser/device client signatures.'] },
      { id: 'section-6', title: '6. Public Profile Isolation (Zero-PII)', paragraphs: ['Your public profile page (/{username}) exposes strictly your display name, active @username, and update timestamp. Email addresses, OAuth provider IDs, IP addresses, session identifiers, and internal account IDs are never exposed publicly.'] },
      { id: 'section-7', title: '7. Independent Account Access', paragraphs: ['BLACK BOX Accounts operates exclusively as a standalone account portal at accounts.bbtech.cloud. Your authentication state and session controls are scoped strictly to this portal.'] },
      { id: 'section-8', title: '8. Authentication Persistence & Browser Storage', paragraphs: ['Authentication state and ID token lifecycle are managed securely by the official Firebase Authentication SDK. Local browser storage is used solely for non-sensitive UI language, theme preferences, and local client identifiers used for security restrictions.'] },
      { id: 'section-9', title: '9. Security Restrictions & Audit Logs', paragraphs: ['When you block a browser or device, client signatures are retained to reject unauthorized future logins until you explicitly lift the restriction. Security audit events record redacted operational timestamps and reasons without storing raw secrets or tokens.'] },
      { id: 'section-10', title: '10. Username Reservation Retention', paragraphs: ['When you change your @username, your previous handle remains reserved exclusively to your account to protect you against impersonation.'] },
      { id: 'section-11', title: '11. Account Deletion & Data Erasure', paragraphs: ['You may permanently delete your account at any time from Security Settings after recent re-authentication within 15 minutes and typing "DELETE". Deletion removes linked social identities, active sessions, security restrictions, and reserved usernames while retaining anonymized audit records with null user references.'] },
      { id: 'section-12', title: '12. Policy Updates & Notifications', paragraphs: ['Material updates to this Privacy Policy take effect upon publication on this page with an updated effective date.'] },
      { id: 'section-13', title: '13. Contact Information', paragraphs: ['For privacy inquiries or data protection requests, contact BLACK BOX Technology Support at support@bbtech.cloud or +20 01275685610.'] },
    ];
  }

  return [
    { id: 'section-1', title: '1. Acceptance of Terms', paragraphs: ['By accessing or using BLACK BOX Accounts (accounts.bbtech.cloud), you agree to be bound by these Terms of Use and our Privacy Policy.'] },
    { id: 'section-2', title: '2. Operator Notice', paragraphs: ['BLACK BOX Technology operates this platform while formal corporate establishment is in process (ESTABLISHMENT IN PROCESS).'] },
    { id: 'section-3', title: '3. Eligibility & Verified Social Identity', paragraphs: ['Access requires a valid Google, Facebook, or GitHub account with a verified primary email address. Accounts without verified email claims cannot authenticate.'] },
    { id: 'section-4', title: '4. Unified Account Ownership', paragraphs: ['All social providers authenticated with the same canonical verified email map to one unified account. You are responsible for maintaining the security of your upstream Google, Facebook, and GitHub credentials.'] },
    { id: 'section-5', title: '5. Public Usernames & Prohibited Handles', paragraphs: ['Usernames must comply with formatting rules (3–30 characters) and may not impersonate others or claim system-reserved handles. We reserve the right to reclaim or suspend abusive handles.'] },
    { id: 'section-6', title: '6. Account Controls & Security', paragraphs: ['You control your public handle, display name, linked OAuth identities, and security preferences directly inside BLACK BOX Accounts.'] },
    { id: 'section-7', title: '7. Session Control & Self-Service Blocking', paragraphs: ['You may sign out individual sessions, log out everywhere, or block specific browsers and devices at any time.'] },
    { id: 'section-8', title: '8. Acceptable Use & Security Integrity', paragraphs: ['You agree not to probe, bypass origin or authentication protections, replay revoked tokens, or scrape user endpoints.'] },
    { id: 'section-9', title: '9. Account Suspension or Termination', paragraphs: ['We may suspend or terminate access if abusive automation, fraud, impersonation, or security tampering is detected.'] },
    { id: 'section-10', title: '10. Voluntary Account Deletion', paragraphs: ['You may permanently delete your account in Security Settings after recent re-authentication. Deletion is immediate and irreversible.'] },
    { id: 'section-11', title: '11. Service Availability & Disclaimers', paragraphs: ['BLACK BOX Accounts is provided on an "as-is" and "as-available" basis while continuous security and reliability enhancements are rolled out.'] },
    { id: 'section-12', title: '12. Limitation of Liability', paragraphs: ['To the maximum extent permitted by applicable law, BLACK BOX Technology is not liable for indirect or consequential damages arising from third-party OAuth provider outages or user-initiated session revocations.'] },
    { id: 'section-13', title: '13. Support & Governing Contact', paragraphs: ['Questions regarding these Terms of Use may be directed to support@bbtech.cloud or +20 01275685610.'] },
  ];
}

export const enLegal: LegalLocaleBundle = {
  privacyPolicy: {
    title: 'Privacy Policy',
    subtitle: 'How BLACK BOX Technology collects, unifies, protects, and isolates identity data across BLACK BOX Accounts.',
    effectiveDateLabel: 'Effective Date',
    effectiveDate: 'December 2, 2026',
    lastUpdatedLabel: 'Last Updated',
    lastUpdated: 'December 2, 2026',
    tocTitle: 'Table of Contents',
    sections: makeSections('privacy'),
  },
  termsOfUse: {
    title: 'Terms of Use',
    subtitle: 'Rules governing unified identity access, session controls, and account security on BLACK BOX Accounts.',
    effectiveDateLabel: 'Effective Date',
    effectiveDate: 'December 2, 2026',
    lastUpdatedLabel: 'Last Updated',
    lastUpdated: 'December 2, 2026',
    tocTitle: 'Table of Contents',
    sections: makeSections('terms'),
  },
};
