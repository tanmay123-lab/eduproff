import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider, useAuth } from "@/hooks/useAuth";

const mockSignInWithOAuth = vi.fn();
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
      signInWithOAuth: (...args: unknown[]) => mockSignInWithOAuth(...args),
      signUp: vi.fn(),
      signInWithPassword: vi.fn(),
      signOut: vi.fn(),
    },
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockResolvedValue({ data: [], error: null }),
    })),
  },
}));

function GoogleAuthHarness() {
  const { user, role, signInWithGoogle } = useAuth();
  const [lastError, setLastError] = [
    undefined as string | undefined,
    vi.fn(),
  ];
  void lastError;
  return (
    <div>
      <div data-testid="user-email">{user?.email ?? "none"}</div>
      <div data-testid="user-role">{role ?? "none"}</div>
      <button onClick={() => void signInWithGoogle()}>Google Sign In</button>
    </div>
  );
}

describe("signInWithGoogle (fail-closed)", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    mockSignInWithOAuth.mockReset();
    mockGetSession.mockReset();
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("fails closed when Supabase is unreachable instead of creating a demo Google session", async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));

    let result: { error: Error | null } | undefined;
    function Harness() {
      const { user, role, signInWithGoogle } = useAuth();
      return (
        <div>
          <div data-testid="user-email">{user?.email ?? "none"}</div>
          <div data-testid="user-role">{role ?? "none"}</div>
          <button
            onClick={async () => {
              result = await signInWithGoogle();
            }}
          >
            Google Sign In
          </button>
        </div>
      );
    }

    render(
      <MemoryRouter>
        <AuthProvider>
          <Harness />
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText("Google Sign In"));

    await waitFor(() => {
      expect(result?.error).toBeTruthy();
    });
    expect(screen.getByTestId("user-email")).toHaveTextContent("none");
    expect(screen.getByTestId("user-role")).toHaveTextContent("none");
    expect(localStorage.getItem("eduproof_active_session")).toBeNull();
    expect(mockSignInWithOAuth).not.toHaveBeenCalled();
  });

  it("fails closed on Safari Load failed errors", async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError("Load failed"));

    let result: { error: Error | null } | undefined;
    function Harness() {
      const { user, signInWithGoogle } = useAuth();
      return (
        <div>
          <div data-testid="user-email">{user?.email ?? "none"}</div>
          <button
            onClick={async () => {
              result = await signInWithGoogle();
            }}
          >
            Google Sign In
          </button>
        </div>
      );
    }

    render(
      <MemoryRouter>
        <AuthProvider>
          <Harness />
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText("Google Sign In"));

    await waitFor(() => {
      expect(result?.error).toBeTruthy();
    });
    expect(screen.getByTestId("user-email")).toHaveTextContent("none");
    expect(mockSignInWithOAuth).not.toHaveBeenCalled();
  });

  it("clears legacy localStorage demo sessions on mount and refuses to restore them", async () => {
    localStorage.setItem(
      "eduproof_active_session",
      JSON.stringify({
        access_token: "local_jwt_1",
        user: { id: "usr_legacy_123", email: "admin@example.com" },
      })
    );
    localStorage.setItem("eduproof_active_role", "recruiter");

    render(
      <MemoryRouter>
        <AuthProvider>
          <GoogleAuthHarness />
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId("user-email")).toHaveTextContent("none");
      expect(screen.getByTestId("user-role")).toHaveTextContent("none");
    });
    expect(localStorage.getItem("eduproof_active_session")).toBeNull();
    expect(localStorage.getItem("eduproof_active_role")).toBeNull();
  });

  it("returns a descriptive error when Supabase is reachable but Google provider is disabled", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ external: { google: false } }),
    } as Response);

    let result: { error: Error | null } | undefined;
    function ResultReader() {
      const { signInWithGoogle } = useAuth();
      return (
        <button
          onClick={async () => {
            result = await signInWithGoogle();
          }}
        >
          Trigger
        </button>
      );
    }

    render(
      <MemoryRouter>
        <AuthProvider>
          <ResultReader />
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText("Trigger"));

    await waitFor(() => {
      expect(result?.error?.message).toContain("Google sign-in is not enabled");
    });
    expect(mockSignInWithOAuth).not.toHaveBeenCalled();
  });

  it("redirects via Supabase OAuth when Supabase is reachable and Google provider is enabled", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ external: { google: true } }),
    } as Response);
    mockSignInWithOAuth.mockResolvedValue({
      data: { provider: "google", url: "https://accounts.google.com/o/oauth2/auth" },
      error: null,
    });

    const assignMock = vi.fn();
    Object.defineProperty(window, "location", {
      writable: true,
      value: { ...window.location, origin: "http://localhost:5173", assign: assignMock },
    });

    render(
      <MemoryRouter>
        <AuthProvider>
          <GoogleAuthHarness />
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText("Google Sign In"));

    await waitFor(() => {
      expect(mockSignInWithOAuth).toHaveBeenCalledWith(
        expect.objectContaining({
          provider: "google",
          options: expect.objectContaining({
            redirectTo: "http://localhost:5173/auth",
            skipBrowserRedirect: true,
          }),
        })
      );
      expect(assignMock).toHaveBeenCalledWith("https://accounts.google.com/o/oauth2/auth");
    });
  });
});
