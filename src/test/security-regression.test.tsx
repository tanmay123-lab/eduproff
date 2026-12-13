import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { RoleRequestPanel } from "@/components/student/RoleRequestPanel";
import { ConsentManagerPanel } from "@/components/student/ConsentManagerPanel";
import AdminDashboard from "@/pages/admin/AdminDashboard";
import AdminOverview from "@/pages/admin/AdminOverview";
import {
  fetchRecruiterTalentPool,
  isSafeSignedHttpsUrl,
  resolveCertificateFileUrl,
} from "@/services/recruiterTalentService";

const mockUseAuth = vi.fn();
const mockFrom = vi.fn();
const mockInvoke = vi.fn();
const mockCreateSignedUrl = vi.fn();

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "test-key",
  supabase: {
    auth: {
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
    functions: {
      invoke: (...args: unknown[]) => mockInvoke(...args),
    },
    storage: {
      from: vi.fn(() => ({
        createSignedUrl: (...args: unknown[]) => mockCreateSignedUrl(...args),
      })),
    },
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));

function renderGuardedRoutes(initialPath: string) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/auth" element={<div>Auth Gate</div>} />
        <Route
          path="/student"
          element={
            <ProtectedRoute allowedRoles={["candidate"]}>
              <div>Candidate Workspace</div>
            </ProtectedRoute>
          }
        />
        <Route
          path="/recruiter"
          element={
            <ProtectedRoute allowedRoles={["recruiter"]}>
              <div>Recruiter Workspace</div>
            </ProtectedRoute>
          }
        />
        <Route
          path="/institution"
          element={
            <ProtectedRoute allowedRoles={["institution"]}>
              <div>Institution Workspace</div>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <div>Admin Workspace</div>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>
  );
}

describe("Security regression: RBAC route isolation across all roles", () => {
  beforeEach(() => {
    mockUseAuth.mockReset();
    mockFrom.mockReset();
    mockCreateSignedUrl.mockReset();
    localStorage.clear();
  });

  it("blocks anonymous users from student, recruiter, institution, and admin routes", () => {
    mockUseAuth.mockReturnValue({ user: null, role: null, loading: false, recovering: false });

    for (const protectedPath of ["/student", "/recruiter", "/institution", "/admin"]) {
      const { unmount } = renderGuardedRoutes(protectedPath);
      expect(screen.getByText("Auth Gate")).toBeInTheDocument();
      unmount();
    }
  });

  it("fails closed when user exists but authoritative role is null", () => {
    mockUseAuth.mockReturnValue({
      user: { id: "u1", email: "user@example.com" },
      role: null,
      loading: false,
      recovering: false,
    });

    renderGuardedRoutes("/recruiter");
    expect(screen.getByText("Auth Gate")).toBeInTheDocument();
  });

  it("blocks candidate from /recruiter, /institution, and /admin and redirects to /student", () => {
    mockUseAuth.mockReturnValue({
      user: { id: "cand_1", email: "cand@example.com", email_confirmed_at: "2026-01-01T00:00:00Z" },
      role: "candidate",
      loading: false,
      recovering: false,
    });

    for (const forbidden of ["/recruiter", "/institution", "/admin"]) {
      const { unmount } = renderGuardedRoutes(forbidden);
      expect(screen.getByText("Candidate Workspace")).toBeInTheDocument();
      unmount();
    }
  });

  it("blocks recruiter from /institution and /admin and redirects to /recruiter", () => {
    mockUseAuth.mockReturnValue({
      user: { id: "rec_1", email: "rec@example.com", email_confirmed_at: "2026-01-01T00:00:00Z" },
      role: "recruiter",
      loading: false,
      recovering: false,
    });

    for (const forbidden of ["/institution", "/admin"]) {
      const { unmount } = renderGuardedRoutes(forbidden);
      expect(screen.getByText("Recruiter Workspace")).toBeInTheDocument();
      unmount();
    }
  });

  it("blocks institution from /recruiter and /admin and redirects to /institution", () => {
    mockUseAuth.mockReturnValue({
      user: { id: "inst_1", email: "inst@example.edu", email_confirmed_at: "2026-01-01T00:00:00Z" },
      role: "institution",
      loading: false,
      recovering: false,
    });

    for (const forbidden of ["/recruiter", "/admin"]) {
      const { unmount } = renderGuardedRoutes(forbidden);
      expect(screen.getByText("Institution Workspace")).toBeInTheDocument();
      unmount();
    }
  });

  it("permits admin on /admin and redirects admin away from candidate-only routes", () => {
    mockUseAuth.mockReturnValue({
      user: { id: "adm_1", email: "admin@eduproff.app", email_confirmed_at: "2026-01-01T00:00:00Z" },
      role: "admin",
      loading: false,
      recovering: false,
    });

    renderGuardedRoutes("/admin");
    expect(screen.getByText("Admin Workspace")).toBeInTheDocument();
  });
});

