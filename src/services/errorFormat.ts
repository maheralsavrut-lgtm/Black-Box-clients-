import type { SupportedLocale, TranslationDictionary } from '../i18n/types';

function readErrorCode(err: unknown): string {
  if (!err || typeof err !== 'object') return '';
  const code = (err as { code?: unknown }).code;
  return typeof code === 'string' ? code.trim() : '';
}

export function formatAppErrorMessage(
  err: unknown,
  t: TranslationDictionary,
  locale: SupportedLocale
): string {
  const isArabic = locale === 'ar-EG';
  const code = readErrorCode(err);

  if (code === 'UNVERIFIED_PROVIDER_EMAIL' || code === 'UNVERIFIED_EMAIL') {
    return t.errors.unverifiedEmail;
  }
  if (code === 'DEVICE_BLOCKED') return t.errors.deviceBlocked;
  if (code === 'BROWSER_BLOCKED') return t.errors.browserBlocked;
  if (code === 'REAUTH_REQUIRED') return t.errors.reauthRequired;
  if (code === 'USERNAME_TAKEN') return t.errors.usernameTaken;
  if (code === 'INVALID_DISPLAY_NAME') return t.errors.invalidDisplayName;
  if (code === 'TOKEN_REVOKED' || code === 'UNAUTHENTICATED') {
    return t.errors.unauthenticated;
  }
  if (code === 'INVALID_FIREBASE_TOKEN') {
    const rawMsg = err instanceof Error ? err.message : '';
    return isArabic
      ? 'تعذر التحقق من جلسة المصادقة في الخادم (INVALID_FIREBASE_TOKEN).'
      : `${rawMsg || t.errors.generic} (INVALID_FIREBASE_TOKEN)`;
  }
  if (code === 'ORIGIN_MISMATCH' || code === 'INVALID_ORIGIN' || code === 'ORIGIN_FORBIDDEN') {
    return isArabic
      ? `تم حظر الطلب بسبب عدم تطابق النطاق (${code}).`
      : `Request origin blocked (${code}).`;
  }
  if (
    code === 'CAPTCHA_REQUIRED' ||
    code === 'CAPTCHA_PASS_INVALID' ||
    code === 'CAPTCHA_PASS_USED' ||
    code === 'CAPTCHA_PASS_EXPIRED' ||
    code === 'CAPTCHA_VISITOR_INVALID' ||
    code === 'CAPTCHA_VISITOR_MISMATCH'
  ) {
    return t.captcha.requiredError;
  }
  if (
    code === 'OAUTH_ATTEMPT_EXPIRED' ||
    code === 'OAUTH_ATTEMPT_INVALID' ||
    code === 'OAUTH_ATTEMPT_USED'
  ) {
    return t.captcha.oauthAttemptExpiredError;
  }
  if (code === 'CAPTCHA_PROVIDER_MISMATCH') {
    return t.captcha.providerMismatchError;
  }
  if (code === 'CAPTCHA_EXPIRED') {
    return t.captcha.expiredError;
  }
  if (code === 'CAPTCHA_ATTEMPTS_EXCEEDED') {
    return t.captcha.attemptsExceededError;
  }
  if (code === 'CAPTCHA_INCORRECT') {
    return t.captcha.incorrectError;
  }
  if (code === 'INVALID_CAPTCHA_PAYLOAD' || code === 'INVALID_CAPTCHA_COORDINATES') {
    return t.captcha.bypassBlockedError;
  }
  if (code === 'RATE_LIMITED') {
    return t.captcha.rateLimitedError;
  }

  if (err instanceof Error || code) {
    const msg = err instanceof Error ? err.message || '' : '';
    const combined = `${code} ${msg}`.toLowerCase();

    if (combined.includes('auth/popup-blocked')) return t.auth.popupBlocked;
    if (
      combined.includes('auth/popup-closed-by-user') ||
      combined.includes('auth/cancelled-popup-request')
    ) {
      return t.auth.authCancelled;
    }
    if (combined.includes('auth/requires-recent-login')) return t.errors.reauthRequired;
    if (combined.includes('auth/unauthorized-domain')) {
      return isArabic
        ? 'هذا النطاق غير مضاف في النطاقات المصرح بها في إعدادات Firebase Authentication (auth/unauthorized-domain).'
        : 'This domain is not added to Firebase Authorized Domains (auth/unauthorized-domain).';
    }
    if (combined.includes('auth/operation-not-allowed')) {
      return isArabic
        ? 'مزود تسجيل الدخول هذا غير مفعّل في إعدادات Firebase Authentication (auth/operation-not-allowed).'
        : 'This sign-in provider is not enabled in Firebase Authentication (auth/operation-not-allowed).';
    }
    if (combined.includes('auth/invalid-credential')) {
      return isArabic
        ? 'بيانات اعتماد مزود الدخول غير صالحة أو منتهية الصلاحية (auth/invalid-credential).'
        : 'The provider credential is invalid or expired (auth/invalid-credential).';
    }
    if (combined.includes('auth/user-disabled')) {
      return isArabic
        ? 'تم تعطيل هذا الحساب في نظام المصادقة (auth/user-disabled).'
        : 'This account has been disabled (auth/user-disabled).';
    }
    if (combined.includes('auth/network-request-failed')) {
      return t.errors.networkError;
    }
    if (combined.includes('auth/internal-error')) {
      return isArabic
        ? 'حدث خطأ داخلي من مزود المصادقة. تأكد من إعدادات التطبيق في Firebase ووحدة تحكم المزود (auth/internal-error).'
        : 'Internal authentication provider error. Check Firebase and provider OAuth configuration (auth/internal-error).';
    }

    if (msg.trim().startsWith('{')) {
      try {
        const parsed = JSON.parse(msg) as { error?: string; operationType?: string; path?: string | null };
        const inner = String(parsed.error || '').toLowerCase();
        if (inner.includes('permission') || inner.includes('insufficient')) {
          return isArabic
            ? `رفضت قاعدة البيانات العملية بسبب صلاحيات Firestore (${parsed.operationType || 'write'}: permission-denied). تأكد من نشر firestore.rules وتوثيق البريد.`
            : `Database permission denied (${parsed.operationType || 'write'}: permission-denied). Ensure firestore.rules are deployed and email is verified.`;
        }
        if (inner.includes('offline') || inner.includes('unavailable')) {
          return isArabic
            ? 'تعذر الوصول إلى قاعدة بيانات Firestore حاليًا (firestore: unavailable).'
            : 'Firestore database is currently unavailable (firestore: unavailable).';
        }
        if (parsed.error) {
          return isArabic
            ? `حدث خطأ في قاعدة البيانات أثناء المزامنة (${parsed.operationType || 'op'}).`
            : `Database sync error (${parsed.operationType || 'op'}): ${parsed.error}`;
        }
      } catch {
        // fall through
      }
    }

    if (combined.includes('permission-denied') || combined.includes('missing or insufficient permissions')) {
      return isArabic
        ? 'رفضت قاعدة بيانات Firestore العملية (permission-denied). تأكد من نشر قواعد firestore.rules المحدثة.'
        : 'Firestore database permission denied (permission-denied).';
    }

    if (code && code.startsWith('auth/')) {
      return `${t.errors.generic} (${code})`;
    }

    if (code && err instanceof Error && msg && !msg.trim().startsWith('{')) {
      return msg;
    }
  }

  return t.errors.generic;
}
