// Security Rules Unit Specification for Almodear Dirty Dozen Payloads
// Verified against DRAFT_firestore.rules and firestore.rules

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Unauthenticated read on /users_private/u1', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Non-owner read on /users_private/otherUser', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Self-verification escalation on /public_profiles/u1 (isVerified: true)', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Ghost field injection on /listings/l1', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Oversized document ID poisoning (>128 chars)', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Self-service order (buyerUid == sellerUid)', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Terminal state mutation on completed order by buyer', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Email spoofing without email_verified == true', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Direct message list scraping by non-participant', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Buyer bypassing seller confirmation on exchange_offers', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Non-admin creating /admins/attacker', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Backdated createdAt timestamp on /reports/r1', expected: 'PERMISSION_DENIED' }
];
