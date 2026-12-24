# Security Specification — Keman AI Participatory Knowledge & Human-in-the-Loop Airlock

## 1. Data Invariants
1. **Official Knowledge (`knowledge_chunks`)**: Only the verified admin (`rasbaytifire@gmail.com` with `email_verified == true` or UID present in `/admins/{uid}`) may create, update, or delete validated knowledge chunks. Public reads and queries are strictly restricted to documents with `status == 'indexed'`. Each chunk supports strict RidiaLArt metadata (`instrument`, `etape_protocole`, `statut_validation`, `source`, `mediaType`).
2. **User Proposals (`knowledge_submissions`)**: Only verified authenticated users (`request.auth != null && request.auth.token.email_verified == true`) may submit proposals or corrections, with `authorUid == request.auth.uid`, initial `status` in `['en_attente', 'pending']`, and `createdAt == request.time`. Contributors cannot self-approve (`valide` / `approved`) or read other contributors' submissions. Once `status` leaves `'en_attente'`/`'pending'`, non-admins cannot update or delete the submission. Rejections (`rejete` / `rejected`) by admin require a non-empty `reviewNote` (>= 3 chars) so every rejection motif is preserved for R&D JSONL exports.
3. **Chat Feedback (`keman_feedback`)**: Only verified authenticated users may create feedback (`authorUid == request.auth.uid`, `status == 'new'`, `createdAt == request.time`). Only the owner or admin may read/list a feedback document. Only admin may transition `status` (`'reviewed'` / `'promoted'`) and attach `reviewNote`.
4. **PII Isolation**: No email addresses, phone numbers, or addresses are stored inside `knowledge_chunks`, `knowledge_submissions`, or `keman_feedback`. Only `authorUid` and non-PII `authorName` are recorded.
5. **Studio Library & Portfolio (`vox_library`)**: Public reads (`get`) are restricted strictly to allowlisted public showcase/connectivity doc IDs (`__connection__`, `ridialart_portfolio_v1`, `custom_voice_profiles_v1`); private studio project documents such as `main_library` require `isAdmin()`. `list`, `create`, `update`, and `delete` are restricted exclusively to verified admin.
6. **Privilege Escalation Guard (`/admins/{uid}`)**: Client writes are strictly denied (`allow write: if false`).
7. **Media Attachments (`referenceImage`, `referenceAudio`, `referenceVideoUrl`)**: Strictly bounded (`<= 180,000` chars for inline base64 images/audio, `<= 500` chars for HTTPS video URLs) and restricted to allowlisted MIME/URL schemes (`data:image/...`, `data:audio/...`, `https://...`, `/assets/...`) to block `javascript:` XSS and oversized document bloat.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Self-Approved Submission**: Create `knowledge_submissions/sub1` with `status: "valide"` or `"approved"` as non-admin.
2. **Identity Spoofing on Submission**: Create `knowledge_submissions/sub2` with `authorUid: "someone_else"` != `request.auth.uid`.
3. **Shadow / Ghost Field Injection**: Create `knowledge_submissions/sub3` with valid fields plus `isAdminApproved: true`.
4. **Fake Timestamp**: Create `knowledge_submissions/sub4` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
5. **Unverified Admin Email Spoof**: Request as user with `token.email == "rasbaytifire@gmail.com"` and `token.email_verified == false`.
6. **Direct Write to Official Knowledge Base**: Create/delete in `knowledge_chunks/c1` by a regular authenticated user.
7. **Unauthorized List Scraping on Submissions**: `list` `knowledge_submissions` without `where('authorUid', '==', uid)` as a non-admin.
8. **State Shortcutting / Post-Decision Tampering**: Update `knowledge_submissions/sub1` after `status` reaches `en_analyse` or `valide` by original author.
9. **ID Poisoning**: Create `knowledge_submissions/` with an invalid or >128 char document ID (`bad$id` or 200 chars).
10. **Oversized / Unsafe Media Injection**: Create `knowledge_submissions/sub5` with `referenceAudio` > 180,000 chars or `referenceVideoUrl: "javascript:alert(1)"` or invalid `etape_protocole`.
11. **Self-Promotion in `/admins`**: Write `{ role: "admin" }` to `/admins/<uid>`.
12. **Vandalizing `vox_library`**: Write to `vox_library/ridialart_portfolio_v1` by a non-admin visitor.
13. **Unauthorized Read of Private Studio Library**: Read (`get`) `vox_library/main_library` as an unauthenticated visitor or non-admin authenticated user.
