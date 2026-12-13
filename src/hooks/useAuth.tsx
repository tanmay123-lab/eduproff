import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import {
  supabase,
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
} from "@/integrations/supabase/client";

const isSupabaseConfigured =
  Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY) &&
  !SUPABASE_URL.includes("unconfigured.supabase.invalid") &&
  SUPABASE_PUBLISHABLE_KEY !== "unconfigured-anon-key";
import { useToast } from "@/hooks/use-toast";

export type SignupRole = "candidate" | "recruiter" | "institution";
export type AppRole = SignupRole | "admin";
export type UserRole = AppRole | null;

interface AuthContextType {
  user: User | null;
  session: Session | null;
  role: UserRole;
  loading: boolean;
  recovering: boolean;
  signUp: (
    email: string,
    password: string,
    fullName: string,
    requestedRole?: SignupRole
  ) => Promise<{ error: Error | null; confirmationRequired: boolean; roleRequestPending?: boolean }>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null; role: UserRole }>;
  signInWithGoogle: () => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const LEGACY_LOCAL_KEYS = [
  "eduproof_active_session",
  "eduproof_active_role",
  "eduproof_local_roles",
  "eduproof_local_issued_certs",
];

const ROLE_PRECEDENCE: AppRole[] = ["admin", "institution", "recruiter", "candidate"];

function isValidAppRole(value: unknown): value is AppRole {
  return (
    value === "candidate" ||
    value === "recruiter" ||
    value === "institution" ||
    value === "admin"
  );
}

function clearLegacyLocalAuthArtifacts() {
  try {
    for (const key of LEGACY_LOCAL_KEYS) {
      localStorage.removeItem(key);
    }
    sessionStorage.removeItem("eduproof_pending_oauth_role");
    sessionStorage.removeItem("eduproof_admin_session");
    sessionStorage.removeItem("eduproof_admin_portal_local_state");
  } catch {
    // Storage unavailable
  }
}

/**
 * Fetches the authoritative role exclusively from the server-side `user_roles` table.
 * Never trusts client storage or user-editable `user_metadata`.
 */
