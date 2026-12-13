# Live RLS & Database Security Test Results — EduProff

**Date:** 2026-12-13  
**Git Branch:** `security/comprehensive-remediation`  
**Execution Status:** **LIVE POSTGRESQL VALIDATION NOT EXECUTED (BLOCKER — NO-GO)**

---

## 1. Environment Tooling Check (Directly Observed)

Before attempting Phase 2 local database testing, local binaries were inspected:

- Installed: `node` (`/usr/local/bin/node`), `npm` (`/usr/local/bin/npm`), `python3` (`/usr/bin/python3`)
- **Missing locally:** `docker`, `psql`, `postgres`, `pg_ctl`, `supabase`, `deno`

Because neither PostgreSQL nor a local Docker/Supabase runtime exists on this machine, **zero live PostgreSQL queries, live chronological migration replays, or live RLS policy tests were executed.** No mocked Vitest test is counted or represented as live database validation.

---

## 2. Static SQL Review Findings Identified & Remediated on Branch

Static audit of all 16 historical migrations plus `supabase/migrations/20261213000000_comprehensive_security_remediation.sql` identified the following gaps that were fixed in SQL source (pending live DB validation):

| Finding | Risk Before Independent Fix | Remediation Added to `20261213000000_comprehensive_security_remediation.sql` | Static Verification | Live Postgres Verification |
| :--- | :--- | :--- | :--- | :--- |
| Public/Anon `EXECUTE` grants on `SECURITY DEFINER` RPCs | `increment_rate_limit`, `get_user_role`, `is_email_verified`, `mark_message_as_read` exposed to unauthorized PostgREST RPC calls | Explicit `REVOKE EXECUTE ... FROM PUBLIC` and `anon` (`authenticated` also revoked on `increment_rate_limit` & `consume_verification_share`); added caller checks `auth.uid()` | Verified in `independent-audit-regression.test.tsx` | **NOT EXECUTED** |
| Direct mutations to `public.user_roles` | Guarded only by RLS; lacked trigger-level belt-and-suspenders protection against future permissive policy edits | Added `protect_user_roles_mutations()` + `trg_protect_user_roles_mutations` blocking any non-`service_role` `INSERT`/`UPDATE`/`DELETE` | Verified in `independent-audit-regression.test.tsx` | **NOT EXECUTED** |
| TOCTOU race in `verification_shares.max_views` | Separate `SELECT` + `UPDATE` in `public-verify` allowed concurrent views past `max_views` | Added atomic `consume_verification_share(p_token_hash, p_verifier_ip_hash)` RPC (`service_role` only) | Verified in `independent-audit-regression.test.tsx` | **NOT EXECUTED** |
| Missing `revoked_at` propagation trigger | Revoking `issued_certificates` left previously verified `certificates`, `candidate_consents`, and `verification_shares` active | Added `propagate_issued_certificate_revocation()` + `trg_propagate_issued_certificate_revocation` trigger | Verified in `independent-audit-regression.test.tsx` | **NOT EXECUTED** |
| Missing `expires_at` lock on `issued_certificates` & un-revoke lock on consent/share | Allowed post-creation modification of consent/share scope/expiry/un-revocation | Added `trg_protect_issued_certificate_immutability`, `trg_protect_consent_immutability`, `trg_protect_share_immutability` | Verified in `independent-audit-regression.test.tsx` | **NOT EXECUTED** |
| `admin_audit_logs.admin_id` FK blocked admin account deletion | `REFERENCES auth.users(id)` without `ON DELETE SET NULL` | Altered FK to `admin_id UUID NULL ... ON DELETE SET NULL` | Verified in `independent-audit-regression.test.tsx` | **NOT EXECUTED** |
| Policy idempotency / leftover permissive policies (`"Authenticated users only"`, `"Recruiters can view all uploaded certificates"`, etc.) | Potential failure on upgrade replay or leftover permissive `SELECT` policies | Added `DROP POLICY IF EXISTS` for historical permissive policies and every recreated policy | Static inspection of all 17 SQL files | **NOT EXECUTED** |

