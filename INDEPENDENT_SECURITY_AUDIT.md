# Independent Security Audit Report — EduProff

**Audit Date:** 2026-12-13  
**Git Branch Audited:** `security/comprehensive-remediation`  
**Reviewer Posture:** Independent senior application security engineer performing adversarial validation after prior remediation  
**Final Verdict:** **NO-GO** (see [PRODUCTION_GO_NO_GO_REPORT.md](file:///Users/tanmay/Downloads/eduproff/PRODUCTION_GO_NO_GO_REPORT.md))

---

## 1. Executive Summary

Independent review of the prior remediation on `security/comprehensive-remediation` identified **7 concrete implementation defects and bypass vectors** in SQL migrations, Edge Functions, and frontend fail-closed flows that had not been caught by prior documentation or mocked unit tests:

1. **Critical — Client-supplied hash and profile-name fallback allowed identity & tampering bypass** in `supabase/functions/verify-certificate/index.ts`.
2. **High — Unscoped RPC `EXECUTE` grants on `SECURITY DEFINER` helpers** (`public.get_user_role`, `public.is_email_verified`, `public.increment_rate_limit`, `public.mark_message_as_read`) allowed authenticated/public callers to invoke helper RPCs via PostgREST.
3. **High — TOCTOU race condition on `verification_shares.max_views`** in `supabase/functions/public-verify/index.ts` (`SELECT` followed by non-atomic `UPDATE`).
4. **High — Certificate revocation propagation gap**: revoking an `issued_certificates` record did not automatically revoke already-verified `certificates`, `candidate_consents`, or `verification_shares`.
5. **Medium — Mutable consent/share fields & upload error continuation**: candidates could alter granted `candidate_consents` / `verification_shares` attributes after creation, and `src/pages/Verify.tsx` continued calling `verify-certificate` even when Storage upload or DB URL attachment failed.
6. **Medium — `admin_audit_logs.admin_id` lacked `ON DELETE SET NULL`** and active browser sessions lacked focus revalidation of `user_roles` revocations.
7. **Critical Operational Blocker — No live PostgreSQL / Supabase / DAST / SAST validation**: Docker, `supabase`, `psql`, `semgrep`, `gitleaks`, `trivy`, and OWASP ZAP are not installed locally, and the canonical production Supabase project (`wvkdgckgylgadailwnte` vs `whmugoeeqpcefazonuhk`) remains unconfirmed.

All code-level and migration SQL defects (#1–#6) were remediated on `security/comprehensive-remediation` and verified via unmocked PDF tests, mocked Vitest UI/service regression tests, static SQL/Edge invariant assertions, production Vite bundle build, ESLint (`0` errors), TypeScript (`0` errors), and `npm audit` (`0` vulnerabilities). Live PostgreSQL RLS execution remains **NOT EXECUTED**.

---

## 2. Detailed Independent Findings

### Finding ISA-01: Client-Supplied `file_sha256` & `profiles.full_name` Identity Fallback
- **Severity:** Critical
- **Affected Files:**
  - `supabase/functions/verify-certificate/index.ts`
  - `src/pages/institution/IssueCertificate.tsx`
- **Evidence:** Prior remediation accepted `file_sha256` from the client JSON body and allowed matching `profiles.full_name` against `issued_certificates.student_name` when `recipient_email_hash` was absent or unverified. Since candidates can freely edit `profiles.full_name` (and compute/send arbitrary SHA-256 hex strings matching a known issued credential without uploading genuine document bytes), an attacker could claim another candidate's certificate or bypass document byte integrity.
- **Remediation:**
  - Removed client `file_sha256` trust and `profiles.full_name` lookup completely from `supabase/functions/verify-certificate/index.ts`.
  - Edge Function now downloads actual stored object bytes from the `certificates` Storage bucket using the candidate's `certificate_url` (validated to `<user_id>/...`), verifies payload size (`<= 10 MB`) and magic bytes (`%PDF-`, PNG, JPEG), computes `sha256BytesHex` server-side from Storage bytes, requires verified email (`email_confirmed_at`) and strict `recipient_email_hash` match (`inconclusive` if issuer record lacks email hash), and performs an atomic conditional update (`.eq("verification_status", "pending")`) handling Postgres unique violation `23505` (`duplicate_claim`).
  - Updated `src/pages/institution/IssueCertificate.tsx` so `recipientEmail` is required during certificate issuance.
- **Test Result:**
  - *Executed (Static invariant test + UI unit test):* Verified in `src/test/independent-audit-regression.test.tsx` (asserts Storage `.download()`, `hasAllowedMagicBytes`, `sha256BytesHex`, absence of `.from("profiles")`, `.eq("verification_status", "pending")`, and `23505` handling).
  - *Not Executed (Live Edge Function / Deno runtime):* Live execution against Supabase Edge Runtime & Storage not run locally.
- **Residual Risk:** Existing `issued_certificates` rows created before `recipient_email_hash` enforcement will return `inconclusive` until backfilled by administrators/institutions. Concurrency race behavior under parallel live HTTP requests against PostgREST/Postgres could not be runtime-tested locally.

---

### Finding ISA-02: Overly Broad `EXECUTE` Grants on `SECURITY DEFINER` RPC Helpers
- **Severity:** High
- **Affected File:** `supabase/migrations/20261213000000_comprehensive_security_remediation.sql`
- **Evidence:** PostgreSQL grants `EXECUTE` on newly created functions to `PUBLIC` by default. Previously, `public.increment_rate_limit(TEXT, BIGINT, INT)`, `public.get_user_role(UUID)`, `public.is_email_verified(UUID)`, and `public.mark_message_as_read(UUID)` lacked explicit `REVOKE EXECUTE ... FROM PUBLIC` and/or caller authorization guards, permitting direct `/rest/v1/rpc/...` calls (e.g., exhausting rate-limit buckets via arbitrary keys or probing another user's role/email verification state).
- **Remediation:**
  - Revoked `EXECUTE` from `PUBLIC`, `anon`, and `authenticated` on `public.increment_rate_limit(TEXT, BIGINT, INT)` (restricted to `service_role`).
  - Revoked `EXECUTE` from `PUBLIC` and `anon` on `public.get_user_role(UUID)`, `public.is_email_verified(UUID)`, and `public.mark_message_as_read(UUID)`.
  - Added caller scoping inside `is_email_verified(_user_id)` (`_user_id = auth.uid() OR auth.role() = 'service_role'`) and `get_user_role(_user_id)` (`_user_id = auth.uid() OR auth.role() = 'service_role' OR has_role(auth.uid(), 'admin')`), and enforced `is_email_verified(auth.uid())` on `messages` `INSERT`.
  - Added `BEFORE INSERT OR UPDATE OR DELETE` trigger `trg_protect_user_roles_mutations` blocking any non-`service_role` direct DML on `public.user_roles`.
- **Test Result:**
  - *Executed (Static invariant test):* Verified exact `REVOKE EXECUTE` and trigger DDL statements in `src/test/independent-audit-regression.test.tsx`.
  - *Not Executed (Live PostgreSQL):* Live RPC call rejection and trigger firing could not be tested against PostgreSQL (`docker`/`psql`/`supabase` absent locally).
- **Residual Risk:** **High until applied and tested against a real PostgreSQL instance**, because prior migration history must be replayed cleanly in chronological order to verify no conflicting grants or syntax issues remain.

---

### Finding ISA-03: TOCTOU Race Condition in `public-verify` Share View Counting & Mutable Share/Consent Rows
- **Severity:** High
- **Affected Files:**
  - `supabase/functions/public-verify/index.ts`
  - `supabase/migrations/20261213000000_comprehensive_security_remediation.sql`
- **Evidence:** `public-verify` read `verification_shares` via `SELECT` and subsequently issued an `UPDATE` incrementing `views_count`, permitting parallel requests near `max_views` to bypass single-use/bounded-view limits. Additionally, `candidate_consents` and `verification_shares` allowed candidates to update rows without `BEFORE UPDATE` immutability triggers preventing alteration of `scope`, `expires_at`, `token_hash`, `certificate_id`, or un-revoking a revoked record.
- **Remediation:**
  - Created atomic PostgreSQL `SECURITY DEFINER` function `public.consume_verification_share(p_token_hash TEXT, p_verifier_ip_hash TEXT)` (granted exclusively to `service_role`), atomically checking expiration, revocation, `max_views`, and certificate validity while incrementing `views_count` in one `UPDATE ... RETURNING`.
  - Updated `supabase/functions/public-verify/index.ts` to call `supabaseAdmin.rpc("consume_verification_share", ...)`.
  - Added `trg_protect_consent_immutability` and `trg_protect_share_immutability` triggers locking immutable fields and disallowing un-revocation (`OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS NULL`).
- **Test Result:**
  - *Executed (Static invariant test):* Verified `consume_verification_share` RPC usage and trigger definitions in `src/test/independent-audit-regression.test.tsx`.
  - *Not Executed (Live PostgreSQL concurrency test):* Live multi-connection row locking requires PostgreSQL/Supabase Edge Runtime.
- **Residual Risk:** Requires live SQL migration replay and bounded concurrent Edge Function smoke testing in staging before production cutover.

---

### Finding ISA-04: Institutional Revocations Did Not Propagate to Candidate Certificates or Active Shares
- **Severity:** High
- **Affected File:** `supabase/migrations/20261213000000_comprehensive_security_remediation.sql`
- **Evidence:** Setting `issued_certificates.revoked_at` stopped future `verify-certificate` claims, but previously verified candidate rows in `certificates`, active `candidate_consents`, and `verification_shares` remained active/verified, continuing to appear valid in candidate CVs and recruiter queries.
- **Remediation:**
  - Added `propagate_issued_certificate_revocation()` `AFTER UPDATE OF revoked_at` trigger (`trg_propagate_issued_certificate_revocation`) on `public.issued_certificates`, updating matching `certificates.verification_status = 'revoked'` and revoking linked `candidate_consents` and `verification_shares` whenever `NEW.revoked_at IS NOT NULL`.
  - Added `trg_protect_issued_certificate_immutability` trigger locking `expires_at` / issued metadata and preserving `revoked_at` audit integrity.
- **Test Result:** *Static SQL inspection only; live trigger execution NOT executed locally.*
- **Residual Risk:** Existing revoked `issued_certificates` in the remote DB prior to deploying this migration require a one-time reconciliation SQL query if historical revocations already exist.

---

### Finding ISA-05: Fail-Closed Upload Continuation in `Verify.tsx` & Admin Audit Log Foreign Key
- **Severity:** Medium
- **Affected Files:**
  - `src/pages/Verify.tsx`
  - `src/hooks/useAuth.tsx`
  - `supabase/migrations/20261213000000_comprehensive_security_remediation.sql`
- **Evidence:**
  1. In `src/pages/Verify.tsx`, if Storage upload failed (`fileUrl === null`) or `certificates.update({ certificate_url })` failed, the UI still proceeded to invoke `verify-certificate`, producing a broken pending record and confusing failure UX.
  2. `admin_audit_logs.admin_id` lacked `ON DELETE SET NULL`, which would fail `auth.users` deletion for former administrators.
  3. `AuthProvider` only fetched `user_roles` on auth events; an open browser tab would retain stale UI state until reload after an admin revoked an elevated role (though PostgreSQL RLS still blocked privileged DB operations).
- **Remediation:**
  - Updated `src/pages/Verify.tsx` to toast an error and return early whenever `uploadCertificateFile` returns `null` or attaching `certificate_url` returns an error.
  - Updated `admin_audit_logs.admin_id` to `UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL` in `20261213000000_comprehensive_security_remediation.sql`.
  - Added `window.addEventListener("focus", handleWindowFocus)` in `src/hooks/useAuth.tsx` to re-fetch `fetchAuthoritativeRole` and session validity when a tab regains focus.
- **Test Result:** *Executed (Mocked Vitest UI test):* Verified `Verify.tsx` aborts without calling `certificates.update` or `verifyCertificateById` on Storage upload error in `src/test/independent-audit-regression.test.tsx`.
- **Residual Risk:** Low. Token refresh and JWT revocation on active backend sessions remain dependent on short Supabase JWT TTL and server-side DB `user_roles` checks inside RLS and Edge Functions (`getUser(token)` + `user_roles` query).

---

### Finding ISA-06: Historical Role Self-Assignment & Unresolved Supabase Project Reference Conflict
- **Severity:** High
- **Affected Files:**
  - `supabase/migrations/20261114000000_harden_account_roles.sql`
  - `supabase/config.toml` (`wvkdgckgylgadailwnte`) vs `.env` / Git commit `3dfb8005` (`whmugoeeqpcefazonuhk`)
- **Evidence:** Historical migration `20261114000000_harden_account_roles.sql` (already in Git history prior to `20261202000000_restrict_public_role_assignment.sql`) permitted signup metadata `recruiter` / `institution` role assignment. Additionally, local repository lacks `.vercel` and `.supabase` link metadata, leaving two project refs unresolved (`wvkdgckgylgadailwnte` vs `whmugoeeqpcefazonuhk`).
- **Remediation:** Documented mandatory SQL audit query for existing `recruiter`, `institution`, and `admin` rows in [LIVE_RLS_TEST_RESULTS.md](file:///Users/tanmay/Downloads/eduproff/LIVE_RLS_TEST_RESULTS.md) and deployment/project resolution blocker in [PRODUCTION_GO_NO_GO_REPORT.md](file:///Users/tanmay/Downloads/eduproff/PRODUCTION_GO_NO_GO_REPORT.md). No remote database was modified.
- **Test Result:** Not executed locally (requires production Supabase & Vercel access).
- **Residual Risk:** **High — Deployment Blocker.**

---

### Finding ISA-07: Deployment Security Headers, Edge CORS, and Rate Limiter Observations
- **Severity:** Low / Informational (with Staging Verification Required)
- **Affected Files:**
  - `vercel.json`
  - `supabase/functions/_shared/cors.ts`
  - `supabase/functions/_shared/security.ts`
- **Evidence:**
  - `vercel.json` sets `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`, and a restrictive `Content-Security-Policy` (`default-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'`, keeping `'unsafe-inline'` in `style-src` for Tailwind/Vite CSS runtime compatibility and allowing `https://*.supabase.co` and `https://formsubmit.co` in `connect-src`).
  - Testing `vite preview` on `http://127.0.0.1:4173/` returned HTTP `200` (`HTML_LEN: 2674`, `HAS_META_CSP: False`) and handled `20/20` concurrent requests; local Vite preview does NOT inject `vercel.json` HTTP headers (only Vercel Edge/CDN applies them).
  - `_shared/cors.ts` restricts origins to `ALLOWED_ORIGINS` / known localhost + `.vercel.app` defaults and sets `Vary: Origin`.
  - `_shared/security.ts` `enforceRateLimit` fails closed on RPC error and delegates concurrency atomicity to Postgres `increment_rate_limit`. `extractClientIp` inspects `cf-connecting-ip`, `x-real-ip`, and `x-forwarded-for`.
- **Residual Risk:** Medium until live Vercel headers and live Supabase Edge Function `ALLOWED_ORIGINS` + `increment_rate_limit` concurrency are verified against staging.

---

## 3. Verification Summary (Strict Mocked vs Real Integration Boundary)

| Check / Tool | Category | Result | Scope & Honest Limitations |
| :--- | :--- | :--- | :--- |
| `npm test -- --reporter=dot` | Vitest Unit + JS/DOM Integration | **Passed (13 files, 77/77 tests)** | Auth/DB/Storage/Edge calls use `vi.mock` stubs; `jsPDF` & `DOMPurify` PDF generation tests execute **unmocked** generating real `%PDF-1.3` bytes. |
| `npx tsc --noEmit` | TypeScript Static Check | **Passed (0 errors)** | Full workspace compilation verified. |
| `npm run lint` | ESLint | **Passed (0 errors, 9 warnings)** | Pre-existing `react-refresh/only-export-components` and 1 `exhaustive-deps` warning only. |
| `npm run build` | Production Bundle | **Passed (682 ms)** | Generated `dist/`; verified bundle contents via secret scanner. |
| `npm audit --json` | Dependency Audit | **Passed (0 vulnerabilities)** | Live npm advisory registry lookup over 537 packages (`dompurify` `3.5.1`, `jspdf` `4.2.1`). |
| Local Vite Preview HTTP & Concurrency Probe | Localhost Runtime | **Executed (`200 OK`, `20/20` concurrent)** | Verified static bundle serving and absence of HTML meta CSP conflicts; Vercel edge headers require Vercel deployment. |
| Repository & Git History Secret Scan (135 commits) | Custom Python Regex Audit | **Executed (see checklist)** | Flagged historical `whmugoeeqpcefazonuhk` fallback commit, publishable key commit `dfc82510`, and project ID mismatch without printing secrets. |
| `semgrep` / `gitleaks` / `trivy` / `OWASP ZAP` | External SAST / Secret / SCA / DAST | **NOT EXECUTED** | Binaries not installed locally on host. |
| Live PostgreSQL / Supabase RLS & Edge Runtime | Live Database / Integration | **NOT EXECUTED** | `docker`, `psql`, `postgres`, `supabase`, `deno` not installed locally. |
