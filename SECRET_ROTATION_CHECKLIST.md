# Secret & Credential Rotation Checklist — EduProff

**Date:** 2026-12-13  
**Git Branch:** `security/comprehensive-remediation`  
**Audit Scope:** Working tree (`src/`, `supabase/`, `.env*`, `vercel.json`), compiled production bundle (`dist/`), and all **135 commits** in Git history (`git log --all`).

> **Security Policy Compliance:** All real token strings, keys, and project URLs were masked (`...[REDACTED]`) during scanning; no secret values are recorded in this document.

---

## 1. Secret Scan Tooling & Coverage

- **Executed:** Custom Python scanner over working tree, `dist/` production bundle, and all `135` Git commits (`JWT_TOKEN`, `sb_secret_`/`sb_publishable_`, private key headers, AWS keys, Stripe keys, `SUPABASE_SERVICE_ROLE_KEY`, legacy admin passcodes, and both conflicting Supabase project references).
- **Not Executed:** `gitleaks` (`which gitleaks` confirmed not installed locally).

---

## 2. Observed Findings Across Workspace, Bundles, and Git History

| Finding | Location / Commit | Classification | Action / Rotation Needed |
| :--- | :--- | :--- | :--- |
| Supabase project ref `whmugoeeqpcefazonuhk` + publishable key (`sb_publish...`) | `.env` (untracked per `git ls-files .env`), `dist/assets/index-CmroeLdi.js`, and historical commits `dfc82510` (2026-11-14) & `3dfb8005` (2026-11-05) in `src/integrations/supabase/client.ts` | Client/Publishable identifier & Project Ref mismatch | Confirm whether `whmugoeeqpcefazonuhk` or `wvkdgckgylgadailwnte` is production; remove fallback commit history via key rotation/re-issuance if either key was decoupled from RLS policies. |
| Supabase project ref `wvkdgckgylgadailwnte` | `supabase/config.toml` (and commits `e6a40633`, `3db57946`) | Project Ref mismatch | Confirm canonical project in Vercel & Supabase Dashboard before any CLI link/push. |
| `SUPABASE_SERVICE_ROLE_KEY` env references | `supabase/functions/admin-action/index.ts`, `public-verify/index.ts`, `verify-certificate/index.ts` (read via `Deno.env.get`) | Server-side secret **reference only** (no literal key committed in code or `dist/`) | Keep restricted strictly to Supabase Edge Function secrets; **never** expose with `VITE_` prefix. Rotate on cadence or if ever exposed in CI/dashboards. |
| Historical client-side offline auth & admin portal fallback artifacts | Git commits prior to remediation (e.g., `36f20ce`, `d90772f`, `56ebef9`) | Remediated in current workspace (`src/` & backups moved to scratch) | Audit and rotate any demo/test admin credentials or passcodes ever entered in staging/prod dashboards. |
| Raw JWT / AWS / Stripe / Private Keys | Full workspace, `dist/`, and 135 Git commits scanned | **None detected** (`0` hits) | Run `gitleaks detect --source .` in CI as independent verification before production release. |

---

## 3. Mandatory Rotation & Hygiene Checklist (Pre-Production)

- [ ] **Resolve Supabase Project Mismatch Authoritatively:** Compare `VITE_SUPABASE_URL` / `VITE_SUPABASE_PROJECT_ID` in **Vercel Project Settings -> Environment Variables (Production)** against active project data in **Supabase Dashboard** (`wvkdgckgylgadailwnte` vs `whmugoeeqpcefazonuhk`).
- [ ] **Rotate Supabase Service Role Key (Both Projects if unsure):** In Supabase Dashboard -> Project Settings -> API, rotate `service_role` secret and re-verify Edge Functions (`admin-action`, `verify-certificate`, `public-verify`) inherit the updated runtime secret.
- [ ] **Rotate Supabase JWT Secret (Recommended Post-Incident):** If any unauthorized `user_roles` assignments or compromised tokens existed historically, rotating the JWT secret invalidates all previously issued refresh/access tokens across candidates, recruiters, institutions, and admins.
- [ ] **Verify Publishable/Anon Keys:** Regenerate publishable/anon key for the non-canonical / deprecated project and verify RLS denies all anonymous/public writes on the canonical project.
- [ ] **Audit & Rotate OAuth Provider Client Secrets (Google OAuth):** Rotate Google OAuth Client Secret in Google Cloud Console & Supabase Auth Providers and verify exact redirect URL allowlist (`https://<prod-domain>/auth`).
- [ ] **Audit Edge Function Environment Secrets:** Confirm `ALLOWED_ORIGINS` is explicitly set in Supabase Edge Function secrets to exact production origin(s) (not wildcard `*`).
- [ ] **Run Independent `gitleaks` Scan in CI:** Execute `gitleaks detect --verbose --redact` on full git history before tagging production release.
- [ ] **Verify `.gitignore` Enforcement:** `.env` and `.env.*` (except `.env.example`) remain excluded (`git ls-files .env` returned empty). Never commit `.env` or production backups into Git.