---

## 3. Mandatory Staging Verification Suite (Required Before Production Go)

Once `docker` + `supabase start` (or an isolated staging project with fresh backup) is available, execute and pass all checks below:

### A. Fresh Install & Upgrade Replay
1. Confirm `supabase/migrations/20261204000001_allow_signup_role_assignment.sql` and `20261213000000_admin_portal_setup.sql` are absent from deployed migrations.
2. Run `supabase db reset` on a clean local instance to verify all 17 migrations execute cleanly in chronological order (`20260121172022` through `20261213000000`).
3. Replay `20261213000000_comprehensive_security_remediation.sql` on top of a snapshot of the pre-remediation remote schema to validate idempotent upgrades.

### B. Multi-Role Live REST API & SQL Matrix (`anon`, `candidate_A`, `candidate_B`, `unverified_candidate`, `recruiter`, `institution`, `admin`)
1. **`anon` role:**
   - Must receive zero rows / `401`/`403` on direct `GET /rest/v1/profiles`, `certificates`, `issued_certificates`, `candidate_consents`, `verification_shares`, `role_requests`, `admin_audit_logs`, `rate_limits`, `messages`, `user_roles`.
   - Calling `/rest/v1/rpc/get_user_role`, `/is_email_verified`, `/increment_rate_limit`, `/consume_verification_share`, `/mark_message_as_read` must fail (`42501 permission denied`).
2. **Candidate Isolation & Immutability (`candidate_A` vs `candidate_B`):**
   - `candidate_A` cannot `SELECT`, `UPDATE`, or `DELETE` `candidate_B`'s `profiles`, `certificates`, `candidate_consents`, `verification_shares`, `role_requests`, or `storage.objects`.
   - `candidate_A` cannot `INSERT`/`UPDATE` `certificates` with `verification_status = 'verified'` or `trust_score > 0`, nor set `certificate_url` to another user's prefix or `javascript:` URL, nor update `file_sha256` after verification.
   - `unverified_candidate` (`email_confirmed_at IS NULL`) is rejected on `certificates` `INSERT`, `messages` `INSERT`, `candidate_consents` `INSERT`, and `storage.objects` upload.
   - `candidate_A` cannot `INSERT` into `user_roles`, cannot update `candidate_consents.scope` / `expires_at` / un-revoke `revoked_at`, and cannot approve their own `role_requests`.
3. **Consent Expiration & Revocation Latency:**
   - Immediately after `candidate_A` sets `revoked_at = now()` on `candidate_consents` (or after `expires_at <= now()`), `recruiter` `GET /rest/v1/certificates`, `GET /rest/v1/profiles`, and Storage `createSignedUrl` must return empty / `403`.
4. **Institution & Revocation Propagation:**
   - `institution_A` cannot update/revoke `institution_B`'s `issued_certificates` or modify `verification_code` / `recipient_email_hash` / `file_sha256` after issuance.
   - Setting `issued_certificates.revoked_at = now()` must immediately set matching claimed `certificates.verification_status = 'revoked'` and revoke active `candidate_consents` & `verification_shares`.
5. **Historical Privileged Account Audit (Run on Production Read-Only Replica / Before Deployment):**
   ```sql
   SELECT ur.user_id, ur.role, ur.created_at, au.email, au.email_confirmed_at, au.raw_user_meta_data
   FROM public.user_roles ur
   JOIN auth.users au ON au.id = ur.user_id
   WHERE ur.role IN ('recruiter', 'institution', 'admin')
   ORDER BY ur.created_at DESC;
   ```
   Verify every elevated account created around or after `20261114000000_harden_account_roles.sql` was legitimately onboarded; revoke any unverified/unauthorized accounts prior to cutover.
