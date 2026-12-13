# Security Specification — Apex Dice: Tri-Shop Arena

## 1. Data Invariants
1. Every room document under `/rooms/{roomId}` must have `roomId` matching `^[A-Z0-9]{6}$` and `code == roomId`.
2. Only verified authenticated users (`request.auth != null && request.auth.token.email_verified == true`) may create, join, or mutate online rooms.
3. On room creation, `hostUid` must strictly equal `request.auth.uid`, `guestUid` must be `""`, `status` must be `'waiting'`, `winnerSeat` must be `'none'`, and `createdAt == request.time && updatedAt == request.time`.
4. `hostUid`, `code`, and `createdAt` are immutable fields after creation. Once `guestUid` is claimed by Player 2, it is also immutable.
5. Terminal state locking: once `status == 'finished'`, no further updates are allowed to that room document.
6. Every profile document under `/profiles/{uid}` must have `uid == request.auth.uid` on write, `isPublic == true`, and NO PII (`email`, `phone`, `address`). Both verified Google users and Firebase Anonymous Guest users may manage their own profile and match records under `/profiles/{uid}/matches/{matchId}`.
7. `allow list` on `/rooms` restricts results to `resource.data.hostUid == request.auth.uid || resource.data.guestUid == request.auth.uid`, `allow list` on `/profiles` evaluates `resource.data.isPublic == true`, and `allow list` on `/profiles/{uid}/matches` evaluates `request.auth.uid == uid && resource.data.ownerUid == request.auth.uid`.
8. Arrays (`shopSpins <= 6`, `shopOffers <= 3`, `p1State.attacks <= 25`, `unlockedBadges <= 20`) and all strings are strictly bounded in size.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Create**: Unauthenticated client tries to create `/rooms/ABC123` or `/profiles/user1`.
2. **Unverified Email Create**: Auth token with `email_verified: false` (non-anonymous) tries to create a room or profile.
3. **Identity Spoofing on Create**: User `uid-A` sets `hostUid: "uid-B"` or tries to write `/profiles/uid-B`.
4. **Path/Code Mismatch**: Document ID `ABC123` with payload `code: "XYZ999"`.
5. **ID Poisoning**: Document ID containing invalid symbols (`../../evil` or > 128 chars).
6. **Shadow Field Injection**: Valid room or profile payload plus ghost field `isAdmin: true` or `email: "a@b.com"`.
7. **Self-Join**: Host tries to join their own room as `guestUid == hostUid`.
8. **Hijack Full Room**: Third user `uid-C` tries to overwrite `guestUid` when room is already `'playing'`.
9. **Post-Finish Tampering**: Participant tries to change `winnerSeat` after `status == 'finished'`.
10. **Immortal Field Mutation**: User tries to alter `uid`, `hostUid`, or `createdAt` during an update.
11. **Value Poisoning / Array Flood**: User pushes 50 items into `unlockedBadges` or `shopOffers`, or negative `kills`.
12. **Timestamp Forgery**: Client submits custom past timestamp for `createdAt` or `updatedAt` instead of `request.time`.
