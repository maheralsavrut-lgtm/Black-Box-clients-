import type { LegalLocaleBundle, SupportedLocale } from '../types';
import { arLegal } from './ar';
import { enLegal } from './en';
import { frLegal } from './fr';
import { itLegal } from './it';
import { ruLegal } from './ru';
import { zhLegal } from './zh';
import { deLegal } from './de';

export const LEGAL_BUNDLES: Record<SupportedLocale, LegalLocaleBundle> = {
  'ar-EG': arLegal,
  'en-US': enLegal,
  'fr-FR': frLegal,
  'it-IT': itLegal,
  'ru-RU': ruLegal,
  'zh-CN': zhLegal,
  'de-DE': deLegal,
};

export function getPrivacyPolicy(locale: SupportedLocale) {
  return (LEGAL_BUNDLES[locale] || LEGAL_BUNDLES['en-US']).privacyPolicy;
}

export function getTermsOfUse(locale: SupportedLocale) {
  return (LEGAL_BUNDLES[locale] || LEGAL_BUNDLES['en-US']).termsOfUse;
}
