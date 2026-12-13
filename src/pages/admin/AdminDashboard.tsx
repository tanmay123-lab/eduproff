import { useCallback, useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { Layout } from "@/components/layout/Layout";
import { AmbientBackground, MotionReveal, PageTransition } from "@/components/ui/motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { getDashboardPath } from "@/lib/routes";
import { ADMIN_EMAIL_PLACEHOLDER } from "@/lib/adminAuth";
import {
  fetchAdminDashboardSnapshot,
  type AdminDashboardSnapshot,
} from "@/services/adminService";
import { AdminPortalContext } from "./AdminContext";
import {
  Activity,
  ArrowRight,
  Database,
  Eye,
  EyeOff,
  FileCheck2,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";

const EMPTY_SNAPSHOT: AdminDashboardSnapshot = {
  mode: "live",
  users: [],
  certificates: [],
  issuedCertificates: [],
  verificationLogs: [],
  auditLogs: [],
  roleRequests: [],
};

const adminTabs = [
  { title: "Overview", url: "/admin", icon: LayoutDashboard, end: true },
  { title: "Certificates", url: "/admin/certificates", icon: FileCheck2, end: false },
  { title: "Users & Roles", url: "/admin/users", icon: Users, end: false },
  { title: "Audit & Logs", url: "/admin/logs", icon: Activity, end: false },
];

const AdminDashboard = () => {
  const { user, role, loading: authLoading, signIn, signOut } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [snapshot, setSnapshot] = useState<AdminDashboardSnapshot>(EMPTY_SNAPSHOT);
  const [dataLoading, setDataLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const isAdmin = Boolean(user && role === "admin");

  const loadSnapshot = useCallback(
    async (isRefresh = false) => {
      if (!isAdmin) return;
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setDataLoading(true);
      }
      try {
        const next = await fetchAdminDashboardSnapshot();
        setSnapshot(next);
      } finally {
        setDataLoading(false);
        setRefreshing(false);
      }
    },
    [isAdmin]
  );

  useEffect(() => {
    if (isAdmin) {
      void loadSnapshot(false);
    }
  }, [isAdmin, loadSnapshot]);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);

    if (!email.trim() || !password) {
      setLoginError("Please enter both your Admin ID and password.");
      return;
    }

    setSubmitting(true);
    try {
      const { error, role: signedRole } = await signIn(email.trim(), password);
      if (error || signedRole !== "admin") {
        const msg =
          signedRole && signedRole !== "admin"
            ? "This account does not have administrator privileges."
            : error?.message || "Invalid administrator ID or password.";
        setLoginError(msg);
        toast({
          title: "Admin sign-in failed",
          description: msg,
          variant: "destructive",
        });
        return;
      }

      setPassword("");
      toast({
        title: "Welcome to Admin Portal",
        description: `Signed in as ${email.trim()}`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <Layout>
        <div className="min-h-[75vh] flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
        </div>
      </Layout>
    );
  }

  if (!isAdmin) {
    return (
      <Layout>
        <section className="relative min-h-[82vh] flex items-center py-16 overflow-hidden">
          <AmbientBackground showGrid />
          <div className="container relative z-10 mx-auto px-4">
            <div className="max-w-md mx-auto">
              <MotionReveal variant="down" className="text-center mb-8">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 text-primary text-sm font-medium mb-4">
                  <ShieldCheck className="w-4 h-4" />
                  Restricted Access
                </div>
                <h1 className="font-display text-3xl font-bold text-foreground mb-2">
                  Admin Portal Sign In
                </h1>
                <p className="text-muted-foreground text-sm">
                  Sign in with your EduProff administrator credentials to manage certificates, users, and audit logs.
                </p>
              </MotionReveal>

              <MotionReveal variant="scale" delay={90}>
                <div className="bg-card/95 backdrop-blur-sm rounded-3xl p-8 shadow-medium border border-border/60 space-y-5">
                  {user && role && role !== "admin" && (
                    <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs space-y-2">
                      <div className="flex items-center gap-2 font-semibold text-amber-700 dark:text-amber-400">
                        <ShieldAlert className="w-4 h-4 flex-shrink-0" />
                        Signed in as {user.email} ({role})
                      </div>
                      <p className="text-muted-foreground">
                        Administrator privileges are required. Sign in below with the admin account or return to your workspace.
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs rounded-full"
                          onClick={() => navigate(getDashboardPath(role))}
                        >
                          Go to My Dashboard
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs rounded-full"
                          onClick={() => void signOut()}
                        >
                          Sign Out Current Session
                        </Button>
                      </div>
                    </div>
                  )}

                  <form onSubmit={handleAdminLogin} className="space-y-4">
                    <div>
                      <label htmlFor="admin-email" className="block text-sm font-medium text-foreground mb-2">
                        Admin ID (Email)
                      </label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input
                          id="admin-email"
                          type="email"
                          autoComplete="username"
                          placeholder={ADMIN_EMAIL_PLACEHOLDER}
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="pl-10"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="admin-password" className="block text-sm font-medium text-foreground mb-2">
                        Password
                      </label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input
                          id="admin-password"
                          type={showPassword ? "text" : "password"}
                          autoComplete="current-password"
                          placeholder="••••••••••"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="pl-10 pr-10"
                          required
                        />
                        <button
                          type="button"
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {loginError && (
                      <div role="alert" className="rounded-xl bg-destructive/10 border border-destructive/25 px-3.5 py-2.5 text-xs text-destructive">
                        {loginError}
                      </div>
                    )}

                    <Button
                      type="submit"
                      variant="hero"
                      size="lg"
                      className="w-full"
                      disabled={submitting}
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Verifying Credentials...
                        </>
                      ) : (
                        <>
                          Enter Admin Portal
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </Button>
                  </form>
                </div>
              </MotionReveal>
            </div>
          </div>
        </section>
      </Layout>
    );
  }

  const pendingCertsCount = snapshot.certificates.filter(
    (c) => c.verification_status === "pending"
  ).length;
  const pendingRoleRequestsCount = snapshot.roleRequests.filter(
    (r) => r.status === "pending"
  ).length;

  return (
    <Layout disablePageTransition>
      <AdminPortalContext.Provider
        value={{
          snapshot,
          loading: dataLoading,
          refreshing,
          refresh: () => loadSnapshot(true),
        }}
      >
        <section className="relative py-10 md:py-12 bg-gradient-to-b from-secondary/50 to-background border-b border-border/40 overflow-hidden">
          <AmbientBackground />
          <div className="container relative z-10 mx-auto px-4 sm:px-6">
            <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-8">
              <MotionReveal variant="right" className="max-w-2xl">
                <div className="flex flex-wrap items-center gap-2.5 mb-4">
                  <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 text-primary text-xs font-semibold">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Admin Control Center
                  </div>
                  <Badge
                    variant="outline"
                    className="rounded-full px-3 py-1 text-xs font-medium border-success/30 bg-success/10 text-success"
                  >
                    <Database className="w-3 h-3 mr-1.5" />
                    Live Supabase Mode
                  </Badge>
                </div>

                <h1 className="font-display text-3xl md:text-4xl font-bold text-foreground mb-2">
                  EduProff Admin Portal
                </h1>
                <p className="text-sm md:text-base text-muted-foreground leading-relaxed">
                  Signed in as <span className="font-medium text-foreground">{user?.email || "Administrator"}</span>. Moderate uploaded credentials, manage platform roles, and audit verification activity.
                </p>

                <div className="flex flex-wrap items-center gap-2 mt-6">
                  {adminTabs.map((tab) => (
                    <NavLink
                      key={tab.url}
                      to={tab.url}
                      end={tab.end}
                      className={({ isActive }) =>
                        `inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-all ${
                          isActive
                            ? "bg-primary text-primary-foreground shadow-sm"
                            : "bg-card text-muted-foreground border border-border/60 hover:text-foreground hover:bg-secondary/80"
                        }`
                      }
                    >
                      <tab.icon className="w-4 h-4" />
                      <span>{tab.title}</span>
                      {tab.url === "/admin/certificates" && pendingCertsCount > 0 && (
                        <span className="ml-0.5 px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-amber-500 text-white">
                          {pendingCertsCount}
                        </span>
                      )}
                    </NavLink>
                  ))}
                </div>
              </MotionReveal>

              <MotionReveal variant="left" delay={100} className="w-full lg:w-[360px] flex-shrink-0">
                <div className="bg-card rounded-3xl p-5 shadow-soft border border-border/60 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-semibold text-foreground">
                      Governance Queue
                    </h2>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 rounded-full px-3 text-xs"
                        onClick={() => void loadSnapshot(true)}
                        disabled={refreshing}
                      >
                        <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${refreshing ? "animate-spin" : ""}`} />
                        Refresh
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 rounded-full px-3 text-xs text-destructive hover:text-destructive"
                        onClick={() => void signOut()}
                      >
                        <LogOut className="w-3.5 h-3.5 mr-1" />
                        Sign Out
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 text-center">
                    <div className="rounded-2xl bg-secondary/50 p-3">
                      <p className="text-lg font-bold text-foreground">{pendingCertsCount}</p>
                      <p className="text-[11px] text-muted-foreground">Pending Certs</p>
                    </div>
                    <div className="rounded-2xl bg-secondary/50 p-3">
                      <p className="text-lg font-bold text-foreground">{pendingRoleRequestsCount}</p>
                      <p className="text-[11px] text-muted-foreground">Role Requests</p>
                    </div>
                    <div className="rounded-2xl bg-secondary/50 p-3">
                      <p className="text-lg font-bold text-foreground">{snapshot.auditLogs.length}</p>
                      <p className="text-[11px] text-muted-foreground">Audit Events</p>
                    </div>
                  </div>
                </div>
              </MotionReveal>
            </div>
          </div>
        </section>

        <section className="container mx-auto px-4 sm:px-6 py-8 md:py-10">
          {dataLoading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : (
            <PageTransition>
              <Outlet />
            </PageTransition>
          )}
        </section>
      </AdminPortalContext.Provider>
    </Layout>
  );
};

export default AdminDashboard;
