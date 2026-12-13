import { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Layout } from "@/components/layout/Layout";
import { TermsAcceptanceDialog } from "@/components/auth/TermsAcceptanceDialog";
import { useAuth } from "@/hooks/useAuth";
import { getDashboardPath } from "@/lib/routes";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { GraduationCap, Users, Mail, Lock, User, Sparkles, ArrowRight, ArrowLeft, Building2, Check, FileText } from "lucide-react";
import { MotionReveal, AmbientBackground } from "@/components/ui/motion";
import { z } from "zod";

const authSchema = z.object({
  email: z.string().trim().email({ message: "Please enter a valid email address" }),
  password: z.string().min(10, { message: "Password must be at least 10 characters" }),
  fullName: z.string().trim().min(2, { message: "Name must be at least 2 characters" }).optional(),
});

type AuthMode = "login" | "signup" | "forgot-password";
type SelectedRole = "candidate" | "recruiter" | "institution" | null;

const Auth = () => {
  const location = useLocation();
  const [mode, setMode] = useState<AuthMode>(location.pathname === "/signup" ? "signup" : "login");
  const [selectedRole, setSelectedRole] = useState<SelectedRole>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsDialogOpen, setTermsDialogOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);
  
  const { user, role, loading, recovering, signUp, signIn, signInWithGoogle, signOut } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const hasRedirectedRef = useRef(false);

  // Surface OAuth callback errors returned in URL query/hash
  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const oauthError = searchParams.get("error_description") || hashParams.get("error_description") || searchParams.get("error") || hashParams.get("error");
    if (oauthError) {
      toast({
        title: "Google sign-in failed",
        description: oauthError,
        variant: "destructive",
      });
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [toast]);

  // Redirect if already logged in
  useEffect(() => {
    if (!user || !role || loading || recovering || isSubmitting) {
      hasRedirectedRef.current = false;
      return;
    }
    if (hasRedirectedRef.current) return;
    hasRedirectedRef.current = true;
    const target = getDashboardPath(role);
    navigate(target, { replace: true });
  }, [user, role, loading, recovering, navigate, isSubmitting]);

  const validateForm = () => {
    try {
      if (recovering) {
        authSchema.shape.password.parse(password);
      } else if (mode === "forgot-password") {
        authSchema.pick({ email: true }).parse({ email });
      } else if (mode === "signup") {
        authSchema.parse({ email, password, fullName });
      } else {
        authSchema.extend({ password: z.string().min(1, "Enter your password") }).parse({ email, password });
      }
      setErrors({});
      return true;
    } catch (error) {
      if (error instanceof z.ZodError) {
        const newErrors: Record<string, string> = {};
        error.issues.forEach((err) => {
          if (err.path[0]) {
            newErrors[err.path[0] as string] = err.message;
          } else if (recovering) {
            newErrors.password = err.message;
          }
        });
        setErrors(newErrors);
      }
      return false;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validateForm()) return;
    
    if (!recovering && mode === "signup" && !selectedRole) {
      toast({
        title: "Please select a role",
        description: "Choose whether you're a Candidate or Recruiter",
        variant: "destructive",
      });
      return;
    }

    if (!recovering && mode === "signup" && !acceptedTerms) {
      setErrors((prev) => ({
        ...prev,
        terms: "Please read and accept all Terms & Conditions to register.",
      }));
      toast({
        title: "Accept Terms & Conditions",
        description: "Please scroll down and accept all government policy rules before creating an account.",
        variant: "destructive",
      });
      setTermsDialogOpen(true);
      return;
    }

    setIsSubmitting(true);

    try {
      if (recovering) {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) {
          setErrors({ password: "Could not update the password. Try a different password or request a new link." });
          return;
        }
        setMode("login");
        await supabase.auth.signOut({ scope: "global" });
        await signOut();
        toast({ title: "Password updated" });
      } else if (mode === "forgot-password") {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/auth`,
        });
        if (error?.status === 429) {
          toast({ title: "Too many requests. Please try again later.", variant: "destructive" });
        } else {
          toast({ title: "Check your email", description: "If the address is registered, a reset link will be sent." });
          setMode("login");
        }
      } else if (mode === "signup" && selectedRole) {
        const { error, confirmationRequired, roleRequestPending } = await signUp(email, password, fullName, selectedRole);
        if (error) {
          const msg = error.message?.toLowerCase() || "";
          const status = "status" in error && typeof (error as { status?: unknown }).status === "number"
            ? (error as { status: number }).status
            : null;

          if (msg.includes("already registered") || msg.includes("already been registered")) {
            toast({
              title: "Account already exists",
              description: "This email is already registered. Please log in instead.",
              variant: "destructive",
            });
            setMode("login");
          } else if (msg.includes("fetch") || msg.includes("load failed") || msg.includes("network") || status === 0) {
            toast({
              title: "Database Connection Error",
              description: "Unable to reach Supabase backend. Please check your Supabase dashboard to verify your project is unpaused and active.",
              variant: "destructive",
            });
          } else if (msg.includes("rate limit") || status === 429) {
            toast({
              title: "Rate limit exceeded",
              description: "Too many signup attempts. Please wait a few minutes before trying again.",
              variant: "destructive",
            });
          } else {
            toast({
              title: "Could not create an account",
              description: error.message || "An unexpected error occurred. Please try again.",
              variant: "destructive",
            });
          }
        } else if (confirmationRequired) {
          toast({
            title: "Check your email",
            description: roleRequestPending
              ? "Confirm your email, then submit your organization verification request from your dashboard for admin approval."
              : "Follow the confirmation link to finish signing up.",
          });
          setMode("login");
        } else {
          toast({
            title: "Welcome to EduProff! 🎉",
            description: roleRequestPending
              ? "Your account starts with Candidate access. Submit a verification request from your dashboard for Recruiter or Institution approval."
              : "Your candidate account is ready.",
          });
          navigate("/student", { replace: true });
        }
      } else {
        const { error, role: loggedRole } = await signIn(email, password);
        if (error || !loggedRole) {
          const msg = error?.message?.toLowerCase() || "";
          const status = error && "status" in error && typeof (error as { status?: unknown }).status === "number"
            ? (error as { status: number }).status
            : null;

          let desc = "Check your credentials and try again.";
          if (msg.includes("fetch") || msg.includes("load failed") || msg.includes("network") || status === 0) {
            desc = "Unable to reach Supabase backend. Please verify your Supabase project is active and unpaused.";
          } else if (!error && !loggedRole) {
            desc = "Your account role could not be loaded. Please try again.";
          } else if (error?.message) {
            desc = error.message;
          }
          toast({
            title: "Login failed",
            description: desc,
            variant: "destructive",
          });
        }
      }
    } catch {
      toast({ title: "Could not complete the request. Please try again.", variant: "destructive" });
    } finally {
      setPassword("");
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (mode === "signup" && !acceptedTerms) {
      setErrors((prev) => ({
        ...prev,
        terms: "Please read and accept all Terms & Conditions to register.",
      }));
      toast({
        title: "Accept Terms & Conditions",
        description: "Please scroll down and accept all government policy rules before registering.",
        variant: "destructive",
      });
      setTermsDialogOpen(true);
      return;
    }

    setIsGoogleSubmitting(true);
    try {
      const { error } = await signInWithGoogle();
      if (error) {
        toast({
          title: "Google sign-in failed",
          description: error.message || "Please try again.",
          variant: "destructive",
        });
      }
    } finally {
      setIsGoogleSubmitting(false);
    }
  };

  const RoleSelector = () => (
    <div className="grid grid-cols-3 gap-3 mb-6">
      <button
        type="button"
        onClick={() => setSelectedRole("candidate")}
        className={`relative p-4 rounded-2xl border-2 transition-all duration-200 text-left cursor-pointer ${
          selectedRole === "candidate"
            ? "border-primary bg-primary/10 shadow-md ring-2 ring-primary/20 scale-[1.02]"
            : "border-border hover:border-primary/40 hover:bg-secondary/60"
        }`}
      >
        {selectedRole === "candidate" && (
          <div className="absolute top-2.5 right-2.5 w-4 h-4 rounded-full bg-primary text-white flex items-center justify-center">
            <Check className="w-2.5 h-2.5" />
          </div>
        )}
        <div className="w-10 h-10 rounded-2xl bg-primary/15 flex items-center justify-center mb-2">
          <GraduationCap className="w-5 h-5 text-primary" />
        </div>
        <h3 className="font-display font-semibold text-foreground mb-0.5 text-sm">Candidate</h3>
        <p className="text-[11px] text-muted-foreground leading-tight">Verify certs</p>
      </button>
      
      <button
        type="button"
        onClick={() => setSelectedRole("recruiter")}
        className={`relative p-4 rounded-2xl border-2 transition-all duration-200 text-left cursor-pointer ${
          selectedRole === "recruiter"
            ? "border-primary bg-primary/10 shadow-md ring-2 ring-primary/20 scale-[1.02]"
            : "border-border hover:border-primary/40 hover:bg-secondary/60"
        }`}
      >
        {selectedRole === "recruiter" && (
          <div className="absolute top-2.5 right-2.5 w-4 h-4 rounded-full bg-primary text-white flex items-center justify-center">
            <Check className="w-2.5 h-2.5" />
          </div>
        )}
        <div className="w-10 h-10 rounded-2xl bg-primary/15 flex items-center justify-center mb-2">
          <Users className="w-5 h-5 text-primary" />
        </div>
        <h3 className="font-display font-semibold text-foreground mb-0.5 text-sm">Recruiter</h3>
        <p className="text-[11px] text-muted-foreground leading-tight">Find talent</p>
      </button>

      <button
        type="button"
        onClick={() => setSelectedRole("institution")}
        className={`relative p-4 rounded-2xl border-2 transition-all duration-200 text-left cursor-pointer ${
          selectedRole === "institution"
            ? "border-primary bg-primary/10 shadow-md ring-2 ring-primary/20 scale-[1.02]"
            : "border-border hover:border-primary/40 hover:bg-secondary/60"
        }`}
      >
        {selectedRole === "institution" && (
          <div className="absolute top-2.5 right-2.5 w-4 h-4 rounded-full bg-primary text-white flex items-center justify-center">
            <Check className="w-2.5 h-2.5" />
          </div>
        )}
        <div className="w-10 h-10 rounded-2xl bg-primary/15 flex items-center justify-center mb-2">
          <Building2 className="w-5 h-5 text-primary" />
        </div>
        <h3 className="font-display font-semibold text-foreground mb-0.5 text-sm">Institution</h3>
        <p className="text-[11px] text-muted-foreground leading-tight">Issue certs</p>
      </button>
    </div>
  );

  const getHeaderContent = () => {
    switch (mode) {
      case "forgot-password":
        return {
          badge: "Reset Password",
          title: "Forgot your password? 🔐",
          description: "Enter your email and we'll send you a reset link.",
        };
      case "signup":
        return {
          badge: "Get Started",
          title: "Create Your Account ✨",
          description: "New accounts start with Candidate access. Recruiter and Institution privileges require admin verification.",
        };
      default:
        return {
          badge: "Welcome Back!",
          title: "Welcome! Let's get you started 🌟",
          description: "Log in to access your dashboard and verified certificates.",
        };
    }
  };

  const headerContent = getHeaderContent();

  if (recovering) {
    return (
      <Layout>
        <form onSubmit={handleSubmit} className="mx-auto max-w-md space-y-4 px-4 py-16">
          <h1 className="text-2xl font-semibold">Set a new password</h1>
          <label htmlFor="new-password">New password</label>
          <Input id="new-password" type="password" autoComplete="new-password" required
            value={password} onChange={(event) => setPassword(event.target.value)} />
          {errors.password && <p role="alert">{errors.password}</p>}
          <Button type="submit" disabled={isSubmitting}>Update password</Button>
        </form>
      </Layout>
    );
  }

  if (user && role && !loading && !recovering && !isSubmitting) {
    return (
      <Layout>
        <section className="min-h-[80vh] flex items-center justify-center py-16">
          <div className="text-center p-8 bg-card rounded-2xl border border-border/60 shadow-elevated max-w-sm mx-auto">
            <div className="w-10 h-10 rounded-full border-2 border-primary border-t-transparent animate-spin mx-auto mb-4" />
            <h2 className="font-display text-lg font-semibold text-foreground mb-1">
              Redirecting to Dashboard...
            </h2>
            <p className="text-xs text-muted-foreground">
              Taking you to your verified workspace ✨
            </p>
          </div>
        </section>
      </Layout>
    );
  }

  return (
    <Layout>
      <section className="relative min-h-[80vh] flex items-center py-16 overflow-hidden">
        <AmbientBackground showGrid />
        <div className="container relative z-10 mx-auto px-4">
          <div className="max-w-md mx-auto">
            {/* Header */}
            <MotionReveal variant="down" delay={0} className="text-center mb-8">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 text-primary text-sm font-medium mb-4">
                <Sparkles className="w-4 h-4 animate-pulse-soft" />
                {headerContent.badge}
              </div>
              
              <h1 className="font-display text-3xl font-bold text-foreground mb-2">
                {headerContent.title}
              </h1>
              <p className="text-muted-foreground">
                {headerContent.description}
              </p>
            </MotionReveal>

            {/* Form Card */}
            <MotionReveal variant="scale" delay={100}>
              <div className="bg-card/95 backdrop-blur-sm rounded-3xl p-8 shadow-medium border border-border/50">
              {mode === "forgot-password" ? (
                <form onSubmit={handleSubmit} className="space-y-5">
                  {/* Back button */}
                  <button
                    type="button"
                    onClick={() => { setMode("login"); setErrors({}); }}
                    className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Back to login
                  </button>

                  {/* Email */}
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                      <Input
                        type="email"
                        placeholder="you@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="pl-10"
                      />
                    </div>
                    {errors.email && (
                      <p className="text-sm text-destructive mt-1">{errors.email}</p>
                    )}
                  </div>

                  {/* Submit Button */}
                  <Button 
                    variant="hero" 
                    size="lg" 
                    className="w-full" 
                    type="submit"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? "Sending..." : "Send Reset Link"}
                  </Button>
                </form>
              ) : (
                <>
                  <form onSubmit={handleSubmit} className="space-y-5">
                    {/* Role Selector for Signup */}
                    {mode === "signup" && (
                      <>
                        <label className="block text-sm font-medium text-foreground mb-2">
                          I am a...
                        </label>
                        <RoleSelector />
                      </>
                    )}

                    {/* Full Name (Signup only) */}
                    {mode === "signup" && (
                      <div>
                        <label className="block text-sm font-medium text-foreground mb-2">
                          Full Name
                        </label>
                        <div className="relative">
                          <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                          <Input
                            type="text"
                            placeholder="John Doe"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            className="pl-10"
                          />
                        </div>
                        {errors.fullName && (
                          <p className="text-sm text-destructive mt-1">{errors.fullName}</p>
                        )}
                      </div>
                    )}

                    {/* Email */}
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-2">
                        Email Address
                      </label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                        <Input
                          type="email"
                          placeholder="you@example.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="pl-10"
                        />
                      </div>
                      {errors.email && (
                        <p className="text-sm text-destructive mt-1">{errors.email}</p>
                      )}
                    </div>

                    {/* Password */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="block text-sm font-medium text-foreground">
                          Password
                        </label>
                        {mode === "login" && (
                          <button
                            type="button"
                            onClick={() => { setMode("forgot-password"); setPassword(""); setErrors({}); }}
                            className="text-xs text-primary hover:underline"
                          >
                            Forgot password?
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                        <Input
                          type="password"
                          autoComplete={mode === "signup" ? "new-password" : "current-password"}
                          placeholder="••••••••"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="pl-10"
                        />
                      </div>
                      {errors.password && (
                        <p className="text-sm text-destructive mt-1">{errors.password}</p>
                      )}
                    </div>

                    {/* Terms & Conditions Acceptance (Signup only) */}
                    {mode === "signup" && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 rounded-2xl border border-border/80 bg-secondary/40 px-3.5 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <Checkbox
                              id="accept-terms"
                              checked={acceptedTerms}
                              onCheckedChange={(checked) => {
                                if (checked) {
                                  if (!acceptedTerms) {
                                    setTermsDialogOpen(true);
                                  }
                                } else {
                                  setAcceptedTerms(false);
                                }
                              }}
                            />
                            <label
                              htmlFor="accept-terms"
                              className="text-xs text-muted-foreground leading-snug cursor-pointer select-none"
                            >
                              I agree to the{" "}
                              <button
                                type="button"
                                onClick={() => setTermsDialogOpen(true)}
                                className="font-semibold text-primary hover:underline"
                              >
                                Terms &amp; Conditions
                              </button>
                            </label>
                          </div>
                          <Button
                            type="button"
                            variant={acceptedTerms ? "secondary" : "outline"}
                            size="sm"
                            className="h-7 px-2.5 text-[11px] rounded-full flex-shrink-0"
                            onClick={() => setTermsDialogOpen(true)}
                          >
                            <FileText className="w-3 h-3 mr-1" />
                            {acceptedTerms ? "Accepted" : "Read & Accept"}
                          </Button>
                        </div>
                        {errors.terms && (
                          <p className="text-xs text-destructive">{errors.terms}</p>
                        )}
                      </div>
                    )}

                    {/* Submit Button */}
                    <Button 
                      variant="hero" 
                      size="lg" 
                      className="w-full" 
                      type="submit"
                      disabled={isSubmitting}
                    >
                      {isSubmitting ? "Please wait..." : (
                        <>
                          {mode === "login" ? "Log In" : "Create Account"}
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </Button>
                  </form>

                  {/* Divider */}
                  <div className="relative my-6">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-border"></div>
                    </div>
                    <div className="relative flex justify-center text-xs uppercase">
                      <span className="bg-card px-2 text-muted-foreground">Or continue with</span>
                    </div>
                  </div>

                  {/* Google Sign In */}
                  <Button 
                    variant="outline" 
                    size="lg" 
                    className="w-full" 
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={isSubmitting || isGoogleSubmitting}
                  >
                    <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24">
                      <path
                        fill="currentColor"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="currentColor"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="currentColor"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      />
                      <path
                        fill="currentColor"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      />
                    </svg>
                    {isGoogleSubmitting ? "Connecting to Google..." : "Continue with Google"}
                  </Button>

                  {/* Toggle Mode */}
                  <div className="mt-6 text-center">
                    <p className="text-muted-foreground text-sm">
                      {mode === "login" ? "Don't have an account?" : "Already have an account?"}
                      <button
                        type="button"
                        onClick={() => {
                          setMode(mode === "login" ? "signup" : "login");
                          setPassword("");
                          setAcceptedTerms(false);
                          setErrors({});
                        }}
                        className="text-primary font-medium ml-1 hover:underline"
                      >
                        {mode === "login" ? "Sign Up" : "Log In"}
                      </button>
                    </p>
                  </div>
                </>
              )}
            </div>
            </MotionReveal>
          </div>
        </div>
      </section>

      <TermsAcceptanceDialog
        open={termsDialogOpen}
        onOpenChange={setTermsDialogOpen}
        accepted={acceptedTerms}
        onAccept={() => {
          setAcceptedTerms(true);
          setErrors((prev) => {
            const { terms: _removed, ...rest } = prev;
            return rest;
          });
        }}
      />
    </Layout>
  );
};

export default Auth;
