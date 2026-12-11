import React from 'react';
import { useI18n } from '../context/I18nContext';
import { getTermsOfUse } from '../i18n/legal';
import { LegalDocumentView } from './PrivacyPolicyPage';

export const TermsOfUsePage: React.FC = () => {
  const { locale } = useI18n();
  const doc = getTermsOfUse(locale);
  return <LegalDocumentView doc={doc} />;
};
