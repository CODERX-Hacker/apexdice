# Security Specification — Apex Dice: Tri-Shop Arena

## 1. Data Invariants
1. Every room document under `/rooms/{roomId}` must have `roomId` matching `^[A-Z0-9]{6}$` and `code == roomId`.
2. Signed-in verified Google users and signed-in Firebase Anonymous Guest users (`isProfileActor()`) may create, join, or mutate online rooms where they are host or guest, and manage their own `/profiles/{uid}` and `/profiles/{uid}/matches/{matchId}`. Unverified non-anonymous auth tokens and unauthenticated requests are rejected.
3. On room creation, `hostUid` must strictly equal `request.auth.uid`, `guestUid` must be `""`, `status` must be `'waiting'`, `winnerSeat` must be `'none'`, and `createdAt == request.time && updatedAt == request.time`.
4. `hostUid`, `code`, and `createdAt` are immutable fields after creation. Once `guestUid` is claimed by Player 2, it is also immutable.
5. During `phase == 'clash_roll'`, only the active `clashRollSeat` participant (`p1` = `hostUid`, `p2` = `guestUid`) may commit their turn-wise dice roll.
6. Terminal state locking: once `status == 'finished'`, players cannot make further updates to that room document (only verified Administrators can moderate/delete).
7. Every profile document under `/profiles/{uid}` must have `uid == request.auth.uid` on player write, `isBanned == false` on self-create/self-update, and NO PII (`email`, `phone`, `address`). Self-updates cannot alter `isBanned`, `banReason`, or `adminNote`.
8. Only verified Administrators (`isAdmin()`) may list non-public or all profiles, edit moderation fields (`isBanned`, `banReason`, `adminNote`), delete profiles/rooms, force-end rooms, or write `/arenaConfig/global`.
9. Arrays (`shopSpins <= 6`, `shopOffers <= 3`, `p1State.attacks <= 25`, `p1State.activeSkills 1..3`, `unlockedBadges <= 20`) and all strings are strictly bounded in size and element type.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Create**: Unauthenticated client tries to create `/rooms/ABC123` or `/profiles/user1`.
2. **Unverified Non-Anonymous Create**: Auth token with `email_verified: false` and non-anonymous provider tries to create a room or profile.
3. **Identity Spoofing on Create**: User `uid-A` sets `hostUid: "uid-B"` or tries to write `/profiles/uid-B`.
4. **Path/Code Mismatch**: Document ID `ABC123` with payload `code: "XYZ999"`.
5. **ID Poisoning**: Document ID containing invalid symbols (`../../evil` or > 128 chars).
6. **Shadow Field Injection**: Valid room or profile payload plus ghost field `email: "a@b.com"` or arbitrary keys.
7. **Self-Join**: Host tries to join their own room as `guestUid == hostUid`.
8. **Hijack Full Room**: Third user `uid-C` tries to overwrite `guestUid` when room is already `'playing'`.
9. **Self-Unban / Moderation Escalation**: Regular user tries to change their own `isBanned` to `false` or write `/arenaConfig/global`.
10. **Post-Finish Tampering**: Participant tries to change `winnerSeat` after `status == 'finished'`.
11. **Out-of-Turn Clash Roll**: `p2` tries to write `clashRolls.p1` while `clashRollSeat == 'p1'`.
12. **Timestamp Forgery / Array Flood**: Client submits past timestamp instead of `request.time` or pushes 50 items into `unlockedBadges`.
