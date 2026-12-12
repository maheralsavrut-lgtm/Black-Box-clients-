import fs from 'fs';
import path from 'path';
import { describe, it, expect } from 'vitest';
import {
  RESERVED_USERNAMES,
  validateUsername,
  generateSystemAccountId,
  generateUsernameSuggestions,
  normalizeCanonicalEmail,
  isValidDisplayName,
} from './src/services/validation';

const ROOT = process.cwd();
const rulesText = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
const blueprint = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase-blueprint.json'), 'utf8'));
const appletConfig = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase-applet-config.json'), 'utf8'));
const envExample = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8');

describe('Validation Helpers & Clean Firebase Schema Invariants', () => {
  it('enforces reserved handles and username formatting rules', () => {
    expect(RESERVED_USERNAMES.size).toBe(42);
    expect(validateUsername('ab').reason).toBe('too_short');
    expect(validateUsername('a'.repeat(31)).reason).toBe('too_long');
    expect(validateUsername('admin').reason).toBe('reserved');
    expect(validateUsername('bbtech').reason).toBe('reserved');
    expect(validateUsername('-badname').reason).toBe('edge_separator');
    expect(validateUsername('bad!name').reason).toBe('invalid_chars');
    expect(validateUsername('  @Maher.Dev_01 ').valid).toBe(true);
    expect(validateUsername('  @Maher.Dev_01 ').normalized).toBe('maher.dev_01');
  });

  it('generates unambiguous system IDs, username suggestions, and canonical emails', () => {
    expect(generateSystemAccountId()).toMatch(/^bb-[2-9a-hjkmnp-z]{8}$/);
    const suggestions = generateUsernameSuggestions('Maher Al-Savrut', 'maher@bbtech.cloud');
    expect(suggestions.length).toBeGreaterThanOrEqual(3);
    expect(suggestions.every((s) => validateUsername(s).valid)).toBe(true);
    expect(normalizeCanonicalEmail('User.Name@GoogleMail.com')).toBe('user.name@gmail.com');
    expect(isValidDisplayName('BLACK BOX User')).toBe(true);
    expect(isValidDisplayName('')).toBe(false);
    expect(isValidDisplayName('x'.repeat(81))).toBe(false);
  });

  it('targets only the brand-new Firebase project & non-default Firestore database', () => {
    expect(appletConfig.projectId).toBe('even-map-607pf');
    expect(appletConfig.authDomain).toBe('even-map-607pf.firebaseapp.com');
    expect(appletConfig.firestoreDatabaseId).toBe('ai-studio-641f7965-3045-4861-ab71-da75395c2cbd');
    expect(envExample).toContain('FIREBASE_PROJECT_ID=even-map-607pf');
    expect(envExample).not.toContain('black-box-c4847');
    expect(JSON.stringify(appletConfig)).not.toContain('black-box-c4847');
  });

  it('keeps firebase-blueprint.json strictly scoped to the 7 clean collections with zero legacy bloat', () => {
    const paths = Object.keys(blueprint.firestore).sort();
    expect(paths).toEqual([
      '/public_profiles/{username}',
      '/reserved_usernames/{username}',
      '/users/{userId}',
      '/users/{userId}/audit_logs/{eventId}',
      '/users/{userId}/auth_identities/{provider}',
      '/users/{userId}/restrictions/{restrictionId}',
      '/users/{userId}/sessions/{sessionId}',
    ]);

    const userProps = Object.keys(blueprint.entities.User.properties);
    for (const forbidden of ['role', 'permissions', 'balance', 'ordersCount', 'tier', 'loginSourceProductId']) {
      expect(userProps).not.toContain(forbidden);
    }

    const serialized = JSON.stringify(blueprint);
    for (const legacyName of [
      'maherHistory',
      'maherSettings',
      'gift_codes',
      'verification_requests',
      'admin_logs',
      'sub_admins',
      'transactions',
      'verification_tokens',
      'product_authorizations',
      'product_sessions',
      'ecosystem_products',
    ]) {
      expect(serialized).not.toContain(legacyName);
    }
  });
});

describe('Firestore Security Rules Hardening & Dirty Dozen Defenses', () => {
  it('enforces global default deny catch-all and blocks collection scraping', () => {
    expect(rulesText).toMatch(/match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
    expect(rulesText).toMatch(/match \/users\/\{userId\}[\s\S]*allow list: if false;/);
    expect(rulesText).toMatch(/match \/reserved_usernames\/\{username\}[\s\S]*allow list: if false;/);
    expect(rulesText).toMatch(/match \/public_profiles\/\{username\}[\s\S]*allow list: if false;/);
  });

  it('requires verified email on Google and allows trusted Facebook/GitHub OAuth providers with email', () => {
    expect(rulesText).toContain('request.auth.token.email_verified == true');
    expect(rulesText).toContain("request.auth.token.firebase.sign_in_provider in ['facebook.com', 'github.com']");
  });

  it('enforces parent user document existence across all user-owned subcollections', () => {
    const parentExistsMatches = rulesText.match(/exists\(\/databases\/\$\(database\)\/documents\/users\/\$\(userId\)\)/g) || [];
    expect(parentExistsMatches.length).toBeGreaterThanOrEqual(7);
  });

  it('enforces terminal state locking, audit immutability, and server timestamp integrity', () => {
    expect(rulesText).toContain("existing().status == 'Active'");
    expect(rulesText).toContain('existing().active == true');
    expect(rulesText).toContain('incoming().active == false');
    expect(rulesText).toContain('incoming().liftedAt == request.time');
    expect(rulesText).toMatch(/match \/audit_logs\/\{eventId\}[\s\S]*allow update: if false;/);
    expect(rulesText).toContain('data.createdAt == request.time');
    expect(rulesText).toContain('data.updatedAt == request.time');
    expect(rulesText).toContain('data.lastActiveAt == request.time');
  });

  it('blocks privilege field mutations and enforces atomic getAfter username ownership', () => {
    expect(rulesText).toContain("'role', 'permissions', 'balance', 'ordersCount'");
    expect(rulesText).toContain(
      'getAfter(/databases/$(database)/documents/reserved_usernames/$(incoming().username)).data.ownerUid == request.auth.uid'
    );
    expect(rulesText).toContain(
      "getAfter(/databases/$(database)/documents/public_profiles/$(incoming().username)).data.status == 'active'"
    );
    expect(rulesText).toContain(
      'getAfter(/databases/$(database)/documents/reserved_usernames/$(username)).data.ownerUid == request.auth.uid'
    );
  });

  it('denies all client SDK access to server-only CAPTCHA and OAuth attempt paths', () => {
    expect(rulesText).toMatch(/match \/captcha_challenges\/\{challengeId\}\s*\{\s*allow read, write: if false;\s*\}/);
    expect(rulesText).toMatch(/match \/captcha_passes\/\{passId\}\s*\{\s*allow read, write: if false;\s*\}/);
    expect(rulesText).toMatch(/match \/oauth_attempts\/\{attemptId\}\s*\{\s*allow read, write: if false;\s*\}/);
  });
});
