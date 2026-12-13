# Production Go / No-Go Report — EduProff

**Date:** 2026-12-13  
**Branch Reviewed:** `security/comprehensive-remediation`  
**Final Recommendation:** **NO-GO**

---

## 1. Executive Decision Rationale

Although major application, Edge Function, SQL migration, and dependency vulnerabilities have been remediated in code on branch `security/comprehensive-remediation`, deployment to production MUST remain **BLOCKED (NO-GO)** because:

1. **Essential PostgreSQL & Supabase RLS controls have NOT been independently validated against a live database instance.** `docker`, `psql`, `postgres`, `pg_ctl`, `supabase`, and `deno` CLI tools are unavailable in this local audit environment. All TypeScript/React security tests ran under Vitest (`jsdom`) using mocked Supabase clients (`vi.mock`).
2. **Canonical production Supabase project reference remains unresolved.** `supabase/config.toml` points to `wvkdgckgylgadailwnte`, whereas `.env` and commit `3dfb8005` reference `whmugoeeqpcefazonuhk`. No `.vercel` or `.supabase` configuration exists locally to prove which project serves live traffic.
3. **Historical account privilege audit has NOT been executed against remote `auth.users` / `user_roles`.** Historical migration `20261114000000_harden_account_roles.sql` existed before `20261202000000_restrict_public_role_assignment.sql` and allowed signup metadata elevation; production rows must be audited before releasing the new admin/role flows.
4. **Independent external security scanners (`semgrep`, `gitleaks`, `trivy`, `OWASP ZAP`) were NOT executed** because none of those binaries are installed locally.

---

## 2. Control Readiness Matrix

| Security Domain | Code / Migration Status on Branch | Verification Executed | Production Gate Status |
| :--- | :--- | :--- | :--- |
| **Dependencies (`dompurify@3.5.1`, `jspdf@4.2.1`)** | Patched in `package-lock.json` | Live `npm audit` (`0` vulnerabilities across `537` pkgs) + real unmocked `jsPDF` & `DOMPurify` tests | **PASS** (Trivy cross-check pending) |
| **Frontend Build / Type Safety / Lint** | Clean remediation preserved UI | `tsc --noEmit` (`0` errors), `eslint` (`0` errors), `vite build` (`682 ms`), localhost preview `200 OK` (`20/20` concurrent) | **PASS** |
| **Certificate Integrity & Server-Side Hashing** | Fixed `verify-certificate` Storage download, magic-byte validation, SHA-256 on Storage bytes, removed `profiles.full_name` fallback, atomic `pending` update, fail-closed `Verify.tsx` upload | Static invariant tests + mocked UI fail-closed tests | **CONDITIONAL — Needs Live Edge Function + Storage Test** |
| **Database RLS, Triggers & `SECURITY DEFINER` RPCs** | Fixed `REVOKE EXECUTE`, `trg_protect_user_roles_mutations`, `consume_verification_share`, `propagate_issued_certificate_revocation`, consent/share immutability, `admin_audit_logs` `ON DELETE SET NULL` | Static SQL migration audit + test assertions | **BLOCKED — Live Postgres Replay Not Executed** |
| **Supabase Project Identity & Secrets Rotation** | Documented in [SECRET_ROTATION_CHECKLIST.md](file:///Users/tanmay/Downloads/eduproff/SECRET_ROTATION_CHECKLIST.md) | 135-commit Git Python regex scan + `dist/` bundle scan | **BLOCKED — Project Mismatch Unresolved** |
| **External Scanners (SAST / Secret / DAST)** | Not applicable | `semgrep`, `gitleaks`, `trivy`, `OWASP ZAP` not installed locally | **BLOCKED — Not Executed** |

---

## 3. Mandatory Steps Required to Flip Decision from NO-GO to GO

1. **Resolve Production Project Reference:** Verify Vercel Production `VITE_SUPABASE_URL` / `VITE_SUPABASE_PROJECT_ID` and Supabase Dashboard active project (`wvkdgckgylgadailwnte` vs `whmugoeeqpcefazonuhk`), then align `supabase/config.toml` and `.env.example` notes.
2. **Execute Isolated Staging / Local Postgres Validation:**
   - Start clean local Supabase/Postgres (`supabase start` + `supabase db reset`) and verify chronological replay of all 17 migrations plus upgrade replay on a schema snapshot.
   - Execute real HTTP/SQL authorization tests for `anon`, unverified user, `candidate_A`, `candidate_B`, `recruiter`, `institution`, and `admin` across tables, Storage bucket, Edge Functions, RPC endpoints, consent revocation, and `issued_certificates.revoked_at` propagation.
   - Run bounded concurrency stress tests against live `public-verify` (`consume_verification_share` `max_views`) and `verify-certificate` (`duplicate_claim` `23505` + `increment_rate_limit`).
3. **Audit & Remediate Existing Privileged Accounts:** Run the `user_roles` + `auth.users` audit query from [LIVE_RLS_TEST_RESULTS.md](file:///Users/tanmay/Downloads/eduproff/LIVE_RLS_TEST_RESULTS.md) on the confirmed project and revoke any unverified/unauthorized `recruiter`, `institution`, or `admin` grants.
4. **Execute Secret Rotations & Independent Scanners:** Complete [SECRET_ROTATION_CHECKLIST.md](file:///Users/tanmay/Downloads/eduproff/SECRET_ROTATION_CHECKLIST.md) and run `semgrep`, `gitleaks`, `trivy`, and OWASP ZAP baseline scan against staging (`ALLOWED_ORIGINS` locked, Vercel headers live verified via `curl -I`).
5. **Re-verify Vercel Edge Headers After Staging Deploy:** Confirm HTTP response headers (`X-Frame-Options: DENY`, `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`) are actively served by Vercel CDN (not merely configured in `vercel.json`).
