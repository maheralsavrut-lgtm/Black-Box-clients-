export type ErrorPageCode =
  | '400'
  | '401'
  | '403'
  | '404'
  | '408'
  | '409'
  | '422'
  | '429'
  | '500'
  | '502'
  | '503'
  | '504'
  | 'unexpected'
  | 'offline';

export type ErrorMotionProfile =
  | 'syntax-shift'
  | 'auth-lock'
  | 'shield-deny'
  | 'void-drift'
  | 'timeout-orbit'
  | 'state-collision'
  | 'validation-skew'
  | 'rate-throttle'
  | 'core-fault'
  | 'gateway-split'
  | 'maintenance-standby'
  | 'gateway-lag'
  | 'unexpected-surge'
  | 'offline-sleep';

export interface ErrorCatalogMeta {
  code: ErrorPageCode;
  displayCode: string;
  httpStatus: number;
  isRetryable: boolean;
  motionProfile: ErrorMotionProfile;
  accentHex: string;
}

export const ERROR_CODES: readonly ErrorPageCode[] = [
  '400',
  '401',
  '403',
  '404',
  '408',
  '409',
  '422',
  '429',
  '500',
  '502',
  '503',
  '504',
  'unexpected',
  'offline',
] as const;

export const RETRYABLE_ERROR_CODES: ReadonlySet<ErrorPageCode> = new Set<ErrorPageCode>([
  '408',
  '429',
  '500',
  '502',
  '503',
  '504',
  'unexpected',
  'offline',
]);

export const ERROR_CATALOG_META: Record<ErrorPageCode, ErrorCatalogMeta> = {
  '400': {
    code: '400',
    displayCode: '400',
    httpStatus: 400,
    isRetryable: false,
    motionProfile: 'syntax-shift',
    accentHex: '#60A5FA',
  },
  '401': {
    code: '401',
    displayCode: '401',
    httpStatus: 401,
    isRetryable: false,
    motionProfile: 'auth-lock',
    accentHex: '#3B82F6',
  },
  '403': {
    code: '403',
    displayCode: '403',
    httpStatus: 403,
    isRetryable: false,
    motionProfile: 'shield-deny',
    accentHex: '#2563EB',
  },
  '404': {
    code: '404',
    displayCode: '404',
    httpStatus: 404,
    isRetryable: false,
    motionProfile: 'void-drift',
    accentHex: '#94A3B8',
  },
  '408': {
    code: '408',
    displayCode: '408',
    httpStatus: 408,
    isRetryable: true,
    motionProfile: 'timeout-orbit',
    accentHex: '#60A5FA',
  },
  '409': {
    code: '409',
    displayCode: '409',
    httpStatus: 409,
    isRetryable: false,
    motionProfile: 'state-collision',
    accentHex: '#3B82F6',
  },
  '422': {
    code: '422',
    displayCode: '422',
    httpStatus: 422,
    isRetryable: false,
    motionProfile: 'validation-skew',
    accentHex: '#93C5FD',
  },
  '429': {
    code: '429',
    displayCode: '429',
    httpStatus: 429,
    isRetryable: true,
    motionProfile: 'rate-throttle',
    accentHex: '#3B82F6',
  },
  '500': {
    code: '500',
    displayCode: '500',
    httpStatus: 500,
    isRetryable: true,
    motionProfile: 'core-fault',
    accentHex: '#2563EB',
  },
  '502': {
    code: '502',
    displayCode: '502',
    httpStatus: 502,
    isRetryable: true,
    motionProfile: 'gateway-split',
    accentHex: '#60A5FA',
  },
  '503': {
    code: '503',
    displayCode: '503',
    httpStatus: 503,
    isRetryable: true,
    motionProfile: 'maintenance-standby',
    accentHex: '#94A3B8',
  },
  '504': {
    code: '504',
    displayCode: '504',
    httpStatus: 504,
    isRetryable: true,
    motionProfile: 'gateway-lag',
    accentHex: '#3B82F6',
  },
  unexpected: {
    code: 'unexpected',
    displayCode: 'ERR_UNEXPECTED',
    httpStatus: 500,
    isRetryable: true,
    motionProfile: 'unexpected-surge',
    accentHex: '#3B82F6',
  },
  offline: {
    code: 'offline',
    displayCode: 'OFFLINE',
    httpStatus: 503,
    isRetryable: true,
    motionProfile: 'offline-sleep',
    accentHex: '#64748B',
  },
};

export function isValidErrorPageCode(value: string | undefined | null): value is ErrorPageCode {
  if (!value) return false;
  return Object.prototype.hasOwnProperty.call(ERROR_CATALOG_META, value.toLowerCase());
}

export function normalizeErrorPageCode(value: string | undefined | null): ErrorPageCode {
  const lower = (value || '').trim().toLowerCase();
  return isValidErrorPageCode(lower) ? lower : '404';
}
