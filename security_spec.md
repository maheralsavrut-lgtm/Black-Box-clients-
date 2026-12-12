# BLACK BOX Accounts — Clean Firebase Security Specification

## 1. Data Invariants
1. **Single Authoritative Identity (`Firebase Authentication`)**: Authentication and identity state are managed exclusively by Firebase Authentication (`google.com`, `facebook.com`, `github.com`). No custom password tables, no `SESSION_SECRET`, and no legacy cross-domain SSO tables exist.
2. **Firebase UID Anchoring (`users/{userId}`)**: Every user profile and all user-owned subcollections (`auth_identities`, `sessions`, `restrictions`, `audit_logs`) reside strictly under the user's verified Firebase `uid`, and subcollection mutations require the parent `users/{userId}` document to exist (`exists()` / `existsAfter()`).
3. **Zero Privilege & Legacy Bloat**: Client writes cannot inject or mutate `role`, `permissions`, `balance`, `ordersCount`, `tier`, `status`, or `uid`.
4. **PII Isolation (`users` vs `public_profiles`)**: Emails, sessions, device/browser fingerprints, restrictions, and audit logs are strictly private to `request.auth.uid == userId`. Public lookup (`/:username`) exposes only `{ username, displayName, status, updatedAt }` via `public_profiles/{username}` for `status == 'active'`.
5. **Username Ownership & Atomicity (`reserved_usernames` + `public_profiles`)**: Usernames must match `^[a-z0-9][a-z0-9._-]{1,28}[a-z0-9]$` (3–30 chars), cannot match reserved handles, and `public_profiles/{username}` writes enforce `getAfter(/reserved_usernames/{username}).data.ownerUid == request.auth.uid`.
6. **Terminal State Locking & Temporal Integrity**: Ended sessions (`Expired`, `Revoked`, `Logged Out`) and lifted restrictions (`active == false`) cannot transition back to active states. Timestamps (`createdAt`, `updatedAt`, `lastActiveAt`, `liftedAt`) enforce `request.time`. Audit logs are immutable (`allow update: if false`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Privilege Injection (Create)**: Client creates `users/{uid}` injecting `{ role: "admin", balance: 99999 }`. -> **Blocked** (`keys().hasOnly(...)` in `isValidNewUser()`).
2. **Shadow Privilege Escalation (Update)**: Client updates `users/{uid}` injecting `{ status: "suspended" }` or `{ uid: "other" }`. -> **Blocked** (`affectedKeys().hasOnly(...)`).
3. **Cross-User PII Read (`get`)**: User A reads `users/{userB}` or `users/{userB}/sessions/{s}`. -> **Blocked** (`isOwner(userId)`).
4. **Collection Scraping (`list`)**: Any user calls `list` on `/users`, `/public_profiles`, or `/reserved_usernames`. -> **Blocked** (`allow list: if false;`).
5. **Unverified Email Spoof**: Unverified Google/password/anonymous token (`email_verified: false` without trusted OAuth social provider) attempts write. -> **Blocked** (`isEmailVerified()`).
6. **Path ID Poisoning**: Client writes document with ID `../../admin` or >128 chars. -> **Blocked** (`isValidId()`).
7. **Terminal Session Reopen**: Client updates a `'Revoked'` or `'Logged Out'` session back to `'Active'`. -> **Blocked** (`existing().status == 'Active'`).
8. **Terminal Restriction Re-enable**: Client updates a lifted restriction (`active == false`) back to `active == true`. -> **Blocked** (`existing().active == true && incoming().active == false`).
9. **Username Hijacking**: User B overwrites `reserved_usernames/{handle}` or `public_profiles/{handle}` owned by User A. -> **Blocked** (`existing().ownerUid == request.auth.uid` + `getAfter`).
10. **Client Timestamp Forgery**: Client creates user/session/audit log with forged `createdAt`. -> **Blocked** (`incoming().createdAt == request.time`).
11. **Audit Log Tampering**: Client attempts `update` on `/users/{uid}/audit_logs/{eventId}`. -> **Blocked** (`allow update: if false;`).
12. **Cross-Origin / Missing Bearer API Replay**: Forged/mismatched `Origin` or unauthenticated call to `/api/auth/verify` or `/api/telemetry/client`. -> **Blocked** (`403 ORIGIN_MISMATCH` / `401 UNAUTHENTICATED`).
