# Dependency Remediation Report — EduProff

**Date:** 2026-12-13  
**Git Branch:** `security/comprehensive-remediation`  
**Audit Tool:** `npm audit --json` (online registry query executed with `BypassSandbox: true`)

---

## 1. Initial Advisory Investigation

Prior audit identified XSS / DOMPurify advisories affecting transitive `dompurify` pulled by `jspdf` (`^4.0.0`). Inspection of package metadata showed:

- Installed `jspdf`: `4.2.1` (latest published release at audit time)
- `jspdf@4.2.1` optional dependency range: `"dompurify": "^3.3.1"`
- Previously locked transitive `dompurify` version in `package-lock.json`: `3.4.17`
- Latest compatible semver release matching `^3.3.1`: `3.5.1`

---

## 2. Remediated Upgrade Applied (Safest Compatible Path)

Instead of running `npm audit fix --force` (which can introduce breaking major upgrades), a targeted compatible update was applied:

```bash
npm update dompurify
```

### Observed File Changes
- `package.json`: **Unchanged** (`git diff package.json` returned empty).
- `package-lock.json`: Updated `dompurify` from `3.4.17` to **`3.5.1`** (`1 package changed`).

### Installed Dependency Tree Verified (`npm ls dompurify jspdf --json`)
```json
{
  "jspdf": {
    "version": "4.2.1",
    "dependencies": {
      "dompurify": {
        "version": "3.5.1"
      }
    }
  }
}
```

---

## 3. Post-Remediation Audit & Functional PDF/Preview Verification

### A. `npm audit --json` Result (Executed After All Fixes)
- **`total` vulnerabilities:** `0` (`info: 0`, `low: 0`, `moderate: 0`, `high: 0`, `critical: 0`)
- **Packages audited:** `537` total (`prod: 247`, `dev: 263`, `optional: 69`, `peer: 12`)

### B. External SCA Binary Status (`trivy`)
- `trivy` CLI is **NOT INSTALLED** in the local environment (`which trivy` returned not found). Container/OS/lockfile cross-checking with Trivy was therefore **not executed**.

### C. Functional PDF Generation, DOMPurify Sanitization & Certificate Preview Testing
All PDF generation and UI preview tests ran **after** upgrading `dompurify` to `3.5.1` and passed in `src/test/independent-audit-regression.test.tsx`:

1. **Unmocked `jsPDF` Binary Generation:**
   - Instantiated real `new jsPDF()` (`4.2.1`), rendered candidate headings/text, called `doc.output("arraybuffer")`.
   - Verified valid PDF magic header (`%PDF-1.`), trailer marker (`%%EOF`), and non-empty byte stream (`> 500` bytes).
2. **Unmocked `DOMPurify` XSS Sanitization (`3.5.1`):**
   - Verified `DOMPurify.sanitize('<img src=x onerror="alert(1)"><p>Verified Credential</p>')` stripped `onerror` while preserving `<p>Verified Credential</p>`.
3. **`GenerateCV` Page Export End-to-End (`src/pages/GenerateCV.tsx`):**
   - Rendered `<GenerateCV />` with mocked Auth/Certificates and **real unmocked `jsPDF`**, clicked **Download CV as PDF**, and verified `toast.success("CV generated successfully!")`, `0` error toasts, and verified the generated PDF output started with `%PDF-1.`, contained `%%EOF`, `Producer (jsPDF 4.2.1)`, and rendered `EduProff Institute` text without errors (temporary file deleted cleanly in test teardown).
4. **Certificate Preview & Scoped Share Link (`src/components/student/CertificateCard.tsx`):**
   - Verified `CertificateCard` requests signed Storage URL, validates `https://` origin via `isSafeSignedHttpsUrl`, renders the **View PDF** link for PDF certificates, and inserts SHA-256 `token_hash` (64 hex chars) + 8-char `token_prefix` into `verification_shares`.
5. **Production Bundle Verification (`npm run build`):**
   - Built `dist/` cleanly in `682 ms` (`purify.es-*.js` and `pdf-*.js` chunks bundled cleanly).
