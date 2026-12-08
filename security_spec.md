# Almodear Security Specification & Hardened Rules Plan

## 1. Data Invariants
1. Public directory profiles (`/public_profiles/{userId}`) contain zero private PII (`email`, `publicContact`, `socialLinks`, `wealthSuccessors`); PII and verification snapshots are strictly isolated to `/users_private/{userId}` and its subcollections (`ledger`, `photo_logs`) readable/writable only by `owner` or verified `admin`.
2. Non-admin users cannot self-assign `isVerified`, `isBlocked`, `frozenUntil`, or `/admins` roles during profile creation or updates; `amrelyon@gmail.com` (verified email) is root Super Admin.
3. Public non-PII catalog collections (`public_profiles` non-blocked, `listings`, `platform_config`, `time_sessions`, `associations`, `exchange_offers`, `logistics_providers`) enforce explicit `resource.data` list guards so View-Only guests can inspect live data while every write (`create`, `update`, `delete`) requires verified Google Sign-In (`request.auth.token.email_verified == true`).
4. Orders forbid self-service (`buyerUid != sellerUid`) and lock terminal `completed`/`cancelled` states unless modified by `isAdmin()`.
5. Exchange offers require `sellerUid` confirmation (`seller_confirmed`) before completing hours trade; buyers can only transition `open` -> `buyer_committed`.
6. Direct messages, Orders, Batch Presets, and Reports enforce `allow list` resource filtering (`senderUid == auth.uid || recipientUid == auth.uid`, `buyerUid == auth.uid || sellerUid == auth.uid`, `ownerUid == auth.uid`) so clients cannot scrape other users' private records.
7. All document IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars) and all strings/arrays enforce explicit `.size()` upper bounds.
8. All `create` and `update` operations validate `request.time` on `createdAt`/`updatedAt`, enforce immutable owner/creator fields, and require `request.auth.token.email_verified == true`.

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated read on `/users_private/user1` or `/users_private/user1/ledger/l1` -> PERMISSION_DENIED.
2. Non-owner read on `/users_private/otherUser/photo_logs/p1` -> PERMISSION_DENIED.
3. Self-verification escalation: non-admin creating `/public_profiles/user1` with `isVerified: true` or `isBlocked: true` -> PERMISSION_DENIED.
4. Ghost field injection on `/listings/l1` (`{ ..., secretAdminFlag: true }`) -> PERMISSION_DENIED.
5. Oversized ID poisoning (`/listings/<2000-char-id>`) -> PERMISSION_DENIED.
6. Self-service order or time session (`buyerUid == sellerUid` or `providerUid == clientUid`) -> PERMISSION_DENIED.
7. Terminal state mutation: updating `/orders/o1` from `completed` back to `pending` as buyer -> PERMISSION_DENIED.
8. Email spoofing without verification (`email: "amrelyon@gmail.com"`, `email_verified: false`) -> PERMISSION_DENIED.
9. Direct message scraping (`list` `/direct_messages` without participant filter) -> PERMISSION_DENIED.
10. Seller confirmation bypass on `/exchange_offers/e1` (buyer setting `status: "seller_confirmed"`) -> PERMISSION_DENIED.
11. Unverified or non-admin user creating `/admins/attacker` -> PERMISSION_DENIED.
12. Spoofing `createdAt` timestamp on `/reports/r1` to a past date -> PERMISSION_DENIED.
