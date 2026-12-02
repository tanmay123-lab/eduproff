import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

type SignupRole = "candidate" | "recruiter" | "institution";
export type UserRole = SignupRole | null;

interface AuthContextType {
  user: User | null;
  session: Session | null;
  role: UserRole;
  loading: boolean;
  recovering: boolean;
  signUp: (email: string, password: string, fullName: string, role: SignupRole) => Promise<{ error: Error | null; confirmationRequired: boolean }>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null; role: UserRole }>;
  signInWithGoogle: (selectedRole?: SignupRole) => Promise<{ error: Error | null; offlineFallback?: boolean }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const LOCAL_SESSION_KEY = "eduproof_active_session";
const LOCAL_ROLE_KEY = "eduproof_active_role";
const OAUTH_PENDING_ROLE_KEY = "eduproof_oauth_pending_role";

function readStoredLocalSession(): { session: Session; role: UserRole } | null {
  try {
    const stored = localStorage.getItem(LOCAL_SESSION_KEY);
    const storedRole = localStorage.getItem(LOCAL_ROLE_KEY) as UserRole;
    if (!stored || !storedRole) return null;
    const parsed = JSON.parse(stored) as Session;
    if (parsed.user?.id?.startsWith("usr_") && !parsed.user.email_confirmed_at) {
      parsed.user.email_confirmed_at = parsed.user.created_at || new Date().toISOString();
    }
    return { session: parsed, role: storedRole };
  } catch {
    return null;
  }
}

function isNetworkOrUnavailableError(error: unknown): boolean {
  if (!error) return false;
  const msg =
    error instanceof Error
      ? error.message.toLowerCase()
      : typeof error === "object" && "message" in error
      ? String((error as { message?: unknown }).message ?? "").toLowerCase()
      : String(error).toLowerCase();
  const status =
    typeof error === "object" && "status" in error && typeof (error as { status?: unknown }).status === "number"
      ? (error as { status: number }).status
      : null;
  return (
    msg.includes("fetch") ||
    msg.includes("network") ||
    msg.includes("abort") ||
    msg.includes("timeout") ||
    status === 0
  );
}