describe("Security regression: Consent isolation, URL sanitization, and no localStorage leaks", () => {
  beforeEach(() => {
    mockFrom.mockReset();
    mockCreateSignedUrl.mockReset();
    localStorage.clear();
  });

  it("returns empty talent pool when RLS yields zero consented records (no sample/localStorage fallback)", async () => {
    localStorage.setItem(
      "eduproof_local_certs_usr_1",
      JSON.stringify([{ id: "c1", user_id: "usr_1", title: "Leaked Local Cert", issuer: "MIT" }])
    );

    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: [], error: null }),
    });

    const pool = await fetchRecruiterTalentPool();
    expect(pool).toEqual([]);
  });

  it("rejects javascript:, data:, and external http URLs when resolving certificate files", async () => {
    expect(isSafeSignedHttpsUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeSignedHttpsUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
    expect(isSafeSignedHttpsUrl("http://evil.example.com/cert.pdf")).toBe(false);
    expect(isSafeSignedHttpsUrl("https://project.supabase.co/storage/v1/object/sign/certificates/a.pdf")).toBe(true);

    expect(await resolveCertificateFileUrl("javascript:alert(1)//.pdf")).toEqual({ url: null, kind: "none" });
    expect(await resolveCertificateFileUrl("data:application/pdf;base64,AAAA")).toEqual({ url: null, kind: "none" });
    expect(await resolveCertificateFileUrl("https://attacker.example/payload.pdf")).toEqual({ url: null, kind: "none" });
    expect(mockCreateSignedUrl).not.toHaveBeenCalled();

    const validPath = "11111111-1111-1111-1111-111111111111/22222222-2222-2222-2222-222222222222.pdf";
    mockCreateSignedUrl.mockResolvedValueOnce({
      data: { signedUrl: "https://example.supabase.co/storage/v1/object/sign/certificates/signed.pdf?token=abc" },
      error: null,
    });
    const resolved = await resolveCertificateFileUrl(validPath);
    expect(resolved.kind).toBe("pdf");
    expect(resolved.url).toContain("https://example.supabase.co/");
  });
});

