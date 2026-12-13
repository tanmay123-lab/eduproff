# EduProff Security Remediation Report

**Date:** December 13, 2026  
**Branch:** `security/comprehensive-remediation`  
**Backup Location:** `/Users/tanmay/.gemini/antigravity/brain/ee367ced-ea68-4f74-a52e-edf8e81edad7/scratch/backup_pre_remediation/` and `backup_admin_portal_draft/`

---

## 1. Summary of Implemented Remediations

### A. Removal of Insecure Offline Fallbacks & Client Trust (`useAuth.tsx`, `Auth.tsx`, `client.ts`, `certificateVerificationService.ts`, `useCertificates.tsx`)
- Eliminated `localStorage`-based offline authentication (`eduproof_active_session`), `demo.google@eduproof.app` fallback sessions, `eduproof_active_role` / `eduproof_local_roles` role spoofing, and `user_metadata`-based privilege resolution.
- Eliminated `src/lib/adminAuth.ts` hardcoded password hash (`tanmay123@`), `sessionStorage` admin sessions, and `src/services/adminService.ts` local mock admin mode.
- Eliminated `eduproof_local_issued_certs` and `eduproof_local_certs_*` verification overrides across `certificateVerificationService.ts`, `PublicVerify.tsx`, `useCertificates.tsx`, `IssueCertificate.tsx`, and `IssuedCertificates.tsx`.
- Removed hardcoded Supabase project URL and publishable key fallbacks from `src/integrations/supabase/client.ts`; the client now fails closed when environment variables are absent.
- Enforced `Boolean(user?.email_confirmed_at)` in `Student.tsx` and write flows (`Verify.tsx`, `IssueCertificate.tsx`).

### B. Secure Role Assignment & Admin Governance (`20261213000000_comprehensive_security_remediation.sql`, `admin-action/index.ts`, `RoleRequestPanel.tsx`, `src/pages/admin/*`)
- Preserved the uncommitted `20261204000001_allow_signup_role_assignment.sql` migration in scratch backup and removed it from `supabase/migrations/`.
- Restored strict `'candidate'`-only public signup role assignment in `handle_new_user_role()`, and added deterministic role precedence (`admin > institution > recruiter > candidate`) in `get_user_role()` and `fetchAuthoritativeRole()`.
- Created `public.role_requests` with verified-candidate `INSERT` RLS and unique pending-request index, plus `RoleRequestPanel.tsx` on the Candidate Dashboard.
- Updated `supabase/functions/admin-action/index.ts` to handle `list_overview`, `review_role_request`, `update_user_role`, `mark_certificate`, `revoke_issued_certificate`, and `delete_user` with strict JWT + DB `admin` verification, self-action guards, rate limiting, and `admin_audit_logs` recording.

### C. Candidate Privacy, Consent & Scoped Share Links (`20261213000000_comprehensive_security_remediation.sql`, `ConsentManagerPanel.tsx`, `CertificateCard.tsx`, `public-verify/index.ts`)
- Replaced open recruiter `SELECT` policies on `profiles`, `certificates`, and `storage.objects` with consent-scoped RLS backed by `public.candidate_consents` (expiring and revocable).
- Created `public.verification_shares` (storing SHA-256 `token_hash` of 192-bit random share tokens, expiry timestamps, revocation timestamps, and view counts) and `public.consent_audit_logs` with automatic lifecycle triggers.
- Updated `recruiterTalentService.ts` to remove hardcoded `SAMPLE_STUDENTS` fallbacks and `localStorage` cross-account reads.

### D. Cryptographic & Server-Side Certificate Verification (`verify-certificate/index.ts`, `Verify.tsx`, `IssueCertificate.tsx`, `IssuedCertificates.tsx`)
- Added SHA-256 document hashing (`computeFileSha256`) and recipient email hashing (`recipient_email_hash`) on issuance and upload.
- Enforced server-side checks in `verify-certificate` for: JWT authentication, verified email, atomic rate limiting, certificate revocation (`revoked_at`), expiration (`expires_at`), cryptographic hash match (`document_sha256`), holder identity match (`recipient_email_hash` or normalized name), and duplicate-claim prevention (`idx_certificates_unique_verified_code`).
- Returned `"inconclusive"` when authenticity cannot be established and tagged OCR inputs strictly as `supporting_only: true`.
- Hardened `protect_certificate_verification_status()` DB trigger to freeze `title`, `issuer`, `issue_date`, `certificate_code`, `file_sha256`, and `certificate_url` once a certificate leaves `'pending'` status, and validate storage path format.

### E. Infrastructure, Edge Functions, XSS & Header Hardening
- Re-enabled RLS on `public.rate_limits` (`ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;`).
- Created `supabase/functions/_shared/cors.ts` (explicit allowlist) and `supabase/functions/_shared/security.ts` (atomic `increment_rate_limit` RPC, hashed IP identifiers, case-insensitive Bearer parsing).
- Updated `supabase/config.toml` to enforce `verify_jwt = true` on `admin-action`, `verify-certificate`, and `assign-role`.
- Tightened `vercel.json` CSP (`connect-src`, `img-src`, `frame-src`) and added `sandbox="allow-same-origin"` + `isSafeSignedHttpsUrl()` checks on certificate previews.
- Strengthened `Auth.tsx` signup/recovery password minimum to 10 characters and enabled `scope: "global"` sign-out after password reset.

---

## 2. Unresolved Items Requiring External / Production Actions

1. **Supabase Project Reference Conflict (Blocker for Remote Deployment):**
   - `supabase/config.toml` specifies `wvkdgckgylgadailwnte`.
   - `.env` and prior commit `3dfb800` reference `whmugoeeqpcefazonuhk`.
   - Neither project can be confirmed from local repository files alone (no `.vercel/` or `.supabase/` metadata or CLI authentication is present locally). Confirm the live production project in Vercel Production Environment Variables and the Supabase Dashboard before running `supabase db push` or `supabase functions deploy`.
2. **Remote Database & Edge Function Deployment:**
   - Per project restrictions, no migrations or Edge Functions were deployed to remote Supabase environments.
3. **Dependency Advisory (`dompurify <=3.4.18`):**
   - `npm audit --json` reported 1 high-severity transitive vulnerability in `dompurify@3.4.17` (via `jspdf@4.2.1`, advisories `GHSA-qm7q-q8h9-jg8q` and `GHSA-hrxw-jjj6-2g2j`, fixed in `dompurify >=3.5.0`). Not auto-upgraded to avoid unintended transitive changes; evaluate updating `dompurify` via `overrides` or `npm audit fix` and re-testing PDF generation.
4. **Supabase Auth Dashboard Settings:**
   - Verify "Confirm email" is enabled, Redirect URLs allowlist contains only exact production/staging domains, Google OAuth settings are locked down, and Leaked Password Protection is enabled.
5. **Server-Side Malware / Active-PDF Sanitization & Self-Service Account Erasure:**
   - Currently uploads go directly from browser to Supabase Storage (`allowed_mime_types` + 10 MB limit). Adding a server-side upload proxy/AV scanner and a self-service DPDP user erasure Edge Function are recommended before public scale.
