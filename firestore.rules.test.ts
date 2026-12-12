import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  RESERVED_USERNAMES,
  validateUsername,
  generateSystemAccountId,
  generateUsernameSuggestions,
  normalizeCanonicalEmail,
  isValidDisplayName,
} from './src/services/validation';

describe('Validation Helpers & Firestore Security Rules Invariants', () => {
  it('enforces username rules and blocks all 42 reserved usernames including doki and bbstore', () => {
    expect(RESERVED_USERNAMES.size).toBe(42);
    expect(RESERVED_USERNAMES.has('doki')).toBe(true);
    expect(RESERVED_USERNAMES.has('bbstore')).toBe(true);

    expect(validateUsername('ab').reason).toBe('too_short');
    expect(validateUsername('a'.repeat(31)).reason).toBe('too_long');
    expect(validateUsername('bad user!').reason).toBe('invalid_chars');
    expect(validateUsername('.leading').reason).toBe('edge_separator');
    expect(validateUsername('trailing-').reason).toBe('edge_separator');
    expect(validateUsername('a..b').reason).toBe('consecutive_separators');
    expect(validateUsername('a._b').reason).toBe('consecutive_separators');
    expect(validateUsername('admin').reason).toBe('reserved');
    expect(validateUsername('doki').reason).toBe('reserved');
    expect(validateUsername('bbstore').reason).toBe('reserved');

    const valid = validateUsername('  @Maher.Dev_01 ');
    expect(valid.valid).toBe(true);
    expect(valid.normalized).toBe('maher.dev_01');
  });

  it('generates unambiguous bb-xxxxxxxx system IDs', () => {
    const id = generateSystemAccountId();
    expect(id).toMatch(/^bb-[2-9a-hjkmnp-z]{8}$/);
  });

  it('generates valid non-reserved username suggestions', () => {
    const suggestions = generateUsernameSuggestions('Black Box Admin', 'maher@example.com');
    expect(suggestions.length).toBeGreaterThanOrEqual(3);
    for (const s of suggestions) {
      expect(validateUsername(s).valid).toBe(true);
    }
  });

  it('normalizes googlemail.com to gmail.com canonically', () => {
    expect(normalizeCanonicalEmail('  User.Name@GoogleMail.com ')).toBe('user.name@gmail.com');
    expect(normalizeCanonicalEmail('Test@Example.ORG')).toBe('test@example.org');
  });

  it('validates display names between 1 and 80 chars', () => {
    expect(isValidDisplayName('')).toBe(false);
    expect(isValidDisplayName('   ')).toBe(false);
    expect(isValidDisplayName('a'.repeat(81))).toBe(false);
    expect(isValidDisplayName('Maher Al-Savrut')).toBe(true);
  });

  it('verifies firestore.rules enforces global default deny, verified-email writes, strict UID isolation, immutable admin fields, and legacy lockdown', () => {
    const rules = fs.readFileSync(path.join(process.cwd(), 'firestore.rules'), 'utf8');
    expect(rules).toContain("rules_version = '2';");
    expect(rules).toContain('match /{document=**} {\n      allow read, write: if false;\n    }');
    expect(rules).toContain('request.auth.token.email_verified == true');
    expect(rules).toContain("request.auth.token.firebase.sign_in_provider in ['facebook.com', 'github.com']");
    expect(rules).toContain('match /users/{userId}');
    expect(rules).toContain('match /auth_identities/{providerId}');
    expect(rules).toContain('match /sessions/{sessionId}');
    expect(rules).toContain('match /restrictions/{restrictionId}');
    expect(rules).toContain('match /audit_logs/{eventId}');
    expect(rules).toContain('match /product_authorizations/{productId} {\n        allow read, write: if false;\n      }');
    expect(rules).toContain('match /product_sessions/{productSessionId} {\n        allow read, write: if false;\n      }');
    expect(rules).toContain('match /ecosystem_products/{appId} {\n      allow read, write: if false;\n    }');
    expect(rules).toContain('match /public_profiles/{username}');
    expect(rules).toContain('allow list: if false;');
    expect(rules).toContain("!next.diff(prev).affectedKeys().hasAny([");
    expect(rules).toContain("'role', 'permissions', 'balance'");
    expect(rules).toContain("existing().uid == null || existing().uid == ''");
    expect(rules).toContain('!(existing().createdAt is timestamp)');
    expect(rules).toContain('match /gift_codes/{codeId}');
    expect(rules).toContain('match /verification_requests/{requestId}');
    expect(rules).toContain('match /admin_logs/{logId}');
    expect(rules).toContain('match /verification_tokens/{tokenId}');

    const storeSrc = fs.readFileSync(path.join(process.cwd(), 'src/services/firestoreAccountStore.ts'), 'utf8');
    expect(storeSrc).toContain("endReason: 'session_expired'");
    expect(storeSrc).toContain('SESSION_EXPIRED');
    expect(storeSrc).toContain('limit(50)');
  });

  it('verifies firebase-blueprint.json models UID-anchored Firebase collections and retained legacy collections without custom OAuth token tables', () => {
    const blueprint = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'firebase-blueprint.json'), 'utf8'));
    const requiredPaths = [
      '/users/{userId}',
      '/users/{userId}/auth_identities/{provider}',
      '/users/{userId}/sessions/{sessionId}',
      '/users/{userId}/restrictions/{restrictionId}',
      '/users/{userId}/audit_logs/{eventId}',
      '/users/{userId}/product_authorizations/{productId}',
      '/users/{userId}/product_sessions/{productSessionId}',
      '/reserved_usernames/{username}',
      '/public_profiles/{username}',
      '/ecosystem_products/{appId}',
      '/gift_codes/{codeId}',
      '/verification_requests/{requestId}',
      '/admin_logs/{logId}',
      '/sub_admins/{adminId}',
      '/transactions/{txId}',
      '/verification_tokens/{tokenId}',
    ];
    for (const p of requiredPaths) {
      expect(blueprint.firestore[p]).toBeDefined();
    }
    expect(blueprint.firestore['/ecosystem_products/{appId}'].schema).toBe('LegacyRetainedRecord');
    expect(blueprint.firestore['/users/{userId}/product_authorizations/{productId}'].schema).toBe('LegacyRetainedRecord');
    expect(blueprint.firestore['/users/{userId}/product_sessions/{productSessionId}'].schema).toBe('LegacyRetainedRecord');
    expect(blueprint.firestore['/oauth_states/{stateId}']).toBeUndefined();
    expect(blueprint.firestore['/ecosystem_codes/{codeId}']).toBeUndefined();
  });

  it('verifies .env.example and codebase do not rely on SESSION_SECRET or legacy OAuth client secrets', () => {
    const envExample = fs.readFileSync(path.join(process.cwd(), '.env.example'), 'utf8');
    expect(envExample).not.toContain('SESSION_SECRET');
    expect(envExample).not.toContain('GOOGLE_CLIENT_SECRET');
    expect(envExample).not.toContain('FACEBOOK_APP_SECRET');
    expect(envExample).not.toContain('GITHUB_CLIENT_SECRET');
    expect(fs.existsSync(path.join(process.cwd(), 'server/oauthProviders.ts'))).toBe(false);
  });
});
