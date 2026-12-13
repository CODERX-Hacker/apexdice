# Security Specification — Apex Dice: Tri-Shop Arena

## 1. Data Invariants
1. Every room document under `/rooms/{roomId}` must have `roomId` matching `^[A-Z0-9]{6}$` and `code == roomId`.
2. Signed-in verified Google users, Firebase Auth password/anonymous users (`isProfileActor()`), and verified Username+Password Guest accounts (`isVerifiedGuestUid()`) may create, join, or mutate online rooms where they are host or guest, and manage their own `/profiles/{uid}` and `/profiles/{uid}/matches/{matchId}`.
3. Guest accounts under `/guestAccounts/{usernameKey}` are write-once by non-admins, cannot be listed by non-admins, and store only a random 16-byte hex salt and 64-char hex PBKDF2 password verifier (never plaintext passwords or email/phone PII).
4. Guest mutation authorization uses unreadable `/guestSecrets/{uid}` (`allow read: if false;`, write-once) paired with atomic `getAfter()` verification of `/guestProofs/{uid}` (`allow read: if false;`), so nobody can modify another guest's profile or spoof a room seat without their password secret.
5. On room creation, `hostUid` must match the verified actor UID, `guestUid` must be `""`, `status` must be `'waiting'`, `winnerSeat` must be `'none'`, and `createdAt == request.time && updatedAt == request.time`.
6. `hostUid`, `code`, and `createdAt` are immutable fields after creation. Once `guestUid` is claimed by Player 2, it is also immutable.
7. During `phase == 'clash_roll'`, only the active `clashRollSeat` participant (`p1` = `hostUid`, `p2` = `guestUid`) may commit their turn-wise dice roll.
8. Terminal state locking: once `status == 'finished'`, players cannot make further updates to that room document (only verified Administrators can moderate/delete).
9. Only verified Google Administrators (`isAdmin()`) may list non-public profiles, list rooms/guestAccounts, edit moderation fields (`isBanned`, `banReason`, `adminNote`), delete profiles/rooms/guestAccounts, force-end rooms, or write `/arenaConfig/global`.
10. Arrays (`shopSpins <= 6`, `shopOffers <= 3`, `p1State.attacks <= 25`, `p1State.activeSkills 1..3`, `unlockedBadges <= 20`) and all strings are strictly bounded in size and element type.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Spoofed Profile Create**: Unauthenticated client tries to create `/profiles/user1` or `/profiles/guest_bob` without matching `/guestSecrets` + `/guestProofs`.
2. **Wrong Guest Secret**: Attacker tries to update `/profiles/guest_bob` or create a room as `guest_bob` with an arbitrary 64-hex secret in `/guestProofs/guest_bob`.
3. **Overwrite Guest Secret/Account**: Attacker tries to `create` or `update` `/guestAccounts/bob` or `/guestSecrets/guest_bob` when it already exists.
4. **Read Guest Secret/Proof**: Any client (even Admin) tries to `get` or `list` `/guestSecrets/*` or `/guestProofs/*`.
5. **Identity Spoofing on Room Create**: User `uid-A` sets `hostUid: "uid-B"`.
6. **Path/Code Mismatch**: Document ID `ABC123` with payload `code: "XYZ999"`.
7. **Shadow Field Injection**: Valid room or profile payload plus ghost field `email: "a@b.com"` or arbitrary keys.
8. **Self-Join**: Host tries to join their own room as `guestUid == hostUid`.
9. **Hijack Full Room**: Third user `uid-C` tries to overwrite `guestUid` when room is already `'playing'`.
10. **Self-Unban / Moderation Escalation**: Regular user or guest tries to change their own `isBanned` to `false` or write `/arenaConfig/global`.
11. **Post-Finish Tampering**: Participant tries to change `winnerSeat` after `status == 'finished'`.
12. **Out-of-Turn Clash Roll**: `p2` tries to write `clashRolls.p1` while `clashRollSeat == 'p1'`.
