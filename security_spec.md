# Security Specification: Real-Time Recruitment Share Links

## 1. Data Invariants
1. **No PII in public share documents**: Neither `applicant_shares/{token}` nor `supervisor_shares/{token}` may store `phone` or `email`. Strict `hasOnly` allowlists prevent shadow PII injection.
2. **Unguessable Token IDs**: Share document IDs (`{token}`) must match `^[a-zA-Z0-9_-]+$` and be 16 to 64 characters long.
3. **No Public Enumeration**: Unauthenticated viewers can ONLY call `get` on an exact active token. `allow list` is restricted exclusively to verified HR owners (`resource.data.ownerUid == request.auth.uid`) or verified admin (`hr@kantanadigital.com`).
4. **Verified Ownership & Immutability**: Creating, updating, or deleting share documents requires `request.auth != null && request.auth.token.email_verified == true`. `ownerUid`, `applicantId` (on applicant shares), and `createdAt` are immutable after creation.
5. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time`.
6. **Bounded Arrays & Strings**: Every string enforces `.size()` limits matching `firebase-blueprint.json`. `applicants` and `positions` arrays on `supervisor_shares` are strictly bounded to `<= 100` elements with first-element type guarding.

## 2. The "Dirty Dozen" Attack Payloads (All MUST Return PERMISSION_DENIED)
1. **Unauthenticated Create**: Creating `applicant_shares/validtoken12345678` without auth.
2. **Unverified Email Spoofing**: Creating a share with `token.email == 'hr@kantanadigital.com'` and `email_verified == false`.
3. **Identity Spoofing**: Signed-in user creating a share with `ownerUid: "someone-else"`.
4. **PII Shadow Field Injection**: Including `"phone": "0812345678"` or `"email": "victim@example.com"` in `applicant_shares`.
5. **Token Path Poisoning**: Requesting/creating `applicant_shares/short` (< 16 chars) or 1KB junk token ID.
6. **Public Collection Enumeration**: Unauthenticated `list` query on `applicant_shares` or `supervisor_shares`.
7. **Cross-User Update**: Signed-in non-owner updating another HR user's active share document.
8. **Immutable Owner Reassignment**: Updating `ownerUid` or `createdAt` on an existing share document.
9. **Client Timestamp Forgery**: Setting `createdAt` or `updatedAt` to a client-chosen past/future date instead of `request.time`.
10. **Invalid Status Enum Injection**: Setting `status: "Hacked Status"` on `applicant_shares`.
11. **Oversized Array Exhaustion**: Sending `applicants` with `101` items on `supervisor_shares`.
12. **Revoked Share Public Read**: Unauthenticated `get` on a share document whose `active` field is `false`.
