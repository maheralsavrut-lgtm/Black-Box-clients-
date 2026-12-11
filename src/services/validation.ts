export const RESERVED_USERNAMES = new Set<string>([
  'api',
  'admin',
  'administrator',
  'root',
  'system',
  'support',
  'help',
  'security',
  'privacy',
  'terms',
  'legal',
  'about',
  'contact',
  'login',
  'logout',
  'signup',
  'signin',
  'register',
  'auth',
  'oauth',
  'authorize',
  'callback',
  'dashboard',
  'settings',
  'profile',
  'account',
  'accounts',
  'username',
  'usernames',
  'sessions',
  'products',
  'preferences',
  'wallet',
  'bx',
  'store',
  'bbstore',
  'official',
  'bbtech',
  'doki',
  'tune',
  'graphia',
  'motion',
]);

export type UsernameValidationReason =
  | 'empty'
  | 'too_short'
  | 'too_long'
  | 'invalid_chars'
  | 'edge_separator'
  | 'consecutive_separators'
  | 'reserved';

export interface UsernameValidationResult {
  valid: boolean;
  normalized: string;
  reason?: UsernameValidationReason;
}

const CONSECUTIVE_SEPARATOR_PATTERN = /(?:[._-]{2})/;
const USERNAME_ALLOWED_CHARS = /^[a-z0-9._-]+$/;
const EDGE_SEPARATOR_PATTERN = /^[._-]|[._-]$/;

export function normalizeUsername(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/\s+/g, '');
}

export function validateUsername(raw: string): UsernameValidationResult {
  const normalized = normalizeUsername(raw);
  if (!normalized) {
    return { valid: false, normalized, reason: 'empty' };
  }
  if (normalized.length < 3) {
    return { valid: false, normalized, reason: 'too_short' };
  }
  if (normalized.length > 30) {
    return { valid: false, normalized, reason: 'too_long' };
  }
  if (!USERNAME_ALLOWED_CHARS.test(normalized)) {
    return { valid: false, normalized, reason: 'invalid_chars' };
  }
  if (EDGE_SEPARATOR_PATTERN.test(normalized)) {
    return { valid: false, normalized, reason: 'edge_separator' };
  }
  if (CONSECUTIVE_SEPARATOR_PATTERN.test(normalized)) {
    return { valid: false, normalized, reason: 'consecutive_separators' };
  }
  if (RESERVED_USERNAMES.has(normalized)) {
    return { valid: false, normalized, reason: 'reserved' };
  }
  return { valid: true, normalized };
}

export function isValidDisplayName(name: string): boolean {
  const trimmed = String(name || '').trim();
  return trimmed.length >= 1 && trimmed.length <= 80;
}

export function isValidEmail(email: string): boolean {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized || normalized.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized);
}

export function normalizeCanonicalEmail(email: string): string {
  const trimmed = String(email || '').trim().toLowerCase();
  const parts = trimmed.split('@');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error('Invalid email address');
  }
  const [local, domainRaw] = parts;
  const domain = domainRaw === 'googlemail.com' ? 'gmail.com' : domainRaw;
  return `${local}@${domain}`;
}

const ACCOUNT_ID_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';

export function generateSystemAccountId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < 8; i += 1) {
    suffix += ACCOUNT_ID_ALPHABET[bytes[i] % ACCOUNT_ID_ALPHABET.length];
  }
  return `bb-${suffix}`;
}

export function generateUsernameSuggestions(displayName?: string | null, email?: string | null): string[] {
  const candidates: string[] = [];
  const emailLocal = String(email || '').split('@')[0] || '';
  const cleanBase = (input: string) =>
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^[._-]+|[._-]+$/g, '')
      .replace(/[._-]{2,}/g, '.')
      .slice(0, 22);

  const fromName = cleanBase(displayName || '');
  const fromEmail = cleanBase(emailLocal);

  const seeds = [fromName, fromEmail, fromName ? `${fromName}.bb` : '', fromEmail ? `${fromEmail}1` : ''].filter(Boolean);
  for (const seed of seeds) {
    if (validateUsername(seed).valid && !candidates.includes(seed)) {
      candidates.push(seed);
    }
    const suffix = Math.floor(10 + Math.random() * 89);
    const withNum = `${seed.slice(0, 24)}${suffix}`;
    if (validateUsername(withNum).valid && !candidates.includes(withNum)) {
      candidates.push(withNum);
    }
    if (candidates.length >= 4) break;
  }

  while (candidates.length < 3) {
    const id = generateSystemAccountId().replace('-', '');
    if (validateUsername(id).valid && !candidates.includes(id)) {
      candidates.push(id);
    }
  }

  return candidates.slice(0, 4);
}

export function buildPublicProfileUrl(username: string): string {
  const normalized = normalizeUsername(username);
  return `https://accounts.bbtech.cloud/${encodeURIComponent(normalized)}`;
}
