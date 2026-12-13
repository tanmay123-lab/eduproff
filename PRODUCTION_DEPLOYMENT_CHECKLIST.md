# EduProff Production Deployment Checklist

**Status:** **HOLD FOR EXTERNAL CONFIRMATIONS** — Local code, migrations, Edge Functions, and `vercel.json` are ready on branch `security/comprehensive-remediation`. Do **not** deploy to production until every check below is completed and approved.

---

## 1. Mandatory Pre-Deployment Verifications (Blockers)

- [ ] **Confirm Canonical Production Supabase Project Reference:**
  - Compare `wvkdgckgylgadailwnte` (`supabase/config.toml`) vs `whmugoeeqpcefazonuhk` (`.env` and commit `3dfb800`) inside:
    1. **Vercel Dashboard** → Project Settings → Environment Variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`) for **Production**.
    2. **Supabase Dashboard** → check which project contains live production data, users, and storage objects.
  - Update `supabase/config.toml` `project_id` to match the confirmed production project ref before running any Supabase CLI commands.
- [ ] **Back Up Production Database Before Migrating:**
  - Take a full Supabase database snapshot/backup in the Supabase Dashboard before applying `20261213000000_comprehensive_security_remediation.sql`.
- [ ] **Confirm Insecure Migrations Were Never Applied Remotely:**
  - Inspect `supabase_migrations.schema_migrations` on the live project to verify `20261204000001_allow_signup_role_assignment` and `20261213000000_admin_portal_setup` are **not** present.
  - If `20261204000001` was ever manually executed remotely, audit all `recruiter`/`institution` accounts in `public.user_roles` and downgrade unverified accounts to `'candidate'`.

---

## 2. Supabase Dashboard & Edge Function Configuration

- [ ] **Authentication Settings (Supabase Dashboard → Authentication):**
  - Enable **Confirm email** (required so unverified emails cannot obtain verified sessions).
  - Set **Minimum password length** to `10` (matching `src/pages/Auth.tsx`) and enable **Leaked password protection (HIBP)**.
  - Restrict **Redirect URLs** strictly to exact production/staging URLs (e.g., `https://<your-domain>/auth` — remove wildcard `*` entries).
  - Verify Google OAuth Client ID/Secret and authorized redirect URI.
- [ ] **Provision Initial Administrator Account Out-of-Band:**
  - Create the admin account via Supabase Dashboard (or secure script using a strong randomly generated password/MFA), confirm email, and insert `(user_id, 'admin')` into `public.user_roles`.
- [ ] **Deploy Database Migration:**
  - Review `supabase/migrations/20261213000000_comprehensive_security_remediation.sql` and apply via `supabase db push` after confirming the target project.
- [ ] **Configure Edge Function Secrets & Deploy:**
  - Set `ALLOWED_ORIGINS` secret in Supabase Edge Function environment (comma-separated exact production URLs, e.g., `https://eduproff.vercel.app,https://<custom-domain>`).
  - Deploy all Edge Functions (`admin-action`, `verify-certificate`, `public-verify`, `assign-role`) ensuring `supabase/functions/_shared/` is bundled.
  - Verify Gateway JWT settings match `supabase/config.toml` (`verify_jwt = true` on `admin-action`, `verify-certificate`, `assign-role`; `verify_jwt = false` on `public-verify`).

---

## 3. Vercel & Dependency Checks

- [ ] **Verify Vercel Environment Variables (Production):**
  - `VITE_SUPABASE_URL` (confirmed production URL)
  - `VITE_SUPABASE_PUBLISHABLE_KEY` (confirmed production anon/publishable key — never `SERVICE_ROLE_KEY`)
  - Ensure `VITE_ENABLE_OCR` is unset or `false` unless explicitly intended.
- [ ] **Verify CSP & Headers (`vercel.json`):**
  - After deployment, inspect HTTP response headers on `/` and confirm `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, and `X-Content-Type-Options: nosniff` are present.
  - Confirm signed PDF previews in `RecruiterCertificateInspector` and `AdminCertificates` load cleanly under `frame-src 'self' https://*.supabase.co`.
- [ ] **Resolve `dompurify` Transitive High Advisory (`GHSA-hrxw-jjj6-2g2j` / `GHSA-qm7q-q8h9-jg8q`):**
  - Evaluate upgrading `dompurify` to `>=3.5.0` (e.g. via `package.json` `overrides` or `jspdf` update) and re-run `npm audit --omit=dev` and `GenerateCV` PDF tests.

---

## 4. Post-Deployment Staging / Production Smoke Tests

- [ ] Anonymous user: verify `/student`, `/recruiter`, `/institution`, `/admin` redirect to `/auth`; verify `/check` returns `found: false` for unknown IDs and enforces 20 req / 5 min rate limit (`429`).
- [ ] Candidate: sign up (verify DB assigns `'candidate'` only), confirm email, upload a certificate, verify against `issued_certificates`, confirm attempting to `UPDATE` `title`/`issuer`/`certificate_url` on a verified row fails via RLS trigger, grant & revoke recruiter consent, and create & revoke a scoped share link.
- [ ] Recruiter: verify recruiter only sees consented candidate profiles/certificates and cannot read unconsented records or storage objects.
- [ ] Institution: issue certificate with `recipient_email_hash` + `document_sha256`, confirm revocation works (`revoked_at`) and revoked certificates fail verification.
- [ ] Administrator: sign in at `/admin`, approve/reject a `role_requests` entry, verify `admin_audit_logs` records the action.
