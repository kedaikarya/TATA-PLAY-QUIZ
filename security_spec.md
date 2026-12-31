# Security Specification — TATA Play & Quiz Firestore Rules

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every path not explicitly matched under `/databases/{database}/documents` denies all reads and writes.
2. **Owner-Scoped User Profiles (`/users/{uid}`)**: Only the verified owner (`request.auth.uid == uid`) or verified Admin can read or write `/users/{uid}`. Non-admins cannot self-promote `planTier` to `'guru_pro'` on create or update.
3. **Quiz Ownership & Public Published Read (`/quizzes/{quizId}`)**: Published quizzes (`isPublished == true`) may be read/listed for exam execution; drafts (`isPublished == false`) are readable only by `ownerId == request.auth.uid` or Admin. Only verified owners can create/update/delete their own quizzes, with immutable `ownerId` and `createdAt`, and server-enforced `request.time`.
4. **Attempt & Play History Isolation (`/quizAttempts/{attemptId}`, `/playHistory/{entryId}`)**: Strictly isolated to `ownerId == request.auth.uid` (or Admin) on `get`, `list`, `create`, and `delete`.
5. **Admin RBAC (`/admins/{uid}`)**: Only verified Admins can manage `/admins/{uid}`.

## 2. Dirty Dozen Attack Payloads (Expected: `PERMISSION_DENIED`)
1. Unauthenticated read on `/users/{uid}` (PII leak attempt).
2. Cross-user read on `/users/otherUid` when signed in as `userA`.
3. Self-promotion on `/users/userA` create with `planTier: "guru_pro"`.
4. Shadow update on `/users/userA` update adding `planTier: "guru_pro"` or `isAdmin: true`.
5. Unverified email (`email_verified: false`) attempting `/quizzes` create even with matching `ownerId`.
6. Spoofed quiz `ownerId: "victimUid"` during `/quizzes/{quizId}` create.
7. Ghost field `approvedBySystem: true` added to `/quizzes/{quizId}` payload.
8. Client-spoofed `createdAt` or `updatedAt` timestamp not equal to `request.time`.
9. Oversized path variable `quizId` (> 128 chars or invalid punctuation like `../admin`).
10. Reading/listing unpublished draft quiz (`isPublished: false`) belonging to another teacher.
11. Cross-user `list` query on `/quizAttempts` without `ownerId == request.auth.uid`.
12. Deleting another user's `/playHistory/{entryId}` record.