async function fetchAuthoritativeRole(userId: string): Promise<UserRole> {
  if (!isSupabaseConfigured || !userId) return null;

  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId);

  if (error) {
    console.error("Failed to fetch authoritative user role:", error.message);
    return null;
  }

  if (!Array.isArray(data) || data.length === 0) {
    return null;
  }

  const roles = data
    .map((row) => row?.role)
    .filter((r): r is AppRole => isValidAppRole(r));

  if (roles.length === 0) return null;

  for (const candidateRole of ROLE_PRECEDENCE) {
    if (roles.includes(candidateRole)) {
      return candidateRole;
    }
  }

  return null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<UserRole>(null);
  const [recovering, setRecovering] = useState(false);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    clearLegacyLocalAuthArtifacts();

    let active = true;
    let revision = 0;

    if (!isSupabaseConfigured) {
      setSession(null);
      setRole(null);
      setLoading(false);
      return;
    }

    const loadingFallbackTimer = setTimeout(() => {
      if (active) setLoading(false);
    }, 5000);

    const resolveSession = async (
      currentSession: Session | null,
      currentRevision: number,
      isRecovery = false
    ) => {
      if (!currentSession?.user) {
        if (active && revision === currentRevision) {
          setSession(null);
          setRole(null);
          setLoading(false);
        }
        return;
      }

      setLoading(true);

      let nextRole: UserRole = null;
      let roleTimeoutId: ReturnType<typeof setTimeout> | undefined;
      try {
        nextRole = await Promise.race([
          fetchAuthoritativeRole(currentSession.user.id),
          new Promise<UserRole>((resolve) => {
            roleTimeoutId = setTimeout(() => resolve(null), 5000);
          }),
        ]);
      } catch {
        nextRole = null;
      } finally {
        if (roleTimeoutId !== undefined) clearTimeout(roleTimeoutId);
      }

      if (!active || revision !== currentRevision) {
        return;
      }

      if (!nextRole && !isRecovery) {
        try {
          await Promise.resolve(supabase.auth.signOut?.({ scope: "local" }));
        } catch {
          // Ignore local sign-out failures when clearing unverified sessions
        }
        if (active && revision === currentRevision) {
          setSession(null);
          setRole(null);
          setLoading(false);
        }
        return;
      }

      setSession(currentSession);
      setRole(nextRole);
      setLoading(false);
    };

    supabase.auth
      .getSession?.()
      .then(({ data }) => {
        if (!active) return;
        const currentRevision = ++revision;
        void resolveSession(data?.session ?? null, currentRevision);
      })
      .catch(() => {
        if (active) {
          setSession(null);
          setRole(null);
          setLoading(false);
        }
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, currentSession) => {
      const isRecovery = event === "PASSWORD_RECOVERY";
      if (isRecovery) setRecovering(true);
      if (!currentSession) setRecovering(false);

      const currentRevision = ++revision;
      void resolveSession(currentSession, currentRevision, isRecovery);
    });

    const handleWindowFocus = async () => {
      if (!active) return;
      try {
        const sessionResp = await supabase.auth.getSession?.();
        const currentSession = sessionResp?.data?.session ?? null;
        if (!active) return;
        if (!currentSession?.user) {
          setSession(null);
          setRole(null);
          return;
        }
        const refreshedRole = await fetchAuthoritativeRole(currentSession.user.id);
        if (active) {
          setRole(refreshedRole);
        }
      } catch {
        // Keep fail-closed behavior if role revalidation fails
      }
    };

    window.addEventListener("focus", handleWindowFocus);

    return () => {
      active = false;
      revision++;
      clearTimeout(loadingFallbackTimer);
      window.removeEventListener("focus", handleWindowFocus);
      subscription.unsubscribe();
    };
  }, []);

  const signUp: AuthContextType["signUp"] = async (
    email,
    password,
    fullName,
    requestedRole = "candidate"
  ) => {
    if (!isSupabaseConfigured) {
      return {
        error: new Error("Authentication service is unavailable. Please try again later."),
        confirmationRequired: false,
      };
    }

    try {
      // Public signup always assigns the lowest-privilege 'candidate' role on the server.
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth`,
          data: {
            full_name: fullName.trim(),
          },
        },
      });

      if (error) {
        return { error, confirmationRequired: false };
      }

      const elevatedRequested = requestedRole === "recruiter" || requestedRole === "institution";

      if (data.session && data.user) {
        setSession(data.session);
        const authoritativeRole = await fetchAuthoritativeRole(data.user.id);
        setRole(authoritativeRole ?? "candidate");
      }

      return {
        error: null,
        confirmationRequired: !data.session,
        roleRequestPending: elevatedRequested,
      };
    } catch (err) {
      return {
        error: err instanceof Error ? err : new Error("Unable to complete registration."),
        confirmationRequired: false,
      };
    }
  };

  const signIn: AuthContextType["signIn"] = async (email, password) => {
    if (!isSupabaseConfigured) {
      return {
        error: new Error("Authentication service is unavailable. Please try again later."),
        role: null,
      };
    }

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error || !data.user || !data.session) {
        return { error: error || new Error("Sign-in failed"), role: null };
      }

      const remoteRole = await fetchAuthoritativeRole(data.user.id);
      if (!remoteRole) {
        try {
          await Promise.resolve(supabase.auth.signOut?.({ scope: "local" }));
        } catch {
          // Ignore local sign-out failures when rejecting unverified accounts
        }
        setSession(null);
        setRole(null);
        return {
          error: new Error("Your account role could not be verified. Please contact support."),
          role: null,
        };
      }

      setSession(data.session);
      setRole(remoteRole);
      return { error: null, role: remoteRole };
    } catch (err) {
      return {
        error: err instanceof Error ? err : new Error("Authentication service unreachable."),
        role: null,
      };
    }
  };

  const signInWithGoogle: AuthContextType["signInWithGoogle"] = async () => {
    if (!isSupabaseConfigured) {
      return {
        error: new Error("Authentication service is unavailable. Please try again later."),
      };
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      let settingsRes: Response;
      try {
        settingsRes = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
          headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }

      if (!settingsRes.ok) {
        return {
          error: new Error("Authentication service is currently unreachable. Please try again later."),
        };
      }

      const settings = (await settingsRes.json()) as { external?: { google?: boolean } };
      if (settings?.external && settings.external.google === false) {
        return {
          error: new Error(
            "Google sign-in is not enabled on the Supabase project. Enable Google under Authentication → Providers, or sign in with email and password."
          ),
        };
      }

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth`,
          skipBrowserRedirect: true,
          queryParams: {
            prompt: "select_account",
          },
        },
      });

      if (error) {
        return { error };
      }

      if (data?.url) {
        window.location.assign(data.url);
        return { error: null };
      }

      return { error: new Error("Could not start Google sign-in. Please try again.") };
    } catch (err) {
      return {
        error: err instanceof Error ? err : new Error("Google sign-in failed. Please try again."),
      };
    }
  };

  const signOut = async () => {
    clearLegacyLocalAuthArtifacts();
    setSession(null);
    setRole(null);
    try {
      await supabase.auth.signOut({ scope: "local" });
    } catch {
      // Ignore network errors on signout
    }
    toast({ title: "Signed out" });
  };

  return (
    <AuthContext.Provider
      value={{
        user: session?.user ?? null,
        session,
        role,
        loading,
        recovering,
        signUp,
        signIn,
        signInWithGoogle,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
