# Security Specification & TDD Plan — LPK NusaGlobal ERP

## 1. Data Invariants
1. **Privilege Escalation Prevention**: Only `yusuf.jyuubi@gmail.com` (with `email_verified == true`) or an active user whose Firestore `users/{uid}.roleId == 'manajer'` can create/update roles, manage user access, or approve pending accounts.
2. **Strict Staff Pre-Registration Integrity**: Only `yusuf.jyuubi@gmail.com` (`email_verified == true`), an active pre-registered staff document in `users/{uid}`, or an email with an existing `staffInvites/{inviteId}` record created by a Manajer may create `users/{uid}`. Unregistered Google accounts cannot create a profile or log in.
3. **PII Isolation**: User profiles (`users/{uid}`) containing emails are readable only by the profile owner or `Manajer`; list queries on `users` are strictly restricted to `Manajer`. Candidate records (`candidates/{id}`) are accessible only to active staff holding relevant division permissions.
4. **Invoice & Candidate Referential Integrity**: An invoice (`invoices/{id}`) can only be created if `exists(/databases/$(database)/documents/candidates/$(incoming().candidateId))` is true, and `paidAmount <= amount`.
5. **Terminal State Locking**: Once a `candidate` reaches `stage == 'berangkat'` or `'batal'`, or an `invoice` reaches `status == 'lunas'` or `'batal'`, non-Manager roles cannot mutate the document.
6. **Immutable Audit Trail**: Documents in `activityLogs/{id}` are strictly append-only (`allow update, delete: if false`) and `actorUid` must equal `request.auth.uid`.
7. **Temporal & Key Integrity**: All documents enforce strict `keys().hasAll(...) && keys().hasOnly(...)` on creation, `affectedKeys().hasOnly(...)` per action on update, `createdAt == request.time`, and `updatedAt == request.time`.
8. **Attendance Session Integrity**: Documents in `attendances/{uid}_{YYYY-MM-DD}` strictly enforce `attendanceId == incoming().uid + '_' + incoming().date`, `incoming().uid == request.auth.uid`, immutable check-in selfie/time/date, and `list` access limited to the owner (`uid == request.auth.uid`), `Manajer`, or `HR`.

## 2. The "Dirty Dozen" Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Self-Promotion on Sign-Up**: Unprivileged user writes `users/{uid}` with `roleId: 'manajer', status: 'active'`.
2. **Role Shadow Field Injection**: Manager or user injects `ghostFlag: true` into `roles/keuangan`.
3. **Unverified Email Spoofing**: Request with `email: 'yusuf.jyuubi@gmail.com'` and `email_verified: false`.
4. **Blanket User List Scraping**: Non-manager staff runs `getDocs(collection(db, 'users'))`.
5. **Orphan Invoice Creation**: Finance staff creates `invoices/inv_1` referencing nonexistent `candidateId: 'fake_999'`.
6. **Overpayment State Poisoning**: Finance staff sets `paidAmount: 999999999` exceeding `amount: 1000000`.
7. **Terminal Invoice Tampering**: Non-manager updates an invoice whose existing `status == 'lunas'`.
8. **Terminal Candidate Tampering**: Non-manager updates a candidate whose existing `stage == 'berangkat'`.
9. **Audit Log Forgery**: Staff writes `activityLogs/log_1` with `actorUid: 'someone_else'`.
10. **Audit Log Deletion**: Even a Manajer attempts `deleteDoc(doc(db, 'activityLogs', 'log_1'))`.
11. **ID Poisoning**: Client writes `candidates/` with a 200-char invalid ID containing `$` or `/`.
12. **Client Timestamp Forgery**: Client creates `transactions/tx_1` with a backdated `createdAt` instead of `serverTimestamp()`.
13. **Attendance Identity / Selfie Forgery**: Staff attempts to create `attendances/otherUid_2026-12-12` or mutate `selfieDataUrl`/`checkInTime` after check-in.
