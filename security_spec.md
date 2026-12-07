# Almodear Security Specification & Hardened Rules Plan

## 1. Data Invariants
1. Public directory profiles (`/public_profiles/{userId}`) never contain private PII (`email`, `phone`, `wealthSuccessors`); PII is strictly isolated to `/users_private/{userId}` readable/writable only by `owner` or verified `admin`.
2. Users cannot self-assign `isVerified`, `isBlocked`, `frozenUntil`, or `admins` roles during profile creation or updates.
3. Orders forbid self-service (`buyerUid != sellerUid`) and lock terminal `completed`/`cancelled` states unless modified by `isAdmin()`.
4. Exchange offers require `sellerUid` confirmation (`seller_confirmed`) before transferring hours; buyers can only transition `open` -> `buyer_committed`.
5. Direct messages and Orders enforce `allow list` resource filtering (`senderUid == auth.uid || recipientUid == auth.uid`, `buyerUid == auth.uid || sellerUid == auth.uid`) so clients cannot scrape other users' private records.
6. All document IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars) and all strings enforce explicit `.size()` upper bounds.
7. All `create` and `update` operations validate `request.time` on `createdAt`/`updatedAt`, enforce immutable owner/creator fields, and require `request.auth.token.email_verified == true`.

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated read on `/users_private/user1` -> PERMISSION_DENIED.
2. Non-owner read on `/users_private/otherUser` -> PERMISSION_DENIED.
3. Self-verification escalation: creating `/public_profiles/user1` with `isVerified: true` or `isBlocked: true` -> PERMISSION_DENIED.
4. Ghost field injection on `/listings/l1` (`{ ..., secretAdminFlag: true }`) -> PERMISSION_DENIED.
5. Oversized ID poisoning (`/listings/<2000-char-id>`) -> PERMISSION_DENIED.
6. Self-service order (`buyerUid == sellerUid`) -> PERMISSION_DENIED.
7. Terminal state mutation: updating `/orders/o1` from `completed` back to `pending` as buyer -> PERMISSION_DENIED.
8. Email spoofing without verification (`email: "amrelyon@gmail.com"`, `email_verified: false`) -> PERMISSION_DENIED.
9. Direct message scraping (`list` `/direct_messages` without participant filter) -> PERMISSION_DENIED.
10. Seller confirmation bypass on `/exchange_offers/e1` (buyer setting `status: "seller_confirmed"`) -> PERMISSION_DENIED.
11. Unverified user creating `/admins/attacker` -> PERMISSION_DENIED.
12. Spoofing `createdAt` timestamp on `/reports/r1` to a past date -> PERMISSION_DENIED.