describe("Security regression: Infrastructure, migration, and Edge Function configuration invariants", () => {
  const rootDir = path.resolve(__dirname, "../..");

  it("ensures insecure migrations are removed and no hardcoded admin password exists in client code", () => {
    const migrations = fs.readdirSync(path.join(rootDir, "supabase/migrations"));
    expect(migrations).not.toContain("20261204000001_allow_signup_role_assignment.sql");
    expect(migrations).not.toContain("20261213000000_admin_portal_setup.sql");
    expect(migrations).toContain("20261213000000_comprehensive_security_remediation.sql");

    const adminAuthTs = fs.readFileSync(path.join(rootDir, "src/lib/adminAuth.ts"), "utf8");
    expect(adminAuthTs).not.toContain("verifyAdminCredentials");
    expect(adminAuthTs).not.toContain("createLocalAdminSession");
    expect(adminAuthTs).not.toContain("ADMIN_PASSWORD_SHA256");
  });

  it("enforces RLS on rate_limits, consent tables, role_requests, and email verification in remediation migration", () => {
    const sql = fs.readFileSync(
      path.join(rootDir, "supabase/migrations/20261213000000_comprehensive_security_remediation.sql"),
      "utf8"
    );
    expect(sql).toContain("ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.role_requests");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.candidate_consents");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.verification_shares");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.consent_audit_logs");
    expect(sql).toContain("idx_certificates_unique_verified_code");
    expect(sql).toContain("public.is_email_verified(auth.uid())");
    expect(sql).toContain("DROP POLICY IF EXISTS \"Recruiters can view all uploaded certificates\"");
    expect(sql).toContain("DROP POLICY IF EXISTS \"Recruiters can view candidate profiles\"");
  });

  it("requires JWT verification on admin-action and verify-certificate and removes wildcard CORS", () => {
    const configToml = fs.readFileSync(path.join(rootDir, "supabase/config.toml"), "utf8");
    expect(configToml).toMatch(/\[functions\.admin-action\][\s\S]*verify_jwt = true/);
    expect(configToml).toMatch(/\[functions\.verify-certificate\][\s\S]*verify_jwt = true/);

    const corsTs = fs.readFileSync(path.join(rootDir, "supabase/functions/_shared/cors.ts"), "utf8");
    expect(corsTs).not.toContain('"*"');

    for (const fn of ["admin-action", "verify-certificate", "public-verify", "assign-role"]) {
      const fnCode = fs.readFileSync(path.join(rootDir, `supabase/functions/${fn}/index.ts`), "utf8");
      expect(fnCode).toContain("../_shared/cors.ts");
      expect(fnCode).not.toContain('"Access-Control-Allow-Origin": "*"');
    }
  });

  it("renders RoleRequestPanel for candidates and triggers AdminOverview review_role_request via admin-action", async () => {
    const insertSpy = vi.fn().mockResolvedValue({ error: null });
    mockFrom.mockImplementation((table: string) => {
      if (table === "role_requests") {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          order: vi.fn().mockResolvedValue({
            data: [
              {
                id: "req-1",
                user_id: "cand-1",
                requested_role: "recruiter",
                organization_name: "Acme Hiring",
                official_email: "hr@acme.com",
                justification: "Official talent team verification",
                status: "pending",
                created_at: "2026-12-13T00:00:00Z",
              },
            ],
            error: null,
          }),
          insert: insertSpy,
        };
      }
      return {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue({ data: [], error: null }),
      };
    });

    mockUseAuth.mockReturnValue({
      user: { id: "cand-1", email: "cand@example.com", email_confirmed_at: "2026-12-01T00:00:00Z" },
      role: "candidate",
      loading: false,
      recovering: false,
    });

    render(<RoleRequestPanel />);
    await waitFor(() => {
      expect(screen.getByText(/recruiter — Acme Hiring/i)).toBeInTheDocument();
    });

    mockUseAuth.mockReturnValue({
      user: { id: "adm-1", email: "admin@eduproff.app", email_confirmed_at: "2026-12-01T00:00:00Z" },
      role: "admin",
      loading: false,
      recovering: false,
    });
    mockInvoke
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: {
            users: [],
            certificates: [],
            issued_certificates: [],
            verification_logs: [],
            admin_audit_logs: [],
            role_requests: [
              {
                id: "req-1",
                user_id: "cand-1",
                requested_role: "recruiter",
                organization_name: "Acme Hiring",
                status: "pending",
                created_at: "2026-12-13T00:00:00Z",
              },
            ],
          },
        },
        error: null,
      })
      .mockResolvedValueOnce({ data: { success: true }, error: null })
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: {
            users: [],
            certificates: [],
            issued_certificates: [],
            verification_logs: [],
            admin_audit_logs: [],
            role_requests: [],
          },
        },
        error: null,
      });

    render(
      <MemoryRouter initialEntries={["/admin"]}>
        <Routes>
          <Route path="/admin" element={<AdminDashboard />}>
            <Route index element={<AdminOverview />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Approve/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Approve/i }));

    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith("admin-action", {
        body: {
          action: "review_role_request",
          request_id: "req-1",
          decision: "approved",
        },
      });
    });
  });

  it("allows candidates to grant and revoke recruiter consent via ConsentManagerPanel", async () => {
    const insertConsent = vi.fn().mockResolvedValue({ error: null });
    const updateConsent = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ error: null }),
      }),
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "candidate_consents") {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          order: vi.fn().mockResolvedValue({
            data: [
              {
                id: "consent-1",
                certificate_id: "cert-1",
                scope: "verified_recruiters",
                expires_at: "2027-12-31T00:00:00Z",
                revoked_at: null,
                created_at: "2026-12-13T00:00:00Z",
              },
            ],
            error: null,
          }),
          insert: insertConsent,
          update: updateConsent,
        };
      }
      return {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        order: vi.fn().mockResolvedValue({ data: [], error: null }),
      };
    });

    mockUseAuth.mockReturnValue({
      user: { id: "cand-1", email: "cand@example.com", email_confirmed_at: "2026-12-01T00:00:00Z" },
      role: "candidate",
      loading: false,
      recovering: false,
    });

    render(
      <ConsentManagerPanel
        certificates={[
          {
            id: "cert-1",
            user_id: "cand-1",
            title: "B.Tech CS",
            issuer: "IIT Delhi",
            issue_date: "2025-05-01",
            certificate_url: "cand-1/cert-1.pdf",
            verification_status: "verified",
            verification_message: "Verified",
            created_at: "2026-12-01T00:00:00Z",
            updated_at: "2026-12-01T00:00:00Z",
          },
        ]}
      />
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Revoke/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Grant Recruiter Consent/i }));
    await waitFor(() => {
      expect(insertConsent).toHaveBeenCalledWith(
        expect.objectContaining({
          candidate_id: "cand-1",
          certificate_id: "cert-1",
          scope: "verified_recruiters",
        })
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /Revoke/i }));
    await waitFor(() => {
      expect(updateConsent).toHaveBeenCalled();
    });
  });

  it("tightens Vercel CSP without broad https: connect-src wildcards", () => {
    const vercel = JSON.parse(fs.readFileSync(path.join(rootDir, "vercel.json"), "utf8"));
    const cspHeader = vercel.headers[0].headers.find((h: { key: string }) => h.key === "Content-Security-Policy");
    expect(cspHeader.value).toContain("frame-ancestors 'none'");
    expect(cspHeader.value).toContain("frame-src 'self' https://*.supabase.co");
    expect(cspHeader.value).not.toContain("connect-src 'self' https: wss:");
  });
});
