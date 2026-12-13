# EduProff Database & RLS Security Audit

**Migration Baseline Audited:** All files in `supabase/migrations/` through `20261213000000_comprehensive_security_remediation.sql`.

---

## 1. Table-by-Table RLS & Trigger Posture

| Table | RLS Enabled | `anon` Access | `authenticated` Access | Key Protections & Triggers |
| --- | :---: | --- | --- | --- |
| `public.profiles` | Yes | None | `SELECT` own row; `INSERT`/`UPDATE` own row; `SELECT` consented candidates by verified `recruiter`; `SELECT` all by `admin`. | `protect_profile_system_columns()` locks `id`, `user_id`, `created_at`. Bulk recruiter `SELECT` removed. |
| `public.user_roles` | Yes | None | `SELECT` own role or all by `admin`. **No client `INSERT`/`UPDATE`/`DELETE`.** | `handle_new_user_role()` always assigns `'candidate'` on signup; `get_user_role()` uses deterministic precedence; `role_requests` + `admin-action` manage promotions. |
| `public.role_requests` | Yes | None | `SELECT` own requests (or all by `admin`); `INSERT` by email-verified user with forced `status='pending'`, `reviewed_by IS NULL`. | Unique partial index `idx_role_requests_one_pending_per_user`; approvals/rejections strictly via `service_role` in `admin-action`. |
| `public.certificates` | Yes | None | Owner `SELECT`/`INSERT`/`UPDATE`/`DELETE` (requires `is_email_verified(auth.uid())` on writes); `SELECT` by verified `recruiter` **only via active `candidate_consents`**; `SELECT` all by `admin`. | `protect_certificate_verification_status()` blocks client edits to `verification_status`, `verification_message`, `trust_score`, `verified_at`, `ai_evidence`, `user_id`, `id`, `created_at`; freezes `title`, `issuer`, `issue_date`, `certificate_code`, `file_sha256`, `certificate_url` once non-`pending`; validates storage path format; `idx_certificates_unique_verified_code` blocks cross-student code reuse. |
| `public.issued_certificates` | Yes | None | Issuing `institution` (verified email) `INSERT`/`SELECT`/`UPDATE` (revocation only); `SELECT` all by `admin`. Hard `DELETE` dropped. | `protect_issued_certificate_immutability()` prevents altering core fields or un-revoking; stores `recipient_email_hash`, `document_sha256`, `revoked_at`, `expires_at`. |
| `public.candidate_consents` | Yes | None | Candidate `SELECT`/`INSERT`/`UPDATE` (revoke) own consents; verified `recruiter` `SELECT` active, non-expired, non-revoked consents granted to them. | `chk_consent_recruiter_scope` constraint + `trg_log_consent_lifecycle` automatic audit trigger. |
| `public.verification_shares` | Yes | None | Candidate `SELECT`/`INSERT`/`UPDATE` (revoke) own shares; Edge Function `public-verify` validates `token_hash` via `service_role`. | High-entropy SHA-256 `token_hash` unique index + `trg_log_share_lifecycle` audit trigger. |
| `public.consent_audit_logs` | Yes | None | Candidate `SELECT` own logs; `admin` `SELECT` all. Inserts strictly via triggers/`service_role`. | Immutable audit log of consent grants, revocations, share creation, and share access. |
| `public.verification_logs` | Yes | None | Recruiter `SELECT` own logs; Institution `SELECT` logs for own `issued_certificates`; `admin` `SELECT` all. **No client `INSERT`.** | Forged log prevention: only `verify-certificate` (`service_role`) writes logs using JWT-derived `recruiter_id`. |
| `public.rate_limits` | **Yes (Restored)** | None | None. | Re-enabled RLS (fixing `20260210083858`); accessed strictly via `increment_rate_limit()` `SECURITY DEFINER` RPC (`service_role` only). |
| `public.admin_audit_logs` | Yes | None | `admin` `SELECT` only. **No client `INSERT`.** | Written exclusively by `admin-action` Edge Function via `service_role`. |
| `public.messages` | Yes | None | Sender/recipient `SELECT`; sender `INSERT`; recipient `UPDATE` (`is_read` only). | `protect_message_updates()` locks `sender_id`, `recipient_id`, `content`, `created_at`. (Note: consider adding per-user message rate limit before enabling messaging UI). |
| `storage.objects` (`certificates`) | Yes | None | Owner `SELECT`/`INSERT`/`UPDATE`/`DELETE` in `${auth.uid()}/...` (verified email required for writes); verified `recruiter` `SELECT` **only for exact `c.certificate_url = name` with active `candidate_consents`**; `admin` `SELECT`. | Bucket `public = false`, `file_size_limit = 10MB`, `allowed_mime_types = ['application/pdf', 'image/jpeg', 'image/png']`. Eliminated `LIKE '%/' || name` wildcard match. |

---

## 2. Removed Insecure Migrations
- `20261204000001_allow_signup_role_assignment.sql` (uncommitted): Restored user-controlled `signup_role`/`requested_role` metadata privilege escalation. **Backed up and removed.**
- `20261213000000_admin_portal_setup.sql` (concurrent draft): Contained hardcoded plaintext password seed (`tanmay123@`) and permissive client `DELETE`/`INSERT` policies. **Backed up and removed; read-only admin `SELECT` policies merged safely into `20261213000000_comprehensive_security_remediation.sql`.**
