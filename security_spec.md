# Security Specification — Keman AI Participatory Knowledge & Moderation

## 1. Data Invariants
1. **Official Knowledge (`knowledge_chunks`)**: Only the verified admin (`rasbaytifire@gmail.com` with `email_verified == true` or UID present in `/admins/{uid}`) may create, update, or delete validated knowledge chunks. Public reads and queries are restricted to documents with `status == 'indexed'`.
2. **User Proposals (`knowledge_submissions`)**: Only verified authenticated users (`request.auth != null && request.auth.token.email_verified == true`) may submit proposals, with `authorUid == request.auth.uid`, `status == 'pending'`, and `createdAt == request.time`. Contributors cannot self-approve (`status == 'approved'`) or read other contributors' submissions. Once `status` reaches `'approved'` or `'rejected'`, non-admins cannot update or delete the submission.
3. **Chat Feedback (`keman_feedback`)**: Only verified authenticated users may create feedback (`authorUid == request.auth.uid`, `status == 'new'`, `createdAt == request.time`). Only the owner or admin may read/list a feedback document. Only admin may transition `status` (`'reviewed'` / `'promoted'`).
4. **PII Isolation**: No email addresses, phone numbers, or addresses are stored inside `knowledge_chunks`, `knowledge_submissions`, or `keman_feedback`. Only `authorUid` and non-PII `authorName` are recorded.
5. **Studio Library & Portfolio (`vox_library`)**: Publicly readable for portfolio/custom voice showcases (`__connection__`, `ridialart_portfolio_v1`, `custom_voices_v1`, `main_library`), writable exclusively by verified admin.
6. **Privilege Escalation Guard (`/admins/{uid}`)**: Client writes are strictly denied (`allow write: if false`).
7. **Reference Images (`referenceImage` on `knowledge_chunks` & `knowledge_submissions`)**: Optional field strictly bounded to `<= 180,000` characters and allowlisted URI schemes (`data:image/(jpeg|jpg|png|webp);base64,...`, `https://...`, `/assets/...`) to prevent `javascript:` XSS and oversized Firestore document bloat.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Self-Approved Submission**: Create `knowledge_submissions/sub1` with `status: "approved"` as non-admin.
2. **Identity Spoofing on Submission**: Create `knowledge_submissions/sub2` with `authorUid: "someone_else"` != `request.auth.uid`.
3. **Shadow / Ghost Field Injection**: Create `knowledge_submissions/sub3` with valid fields plus `isAdminApproved: true`.
4. **Fake Timestamp**: Create `knowledge_submissions/sub4` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
5. **Unverified Admin Email Spoof**: Request as user with `token.email == "rasbaytifire@gmail.com"` and `token.email_verified == false`.
6. **Direct Write to Official Knowledge Base**: Create/delete in `knowledge_chunks/c1` by a regular authenticated user.
7. **Unauthorized List Scraping on Submissions**: `list` `knowledge_submissions` without `where('authorUid', '==', uid)` as a non-admin.
8. **State Shortcutting / Post-Decision Tampering**: Update `knowledge_submissions/sub1` after `status == "approved"` by original author.
9. **ID Poisoning**: Create `knowledge_submissions/` with an invalid or >128 char document ID (`bad$id` or 200 chars).
10. **Oversized Content DoS / Denial of Wallet**: Create `knowledge_submissions/sub5` with `content` > 12,000 chars or `embedding` > 3,072 items in `knowledge_chunks`, or `referenceImage` > 180,000 chars / `javascript:` URI.
11. **Self-Promotion in `/admins`**: Write `{ role: "admin" }` to `/admins/<uid>`.
12. **Vandalizing `vox_library`**: Write to `vox_library/ridialart_portfolio_v1` by a non-admin visitor.
