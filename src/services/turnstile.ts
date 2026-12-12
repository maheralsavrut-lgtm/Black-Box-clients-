import type { SupportedLocale } from '../i18n/types';

export interface TurnstileRenderOptions {
  sitekey: string;
  theme?: 'light' | 'dark' | 'auto';
  language?: string;
  action?: string;
  appearance?: 'always' | 'execute' | 'interaction-only';
  size?: 'normal' | 'compact' | 'flexible';
  callback?: (token: string) => void;
  'expired-callback'?: () => void;
  'error-callback'?: (errorCode?: string) => void;
}

export interface TurnstileApi {
  render: (container: HTMLElement | string, options: TurnstileRenderOptions) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId?: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const TURNSTILE_SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

let scriptLoaderPromise: Promise<TurnstileApi> | null = null;

/**
 * Maps BLACK BOX Accounts' 7 supported UI locales to official Cloudflare Turnstile language codes.
 */
export function mapLocaleToTurnstileLanguage(locale: SupportedLocale): string {
  switch (locale) {
    case 'ar-EG':
      return 'ar';
    case 'en-US':
      return 'en';
    case 'fr-FR':
      return 'fr';
    case 'it-IT':
      return 'it';
    case 'ru-RU':
      return 'ru';
    case 'zh-CN':
      return 'zh-cn';
    case 'de-DE':
      return 'de';
    default:
      return 'en';
  }
}

export function loadTurnstileScript(): Promise<TurnstileApi> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Turnstile requires a browser environment.'));
  }

  if (window.turnstile && typeof window.turnstile.render === 'function') {
    return Promise.resolve(window.turnstile);
  }

  if (scriptLoaderPromise) {
    return scriptLoaderPromise;
  }

  scriptLoaderPromise = new Promise<TurnstileApi>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-bb-turnstile="true"]'
    );

    const resolveIfReady = () => {
      if (window.turnstile && typeof window.turnstile.render === 'function') {
        resolve(window.turnstile);
        return true;
      }
      return false;
    };

    if (existing) {
      if (resolveIfReady()) return;
      existing.addEventListener('load', () => {
        if (!resolveIfReady()) {
          scriptLoaderPromise = null;
          reject(new Error('Cloudflare Turnstile API unavailable after script load.'));
        }
      });
      existing.addEventListener('error', () => {
        scriptLoaderPromise = null;
        reject(new Error('Failed to load Cloudflare Turnstile script.'));
      });
      return;
    }

    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.dataset.bbTurnstile = 'true';

    script.onload = () => {
      if (!resolveIfReady()) {
        scriptLoaderPromise = null;
        reject(new Error('Cloudflare Turnstile global object failed to initialize.'));
      }
    };

    script.onerror = () => {
      script.remove();
      scriptLoaderPromise = null;
      reject(new Error('Failed to load Cloudflare Turnstile script.'));
    };

    document.head.appendChild(script);
  });

  return scriptLoaderPromise;
}