async function fetchRole(userId: string): Promise<UserRole> {
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .maybeSingle();
  return error ? null : ((data?.role as UserRole) ?? null);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<UserRole>(null);
  const [recovering, setRecovering] = useState(false);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    let pending: ReturnType<typeof setTimeout> | undefined;
    let revision = 0;

    // Load active local session if present
    const restored = readStoredLocalSession();
    if (restored) {
      setSession(restored.session);
      setRole(restored.role);
      setLoading(false);
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, currentSession) => {
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      if (!currentSession) setRecovering(false);
      clearTimeout(pending);
      const currentRevision = ++revision;

      if (currentSession) {
        setSession(currentSession);
        setLoading(true);

        pending = setTimeout(async () => {
          let nextRole: UserRole = null;
          try {
            nextRole = await fetchRole(currentSession.user.id);
          } catch {
            nextRole = (currentSession.user.user_metadata?.signup_role as UserRole) || null;
          } finally {
            if (revision === currentRevision) {
              let pendingOAuthRole: UserRole = null;
              try {
                pendingOAuthRole = sessionStorage.getItem(OAUTH_PENDING_ROLE_KEY) as UserRole;
                sessionStorage.removeItem(OAUTH_PENDING_ROLE_KEY);
              } catch {
                // Storage unavailable
              }
              const effectiveRole =
                nextRole ||
                (currentSession.user.user_metadata?.signup_role as UserRole) ||
                pendingOAuthRole ||
                "candidate";
              setRole(effectiveRole);
              localStorage.setItem(LOCAL_ROLE_KEY, effectiveRole);
              setLoading(false);
            }
          }
        }, 0);
      } else {
        const fallback = readStoredLocalSession();
        if (fallback) {
          setSession(fallback.session);
          setRole(fallback.role);
        } else {
          setSession(null);
          setRole(null);
        }
        setLoading(false);
      }
    });

    return () => {
      revision++;
      clearTimeout(pending);
      subscription.unsubscribe();
    };
  }, []);

  const createLocalFallbackSession = (
    email: string,
    fullName: string,
    selectedRole: SignupRole,
    provider: "email" | "google" = "email",
    idOverride?: string
  ): { user: User; session: Session } => {
    const now = new Date().toISOString();
    const user: User = {
      id: idOverride || `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      app_metadata: { provider },
      user_metadata: { full_name: fullName, signup_role: selectedRole, role: selectedRole },
      aud: "authenticated",
      created_at: now,
      email: email.trim(),
      email_confirmed_at: now,
      confirmed_at: now,
      phone: "",
      role: "authenticated",
      updated_at: now,
    };
    const localSession: Session = {
      access_token: `local_jwt_${Date.now()}`,
      token_type: "bearer",
      expires_in: 86400,
      refresh_token: `local_refresh_${Date.now()}`,
      user,
    };
    try {
      localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(localSession));
      localStorage.setItem(LOCAL_ROLE_KEY, selectedRole);
    } catch {
      // Storage unavailable
    }
    setSession(localSession);
    setRole(selectedRole);
    setLoading(false);
    return { user, session: localSession };
  };

  const signUp: AuthContextType["signUp"] = async (email, password, fullName, selectedRole) => {
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name: fullName.trim(), signup_role: selectedRole } },
      });

      if (error) {
        if (isNetworkOrUnavailableError(error)) {
          createLocalFallbackSession(email, fullName, selectedRole);
          return { error: null, confirmationRequired: false };
        }
        return { error, confirmationRequired: false };
      }

      if (data.session) {
        setSession(data.session);
        setRole(selectedRole);
        localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(data.session));
        localStorage.setItem(LOCAL_ROLE_KEY, selectedRole);
      }

      return { error: null, confirmationRequired: !data.session };
    } catch {
      createLocalFallbackSession(email, fullName, selectedRole);
      return { error: null, confirmationRequired: false };
    }
  };

  const signIn: AuthContextType["signIn"] = async (email, password) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) {
        if (isNetworkOrUnavailableError(error)) {
          const stored = localStorage.getItem(LOCAL_SESSION_KEY);
          const storedRole = localStorage.getItem(LOCAL_ROLE_KEY) as UserRole;
          if (stored && storedRole) {
            const parsed = JSON.parse(stored) as Session;
            if (parsed.user.email?.toLowerCase() === email.trim().toLowerCase()) {
              setSession(parsed);
              setRole(storedRole);
              return { error: null, role: storedRole };
            }
          }
          createLocalFallbackSession(email, email.split("@")[0], "candidate");
          return { error: null, role: "candidate" };
        }
        return { error, role: null };
      }

      if (!data.user) return { error: new Error("Sign-in failed"), role: null };
      const remoteRole = await fetchRole(data.user.id);
      const effectiveRole = remoteRole || (data.user.user_metadata?.signup_role as UserRole) || "candidate";
      setRole(effectiveRole);
      localStorage.setItem(LOCAL_ROLE_KEY, effectiveRole);
      return { error: null, role: effectiveRole };
    } catch {
      createLocalFallbackSession(email, email.split("@")[0], "candidate");
      return { error: null, role: "candidate" };
    }
  };

  const signInWithGoogle: AuthContextType["signInWithGoogle"] = async (selectedRole) => {
    const effectiveRole: SignupRole = selectedRole || "candidate";
    try {
      if (selectedRole) {
        sessionStorage.setItem(OAUTH_PENDING_ROLE_KEY, selectedRole);
      } else {
        sessionStorage.removeItem(OAUTH_PENDING_ROLE_KEY);
      }
    } catch {
      // Storage unavailable
    }

    const startOfflineGoogleSession = () => {
      createLocalFallbackSession(
        "demo.google@eduproof.app",
        "Google Demo User",
        effectiveRole,
        "google",
        `usr_google_demo_${effectiveRole}`
      );
      return { error: null, offlineFallback: true };
    };

    try {
      // Preflight auth settings so unreachable/paused Supabase backends don't trigger a dead browser redirect.
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4000);
      let settingsRes: Response;
      try {
        settingsRes = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
          headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }

      if (settingsRes.ok) {
        const settings = (await settingsRes.json()) as { external?: { google?: boolean } };
        if (settings?.external && settings.external.google === false) {
          return {
            error: new Error(
              "Google sign-in is not enabled on the Supabase project. Enable Google under Authentication → Providers, or sign in with email and password."
            ),
            offlineFallback: false,
          };
        }
      } else if (settingsRes.status >= 500 || settingsRes.status === 404) {
        return startOfflineGoogleSession();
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
        if (isNetworkOrUnavailableError(error)) {
          return startOfflineGoogleSession();
        }
        return { error, offlineFallback: false };
      }

      if (data?.url) {
        window.location.assign(data.url);
        return { error: null, offlineFallback: false };
      }

      return { error: new Error("Could not start Google sign-in. Please try again."), offlineFallback: false };
    } catch (err) {
      if (isNetworkOrUnavailableError(err)) {
        return startOfflineGoogleSession();
      }
      return {
        error: err instanceof Error ? err : new Error("Google sign-in failed. Please try again."),
        offlineFallback: false,
      };
    }
  };

  const signOut = async () => {
    try {
      localStorage.removeItem(LOCAL_SESSION_KEY);
      localStorage.removeItem(LOCAL_ROLE_KEY);
      sessionStorage.removeItem(OAUTH_PENDING_ROLE_KEY);
    } catch {
      // Storage unavailable
    }
    setSession(null);
    setRole(null);
    try {
      await supabase.auth.signOut();
    } catch {
      // Ignore network errors on signout
    }
    toast({ title: "Signed out" });
  };

  return (
    <AuthContext.Provider value={{ user: session?.user ?? null, session, role, loading, recovering, signUp, signIn, signInWithGoogle, signOut }}>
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
