# BLACK BOX Accounts — Firebase Auth & Firestore Security Specification

## 1. Data Invariants
1. **Single Authoritative Identity (`Firebase Authentication`)**: Authentication and session state are managed exclusively by Firebase Authentication (Google, Facebook, GitHub OAuth only). No password login, no custom JWT/HMAC session engine, no `SESSION_SECRET`, and no custom `localStorage` credential caching.
2. **Firebase UID Anchoring (`users/{uid}`)**: Every user profile and all user-owned subcollections (`auth_identities`, `sessions`, `restrictions`, `audit_logs`, `product_authorizations`, `product_sessions`) live strictly under the user's Firebase `uid`.
3. **Immutable Privileged Fields**: Client SDK writes cannot set or mutate `role`, `permissions`, `balance`, `ordersCount`, `bx_balance`, `real_balance`, `tier`, `status`, or `uid`. Only Firebase Admin SDK on a trusted server can manage administrative fields.
4. **PII Isolation (`users` vs `public_profiles`)**: Email addresses, session history, device telemetry, restrictions, and audit logs are strictly isolated to `request.auth.uid == userId` (or verified server-trusted admins). Public profiles (`/:username`) expose ONLY `{ username, displayName, status, updatedAt }` for `status === 'active'` accounts.
5. **Username Reservation Ledger (`reserved_usernames`)**: Usernames must match `^[a-z0-9._-]{3,30}$`, cannot start/end with separators, cannot contain consecutive separator pairs, and cannot match the 42-entry `RESERVED_USERNAMES` set. Old handles remain `reserved` exclusively for their `ownerUid`, and `public_profiles/{username}` updates enforce atomic `getAfter` ownership.
6. **Temporal Integrity & Audit Immutability**: `createdAt`, `updatedAt`, and `lastActiveAt` timestamps are enforced via `request.time`. Security audit logs are append-only (`allow update: if false`), and raw ID tokens or refresh tokens are never persisted or logged.
7. **Legacy Retention Guarantee**: Existing collections (`gift_codes`, `verification_requests`, `admin_logs`, `sub_admins`, `transactions`, `verification_tokens`, `users/*/maherHistory`, `users/*/maherSettings`) remain preserved in Firestore and protected from unauthorized client writes.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Privilege Escalation (Create)**: Client creates `users/{uid}` injecting `{ role: "admin", balance: 99999 }`. -> **Blocked** (`role == 'user' && balance == 0` enforced in `isValidNewUser()`).
2. **Shadow Privilege Escalation (Update)**: Client updates `users/{uid}` injecting `{ role: "admin" }` or `{ tier: "Pro" }`. -> **Blocked** (`!affectedKeys().hasAny(['role', 'permissions', 'balance', 'ordersCount', 'bx_balance', 'real_balance', 'tier', 'status'])`).
3. **Cross-User PII Read (`get`)**: User A reads `users/{userB}` or `users/{userB}/sessions/{s}`. -> **Blocked** (`isOwner(userId) || isAdmin()`).
4. **Unauthenticated Collection Scrape (`list`)**: Unauthenticated or signed-in user calls `list` on `/users`, `/public_profiles`, or `/reserved_usernames`. -> **Blocked** (`allow list: if false;` / `isAdmin()`).
5. **Email Spoofing Admin Bypass**: Unverified Firebase token (`email_verified: false`) claims admin email. -> **Blocked** (`request.auth.token.email_verified == true` in `isAdmin()`).
6. **Path ID Poisoning**: Request targets `/public_profiles/..%2Fadmin%2Fsecret` or >128-char ID. -> **Blocked** (`isValidId()` regex `^[a-zA-Z0-9._\\-]+$`).
7. **Reserved Handle Squatting**: User attempts to claim `admin`, `api`, `dashboard`, `bbstore`, or `doki`. -> **Blocked** (`RESERVED_USERNAMES` validation + rule regex).
8. **Previous Handle Hijacking**: User B attempts to overwrite `/reserved_usernames/{handle}` or `/public_profiles/{handle}` belonging to User A. -> **Blocked** (`existing().ownerUid == request.auth.uid` + `getAfter` check).
9. **Client Timestamp Forgery**: Client creates user/session/audit log with backdated `createdAt`. -> **Blocked** (`incoming().createdAt == request.time`).
10. **Audit Log Tampering**: User attempts to update `/users/{uid}/audit_logs/{id}` to erase or alter a security event. -> **Blocked** (`allow update: if false;`).
11. **Missing / Forged Server Bearer Token**: Unauthenticated or forged JWT sent to `/api/auth/verify` or `/api/telemetry/client`. -> **Blocked** (401 rejected by `firebase-admin/auth` `verifyIdToken`).
12. **Cross-Origin API Mutation**: Cross-origin `POST` with mismatched `Origin` header to `/api/*`. -> **Blocked** (`403 ORIGIN_MISMATCH`).
