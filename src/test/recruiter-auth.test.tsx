import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider, useAuth } from "@/hooks/useAuth";

const mockSignUp = vi.fn();
const mockSignInWithPassword = vi.fn();
const mockSignOut = vi.fn();
const mockEqRoles = vi.fn();
const mockGetSession = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "test-key",
  supabase: {
    auth: {
      getSession: (...args: unknown[]) => mockGetSession(...args),
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
      signInWithOAuth: vi.fn(),
      signUp: (...args: unknown[]) => mockSignUp(...args),
      signInWithPassword: (...args: unknown[]) => mockSignInWithPassword(...args),
      signOut: (...args: unknown[]) => mockSignOut(...args),
    },
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: (...args: unknown[]) => mockEqRoles(...args),
    })),
  },
}));

function RoleAuthHarness({
  onSignUpResult,
  onSignInResult,
}: {
  onSignUpResult?: (r: unknown) => void;
  onSignInResult?: (r: unknown) => void;
}) {
  const { user, role, signUp, signIn, signOut } = useAuth();
  return (
    <div>
      <div data-testid="user-email">{user?.email ?? "none"}</div>
      <div data-testid="user-role">{role ?? "none"}</div>
      <button
        onClick={async () => {
          const res = await signUp("recruiter@acme.com", "StrongPass123!", "Acme HR", "recruiter");
          onSignUpResult?.(res);
        }}
      >
        Sign Up Requesting Recruiter
      </button>
      <button
        onClick={async () => {
          const res = await signIn("recruiter@acme.com", "StrongPass123!");
          onSignInResult?.(res);
        }}
      >
        Sign In
      </button>
      <button onClick={() => void signOut()}>Sign Out</button>
    </div>
  );
}

describe("Secure role assignment and fail-closed authentication", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    mockSignUp.mockReset();
    mockSignInWithPassword.mockReset();
    mockSignOut.mockReset();
    mockSignOut.mockResolvedValue({ error: null });
    mockEqRoles.mockReset();
    mockGetSession.mockReset();
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
  });

  it("never passes signup_role/requested_role metadata and resolves only DB candidate role on signup", async () => {
    mockSignUp.mockResolvedValue({
      data: {
        user: {
          id: "sb_cand_1",
          email: "recruiter@acme.com",
          user_metadata: { full_name: "Acme HR" },
        },
        session: {
          access_token: "jwt_1",
          token_type: "bearer",
          expires_in: 3600,
          refresh_token: "ref_1",
          user: {
            id: "sb_cand_1",
            email: "recruiter@acme.com",
            user_metadata: { full_name: "Acme HR" },
          },
        },
      },
      error: null,
    });
    mockEqRoles.mockResolvedValue({ data: [{ role: "candidate" }], error: null });

    let signUpOutcome: unknown;
    render(
      <MemoryRouter>
        <AuthProvider>
          <RoleAuthHarness onSignUpResult={(r) => { signUpOutcome = r; }} />
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText("Sign Up Requesting Recruiter"));

    await waitFor(() => {
      expect(screen.getByTestId("user-email")).toHaveTextContent("recruiter@acme.com");
      expect(screen.getByTestId("user-role")).toHaveTextContent("candidate");
    });

    expect(mockSignUp).toHaveBeenCalledWith(
      expect.objectContaining({
        options: expect.objectContaining({
          data: { full_name: "Acme HR" },
        }),
      })
    );
    expect(signUpOutcome).toEqual(
      expect.objectContaining({ roleRequestPending: true })
    );
  });

  it("fails closed when Supabase is unreachable on signUp and signIn (no offline fallback)", async () => {
    mockSignUp.mockRejectedValue(new TypeError("Failed to fetch"));
    mockSignInWithPassword.mockRejectedValue(new TypeError("Failed to fetch"));

    render(
      <MemoryRouter>
        <AuthProvider>
          <RoleAuthHarness />
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText("Sign Up Requesting Recruiter"));
    await waitFor(() => {
      expect(screen.getByTestId("user-email")).toHaveTextContent("none");
      expect(screen.getByTestId("user-role")).toHaveTextContent("none");
    });

    fireEvent.click(screen.getByText("Sign In"));
    await waitFor(() => {
      expect(screen.getByTestId("user-email")).toHaveTextContent("none");
      expect(screen.getByTestId("user-role")).toHaveTextContent("none");
    });
    expect(localStorage.getItem("eduproof_active_session")).toBeNull();
  });

  it("ignores user_metadata and localStorage role spoofing when DB role is candidate", async () => {
    localStorage.setItem("eduproof_active_role", "recruiter");
    localStorage.setItem("eduproof_local_roles", JSON.stringify({ "recruiter@acme.com": "admin" }));

    mockSignInWithPassword.mockResolvedValue({
      data: {
        user: {
          id: "sb_cand_2",
          email: "recruiter@acme.com",
          user_metadata: { full_name: "Acme HR", requested_role: "recruiter", signup_role: "institution" },
        },
        session: {
          access_token: "jwt_2",
          user: {
            id: "sb_cand_2",
            email: "recruiter@acme.com",
            user_metadata: { full_name: "Acme HR", requested_role: "recruiter", signup_role: "institution" },
          },
        },
      },
      error: null,
    });
    mockEqRoles.mockResolvedValue({ data: [{ role: "candidate" }], error: null });

    render(
      <MemoryRouter>
        <AuthProvider>
          <RoleAuthHarness />
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText("Sign In"));

    await waitFor(() => {
      expect(screen.getByTestId("user-role")).toHaveTextContent("candidate");
    });
  });

  it("grants recruiter role only when authoritative DB user_roles confirms recruiter", async () => {
    mockSignInWithPassword.mockResolvedValue({
      data: {
        user: { id: "sb_rec_1", email: "recruiter@acme.com", user_metadata: {} },
        session: {
          access_token: "jwt_rec",
          user: { id: "sb_rec_1", email: "recruiter@acme.com", user_metadata: {} },
        },
      },
      error: null,
    });
    mockEqRoles.mockResolvedValue({ data: [{ role: "candidate" }, { role: "recruiter" }], error: null });

    render(
      <MemoryRouter>
        <AuthProvider>
          <RoleAuthHarness />
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText("Sign In"));

    await waitFor(() => {
      expect(screen.getByTestId("user-role")).toHaveTextContent("recruiter");
    });
  });

  it("clears local session and fails closed when user_roles has no role for the authenticated user", async () => {
    mockSignInWithPassword.mockResolvedValue({
      data: {
        user: { id: "sb_norole_1", email: "admin@eduproof.ccc", user_metadata: {} },
        session: {
          access_token: "jwt_norole",
          user: { id: "sb_norole_1", email: "admin@eduproof.ccc", user_metadata: {} },
        },
      },
      error: null,
    });
    mockEqRoles.mockResolvedValue({ data: [], error: null });

    let signInOutcome: { error: Error | null; role: unknown } | undefined;
    render(
      <MemoryRouter>
        <AuthProvider>
          <RoleAuthHarness
            onSignInResult={(r) => {
              signInOutcome = r as { error: Error | null; role: unknown };
            }}
          />
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText("Sign In"));

    await waitFor(() => {
      expect(signInOutcome?.error?.message).toContain("account role could not be verified");
    });
    expect(signInOutcome?.role).toBeNull();
    expect(mockSignOut).toHaveBeenCalledWith({ scope: "local" });
    expect(screen.getByTestId("user-email")).toHaveTextContent("none");
    expect(screen.getByTestId("user-role")).toHaveTextContent("none");
  });
});
