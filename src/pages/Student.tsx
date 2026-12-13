import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Layout } from "@/components/layout/Layout";
import { Upload, FileCheck, FileText, Award, Loader2, Mail, CheckCircle, AlertCircle, Hash } from "lucide-react";
import { MotionReveal, AmbientBackground } from "@/components/ui/motion";
import { useAuth } from "@/hooks/useAuth";
import { useCertificates } from "@/hooks/useCertificates";
import { CertificateCard } from "@/components/student/CertificateCard";
import { NotificationsPanel } from "@/components/student/NotificationsPanel";
import { ConsentManagerPanel } from "@/components/student/ConsentManagerPanel";
import { RoleRequestPanel } from "@/components/student/RoleRequestPanel";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

const Student = () => {
  const { user } = useAuth();
  const { certificates, loading, deleteCertificate } = useCertificates();
  const [myCertificateId, setMyCertificateId] = useState("");
  const [isResending, setIsResending] = useState(false);
  const [privacyRefreshKey, setPrivacyRefreshKey] = useState(0);
  const userName = user?.email?.split("@")[0] || "Achiever";
  const isEmailVerified = Boolean(user?.email_confirmed_at);

  const handleResendVerification = async () => {
    if (!user?.email) return;

    setIsResending(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: user.email,
        options: {
          emailRedirectTo: `${window.location.origin}/auth`,
        },
      });

      if (error) {
        const msg = error.message?.toLowerCase() || "";
        if (msg.includes("fetch") || msg.includes("load failed") || msg.includes("network")) {
          toast.error("Unable to reach Supabase backend to send the verification email.");
        } else {
          toast.error(error.message || "Failed to send verification email");
        }
      } else {
        toast.success("Verification email sent! Check your inbox.");
      }
    } catch {
      toast.error("Unable to reach Supabase backend to send the verification email.");
    } finally {
      setIsResending(false);
    }
  };

  const verifiedCertificates = certificates.filter(c => c.verification_status === "verified");

  const handleDelete = async (id: string) => {
    const { error } = await deleteCertificate(id);
    if (error) {
      toast.error(error);
    } else {
      toast.success("Certificate deleted successfully");
    }
  };
  return (
    <Layout>
      {/* Email Verification Banner */}
      {!isEmailVerified && (
        <div className="bg-warning/10 border-b border-warning/20">
          <div className="container mx-auto px-4 py-3">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-warning/20 flex items-center justify-center flex-shrink-0">
                  <AlertCircle className="w-4 h-4 text-warning" />
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">
                    Please verify your email address
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Check your inbox for the verification link to unlock all features
                  </p>
                </div>
              </div>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={handleResendVerification}
                disabled={isResending}
                className="flex-shrink-0"
              >
                {isResending ? (
                  <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                ) : (
                  <Mail className="w-4 h-4 mr-1" />
                )}
                {isResending ? "Sending..." : "Resend Email"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Hero Section */}
      <section className="relative py-16 bg-gradient-to-b from-secondary/50 to-background overflow-hidden">
        <AmbientBackground />
        <div className="container relative z-10 mx-auto px-4">
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-8">
            <MotionReveal variant="right" className="max-w-2xl">
              <div className="flex flex-wrap items-center gap-3 mb-4">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-success/10 text-success text-sm font-medium">
                  <Award className="w-4 h-4" />
                  Candidate Dashboard
                </div>
                
                {/* Email Status Badge */}
                {isEmailVerified ? (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-success/10 text-success text-xs font-medium">
                    <CheckCircle className="w-3.5 h-3.5" />
                    Email Verified
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-warning/10 text-warning text-xs font-medium">
                    <AlertCircle className="w-3.5 h-3.5" />
                    Email Not Verified
                  </div>
                )}
              </div>
              
              <h1 className="font-display text-3xl md:text-4xl font-bold text-foreground mb-4">
                Hello, {userName}! 👋
              </h1>
              <p className="text-lg text-muted-foreground">
                Your verified certificates await ✨ See your achievements and generate your CV. Your potential is ready to shine!
              </p>
            </MotionReveal>

            {/* Notifications Panel */}
            <MotionReveal variant="left" delay={120}>
              <NotificationsPanel certificates={certificates} />
            </MotionReveal>
          </div>
        </div>
      </section>

      {/* Action Buttons */}
      <section className="py-12">
        <div className="container mx-auto px-4">
          <div className="grid sm:grid-cols-3 gap-6">
            <MotionReveal variant="up" delay={0}>
              <Link
                to="/verify"
                className="block h-full bg-card rounded-3xl p-6 shadow-soft border border-border/50 hover:shadow-elevated hover:border-primary/40 hover:-translate-y-2 transition-all duration-300 group"
              >
                <div className="w-14 h-14 rounded-2xl gradient-hero flex items-center justify-center mb-4 group-hover:scale-110 group-hover:shadow-md transition-all duration-300">
                  <Upload className="w-7 h-7 text-primary-foreground" />
                </div>
                <h3 className="font-display text-lg font-semibold text-foreground mb-2 group-hover:text-primary transition-colors">
                  Upload Certificate
                </h3>
                <p className="text-muted-foreground text-sm">
                  Add new certificates for instant verification
                </p>
              </Link>
            </MotionReveal>

            <MotionReveal variant="up" delay={90}>
              <Link
                to="#certificates"
                className="block h-full bg-card rounded-3xl p-6 shadow-soft border border-border/50 hover:shadow-elevated hover:border-primary/40 hover:-translate-y-2 transition-all duration-300 group"
              >
                <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mb-4 group-hover:scale-110 group-hover:bg-primary/20 transition-all duration-300">
                  <FileCheck className="w-7 h-7 text-primary" />
                </div>
                <h3 className="font-display text-lg font-semibold text-foreground mb-2 group-hover:text-primary transition-colors">
                  View Verified Certificates
                </h3>
                <p className="text-muted-foreground text-sm">
                  Browse all your verified credentials
                </p>
              </Link>
            </MotionReveal>

            <MotionReveal variant="up" delay={180}>
              <Link
                to="/generate-cv"
                className="block h-full bg-card rounded-3xl p-6 shadow-soft border border-border/50 hover:shadow-elevated hover:border-primary/40 hover:-translate-y-2 transition-all duration-300 group"
              >
                <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mb-4 group-hover:scale-110 group-hover:bg-primary/20 transition-all duration-300">
                  <FileText className="w-7 h-7 text-primary" />
                </div>
                <h3 className="font-display text-lg font-semibold text-foreground mb-2 group-hover:text-primary transition-colors">
                  Generate CV
                </h3>
                <p className="text-muted-foreground text-sm">
                  Create a professional CV from your achievements
                </p>
              </Link>
            </MotionReveal>
          </div>
        </div>
      </section>

      {/* My Certificate ID Section */}
      <section className="py-8">
        <div className="container mx-auto px-4">
          <MotionReveal variant="up" delay={100}>
            <div className="max-w-xl bg-card rounded-3xl p-7 shadow-soft border border-border/50">
            <h3 className="font-display text-lg font-semibold text-foreground mb-1 flex items-center gap-2">
              <Hash className="w-5 h-5 text-primary" />
              My Certificate ID
            </h3>
            <p className="text-sm text-muted-foreground mb-4">
              Enter the Certificate ID provided by your institution, then verify it.
            </p>
            <div className="flex gap-3">
              <div className="flex-1">
                <Label htmlFor="myCertificateId" className="sr-only">Certificate ID</Label>
                <Input
                  id="myCertificateId"
                  value={myCertificateId}
                  onChange={e => setMyCertificateId(e.target.value)}
                  placeholder="e.g. EDU-2025-001"
                />
              </div>
              <Button variant="hero" className="btn-shimmer" asChild>
                <Link to={`/verify`}>
                  Verify
                </Link>
              </Button>
            </div>
          </div>
          </MotionReveal>
        </div>
      </section>

      {/* Verified Certificates */}
      <section id="certificates" className="py-12 pb-12">
        <div className="container mx-auto px-4">
          <MotionReveal variant="up" className="flex items-center justify-between mb-8">
            <div>
              <h2 className="font-display text-2xl font-bold text-foreground mb-2">
                Your Certificates
              </h2>
              <p className="text-muted-foreground">
                All your credentials in one place ({verifiedCertificates.length} verified)
              </p>
            </div>
            <Button variant="hero" className="btn-shimmer" asChild>
              <Link to="/verify">
                <Upload className="w-4 h-4" />
                Add New
              </Link>
            </Button>
          </MotionReveal>

          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : certificates.length > 0 ? (
            <div className="grid gap-4">
              {certificates.map((cert, index) => (
                <MotionReveal key={cert.id} variant="up" delay={index * 80}>
                  <CertificateCard 
                    certificate={cert} 
                    onDelete={handleDelete}
                    onShareCreated={() => setPrivacyRefreshKey((k) => k + 1)}
                  />
                </MotionReveal>
              ))}
            </div>
          ) : (
            <div className="text-center py-16 bg-secondary/30 rounded-3xl">
              <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
                <FileCheck className="w-8 h-8 text-muted-foreground" />
              </div>
              <h3 className="font-display text-xl font-semibold text-foreground mb-2">
                No certificates yet
              </h3>
              <p className="text-muted-foreground mb-6">
                Upload your first certificate to get started!
              </p>
              <Button variant="hero" asChild>
                <Link to="/verify">Upload Certificate</Link>
              </Button>
            </div>
          )}
        </div>
      </section>

      {/* Privacy, Consent & Role Elevation Requests */}
      <section className="pb-24">
        <div className="container mx-auto px-4 grid lg:grid-cols-2 gap-6">
          <ConsentManagerPanel certificates={certificates} refreshKey={privacyRefreshKey} />
          <RoleRequestPanel />
        </div>
      </section>
    </Layout>
  );
};

export default Student;
