import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import AdminDashboard from "@/pages/admin/AdminDashboard";
import AdminOverview from "@/pages/admin/AdminOverview";
import AdminCertificates from "@/pages/admin/AdminCertificates";
import AdminUsers from "@/pages/admin/AdminUsers";
import AdminAuditLogs from "@/pages/admin/AdminAuditLogs";

const mockSignInWithPassword = vi.fn();
const mockInvoke = vi.fn();
const mockEqRoles = vi.fn();

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

beforeAll(() => {
  window.scrollTo = vi.fn();
});

vi.mock("@/integrations/supabase/client", () => ({
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "test-key",
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
      signInWithPassword: (...args: unknown[]) => mockSignInWithPassword(...args),
      signOut: vi.fn().mockResolvedValue({ error: null }),
    },
    functions: {
      invoke: (...args: unknown[]) => mockInvoke(...args),
    },
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: (...args: unknown[]) => mockEqRoles(...args),
    })),
  },
}));

function renderAdminApp(initialPath = "/admin") {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        <Routes>
          <Route path="/admin" element={<AdminDashboard />}>
            <Route index element={<AdminOverview />} />
            <Route path="certificates" element={<AdminCertificates />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="logs" element={<AdminAuditLogs />} />
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe("Admin Portal authentication and dashboard (fail-closed, server-verified)", () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    mockSignInWithPassword.mockReset();
    mockInvoke.mockReset();
    mockEqRoles.mockReset();
  });

  it("renders Admin Portal Sign In gate and signs in strictly via Supabase Auth + DB admin role", async () => {
    mockSignInWithPassword.mockResolvedValueOnce({
      data: {
        user: { id: "adm-uuid-1", email: "admin@eduproff.com", email_confirmed_at: "2026-01-01T00:00:00Z" },
        session: {
          access_token: "jwt_admin",
          user: { id: "adm-uuid-1", email: "admin@eduproff.com", email_confirmed_at: "2026-01-01T00:00:00Z" },
        },
      },
      error: null,
    });
    mockEqRoles.mockResolvedValue({ data: [{ role: "admin" }], error: null });
    mockInvoke.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          users: [
            {
              user_id: "adm-uuid-1",
              full_name: "EduProff Admin",
              role: "admin",
              created_at: "2026-01-01T00:00:00Z",
            },
          ],
          certificates: [],
          issued_certificates: [],
          verification_logs: [],
          admin_audit_logs: [],
          role_requests: [],
        },
      },
      error: null,
    });

    renderAdminApp("/admin");

    expect(await screen.findByText(/Admin Portal Sign In/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Admin ID/i), {
      target: { value: "admin@eduproff.com" },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: "ValidServerSecret123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Enter Admin Portal/i }));

    await waitFor(() => {
      expect(screen.getByText(/EduProff Admin Portal/i)).toBeInTheDocument();
      expect(screen.getByText(/Pending Certificate Queue/i)).toBeInTheDocument();
    });
    expect(mockInvoke).toHaveBeenCalledWith("admin-action", { body: { action: "list_overview" } });
  });

  it("rejects non-admin accounts attempting to enter Admin Portal", async () => {
    mockSignInWithPassword.mockResolvedValueOnce({
      data: {
        user: { id: "cand-uuid-1", email: "cand@eduproff.com" },
        session: {
          access_token: "jwt_cand",
          user: { id: "cand-uuid-1", email: "cand@eduproff.com" },
        },
      },
      error: null,
    });
    mockEqRoles.mockResolvedValue({ data: [{ role: "candidate" }], error: null });

    renderAdminApp("/admin");

    expect(await screen.findByText(/Admin Portal Sign In/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Admin ID/i), {
      target: { value: "cand@eduproff.com" },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: "CandidatePass123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Enter Admin Portal/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/does not have administrator privileges/i);
    });
    expect(screen.queryByText(/EduProff Admin Portal/i)).not.toBeInTheDocument();
  });

  it("fails closed when Supabase Auth rejects credentials (no hardcoded client password bypass)", async () => {
    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: new Error("Invalid login credentials"),
    });

    renderAdminApp("/admin");

    expect(await screen.findByText(/Admin Portal Sign In/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Admin ID/i), {
      target: { value: "eduproff@gmail.com" },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: "tanmay123@" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Enter Admin Portal/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/Invalid login credentials/i);
    });
    expect(screen.queryByText(/EduProff Admin Portal/i)).not.toBeInTheDocument();
  });
});
