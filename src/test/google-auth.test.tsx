import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider, useAuth } from "@/hooks/useAuth";

const mockSignInWithOAuth = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "test-key",
  supabase: {
    auth: {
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
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    })),
  },
}));

function GoogleAuthHarness() {
  const { user, role, signInWithGoogle } = useAuth();
  return (
    <div>
      <div data-testid="user-email">{user?.email ?? "none"}</div>
      <div data-testid="user-role">{role ?? "none"}</div>
      <button onClick={() => void signInWithGoogle("recruiter")}>Google Sign In</button>
    </div>
  );
}

describe("signInWithGoogle", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    mockSignInWithOAuth.mockReset();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("falls back to an offline demo Google session when Supabase is unreachable", async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));

    render(
      <MemoryRouter>
        <AuthProvider>
          <GoogleAuthHarness />
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText("Google Sign In"));

    await waitFor(() => {
      expect(screen.getByTestId("user-email")).toHaveTextContent("demo.google@eduproof.app");
      expect(screen.getByTestId("user-role")).toHaveTextContent("candidate");
    });
    const saved = JSON.parse(localStorage.getItem("eduproof_active_session") || "{}") as {
      user?: { email_confirmed_at?: string };
    };
    expect(saved.user?.email_confirmed_at).toBeTruthy();
    expect(mockSignInWithOAuth).not.toHaveBeenCalled();
  });

  it("falls back to an offline demo Google session on Safari Load failed errors", async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError("Load failed"));

    render(
      <MemoryRouter>
        <AuthProvider>
          <GoogleAuthHarness />
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText("Google Sign In"));

    await waitFor(() => {
      expect(screen.getByTestId("user-email")).toHaveTextContent("demo.google@eduproof.app");
      expect(screen.getByTestId("user-role")).toHaveTextContent("candidate");
    });
    expect(mockSignInWithOAuth).not.toHaveBeenCalled();
  });

  it("marks restored offline demo sessions without email_confirmed_at as verified", async () => {
    localStorage.setItem(
      "eduproof_active_session",
      JSON.stringify({
        access_token: "local_jwt_1",
        token_type: "bearer",
        expires_in: 86400,
        refresh_token: "local_refresh_1",
        user: {
          id: "usr_legacy_123",
          email: "admin@example.com",
          created_at: "2026-12-01T00:00:00.000Z",
          app_metadata: { provider: "email" },
          user_metadata: {},
          aud: "authenticated",
          role: "authenticated",
        },
      })
    );
    localStorage.setItem("eduproof_active_role", "candidate");

    function ConfirmedReader() {
      const { user } = useAuth();
      return <div data-testid="confirmed">{user?.email_confirmed_at ?? "none"}</div>;
    }

    render(
      <MemoryRouter>
        <AuthProvider>
          <ConfirmedReader />
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId("confirmed")).toHaveTextContent("2026-12-01T00:00:00.000Z");
    });
  });

  it("returns a descriptive error when Supabase is reachable but Google provider is disabled", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ external: { google: false } }),
    } as Response);

    let result: { error: Error | null; offlineFallback?: boolean } | undefined;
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
      expect(result?.offlineFallback).toBe(false);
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
