import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Layout } from "@/components/layout/Layout";
import {
  MotionReveal,
  AnimatedCounter,
  AnimatedProgress,
  AmbientBackground,
} from "@/components/ui/motion";
import { 
  CheckCircle, 
  Shield, 
  ArrowRight, 
  FileCheck,
  TrendingUp,
  Building2,
  GraduationCap,
  Briefcase,
  Search,
  UserCheck,
  FileText,
  Gauge,
  Zap
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

const workflowSteps = [
  {
    icon: UserCheck,
    title: "Identity Validation",
    description: "Secure identity verification ensures only legitimate users access the system.",
  },
  {
    icon: FileText,
    title: "Certificate Upload",
    description: "Upload your certificate PDF with the institution-issued Certificate ID.",
  },
  {
    icon: Search,
    title: "Automated Verification",
    description: "Database-driven checks validate the certificate against institutional records.",
  },
  {
    icon: Gauge,
    title: "Trust Score",
    description: "Receive a transparent trust score with clear verified or not-found status.",
  },
];

const benefits = [
  {
    icon: Shield,
    title: "Risk Reduction",
    description: "Eliminate credential fraud with automated verification that catches inconsistencies humans miss.",
  },
  {
    icon: TrendingUp,
    title: "Scalable Trust",
    description: "From startups to enterprises, our system scales with your verification needs.",
  },
  {
    icon: Zap,
    title: "Instant Results",
    description: "Get verification results in seconds, not days. No manual review delays.",
  },
];

const audiences = [
  {
    icon: GraduationCap,
    title: "Students & Professionals",
    description: "Verify and showcase your credentials to stand out in competitive job markets.",
    cta: "Verify Your Credentials",
    to: "/auth",
  },
  {
    icon: Building2,
    title: "Educational Institutions",
    description: "Protect your institution's reputation with verified certificate issuance.",
    cta: "Partner With Us",
    to: "/support",
  },
  {
    icon: Briefcase,
    title: "Recruiters & Employers",
    description: "Make confident hiring decisions with verified candidate credentials.",
    cta: "Find Verified Talent",
    to: "/auth",
  },
];

const Index = () => {
  const { user, role } = useAuth();

  const primaryCta = user 
    ? { 
        to: role === "recruiter" ? "/recruiter" : role === "institution" ? "/institution" : "/student", 
        label: "Go to Dashboard" 
      }
    : { to: "/auth", label: "Get Started Free" };

  return (
    <Layout>
      {/* Hero Section */}
      <section className="relative py-24 lg:py-32 overflow-hidden">
        <AmbientBackground showGrid />
        <div className="container relative z-10 mx-auto px-6">
          <div className="max-w-3xl">
            <MotionReveal variant="down" delay={0}>
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-sm font-medium mb-8">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
                </span>
                <Shield className="w-3.5 h-3.5" />
                Credential Verification Platform
              </div>
            </MotionReveal>

            <MotionReveal variant="up" delay={80}>
              <h1 className="font-display text-4xl md:text-5xl lg:text-[3.5rem] font-bold text-foreground leading-[1.1] mb-6 tracking-tight">
                Verified Credential{" "}
                <span className="animate-gradient-text">Trust System</span>
              </h1>
            </MotionReveal>

            <MotionReveal variant="up" delay={160}>
              <p className="text-lg md:text-xl text-muted-foreground leading-relaxed mb-10 max-w-2xl">
                Build trust in credential-based hiring and institutional decisions with secure verification and transparent risk signals.
              </p>
            </MotionReveal>

            <MotionReveal variant="up" delay={240}>
              <div className="flex flex-col sm:flex-row gap-3">
                <Button variant="hero" size="xl" className="btn-shimmer group" asChild>
                  <Link to={primaryCta.to}>
                    {primaryCta.label}
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                  </Link>
                </Button>
                <Button variant="outline-hero" size="xl" asChild>
                  <Link to="/how-it-works">
                    How It Works
                  </Link>
                </Button>
              </div>
            </MotionReveal>

            {/* Stats */}
            <MotionReveal variant="up" delay={320}>
              <div className="flex flex-wrap gap-10 mt-16 pt-8 border-t border-border">
                <div>
                  <div className="font-display text-3xl font-bold text-foreground">
                    <AnimatedCounter value={99.9} decimals={1} suffix="%" />
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">Verification Accuracy</div>
                </div>
                <div>
                  <div className="font-display text-3xl font-bold text-foreground">
                    &lt;<AnimatedCounter value={3} suffix="s" duration={900} />
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">Average Check Time</div>
                </div>
                <div>
                  <div className="font-display text-3xl font-bold text-foreground">
                    <AnimatedCounter value={10} suffix="K+" duration={1200} />
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">Verified Credentials</div>
                </div>
              </div>
            </MotionReveal>
          </div>
        </div>
      </section>

      {/* Demo Verification Result */}
      <section className="py-20 bg-secondary/50 relative overflow-hidden">
        <div className="container mx-auto px-6">
          <MotionReveal variant="up" className="text-center max-w-xl mx-auto mb-12">
            <h2 className="font-display text-2xl md:text-3xl font-bold text-foreground mb-3">
              See Verification in Action
            </h2>
            <p className="text-muted-foreground">
              Our transparent system provides clear, actionable results.
            </p>
          </MotionReveal>

          <MotionReveal variant="scale" delay={120} className="max-w-lg mx-auto">
            <div className="bg-card rounded-3xl p-8 shadow-card border border-border animate-float-slow">
              <div className="flex items-start justify-between mb-6">
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium mb-1">Certificate</p>
                  <p className="font-display font-semibold text-foreground text-lg">AWS Solutions Architect</p>
                  <p className="text-sm text-muted-foreground">Amazon Web Services</p>
                </div>
                <div className="relative w-12 h-12 rounded-2xl bg-success/10 flex items-center justify-center flex-shrink-0">
                  <span className="absolute inset-0 rounded-2xl bg-success/20 animate-pulse-ring" />
                  <CheckCircle className="w-6 h-6 text-success relative" />
                </div>
              </div>

              <div className="mb-6">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-muted-foreground">Trust Score</span>
                  <span className="font-display font-bold text-lg text-success">
                    <AnimatedCounter value={100} suffix="%" duration={1200} />
                  </span>
                </div>
                <AnimatedProgress value={100} barClassName="bg-success" delay={250} />
              </div>

              <div className="space-y-2 mb-6">
                <MotionReveal variant="left" delay={220}>
                  <div className="flex items-center justify-between p-3.5 rounded-2xl bg-success/5 border border-success/10 hover-row">
                    <div className="flex items-center gap-2.5">
                      <FileCheck className="w-4 h-4 text-success" />
                      <span className="text-sm font-medium text-foreground">Certificate ID Lookup</span>
                    </div>
                    <span className="text-xs font-semibold text-success bg-success/10 px-2.5 py-1 rounded-full">PASSED</span>
                  </div>
                </MotionReveal>
                <MotionReveal variant="left" delay={340}>
                  <div className="flex items-center justify-between p-3.5 rounded-2xl bg-success/5 border border-success/10 hover-row">
                    <div className="flex items-center gap-2.5">
                      <Search className="w-4 h-4 text-success" />
                      <span className="text-sm font-medium text-foreground">Database Match</span>
                    </div>
                    <span className="text-xs font-semibold text-success bg-success/10 px-2.5 py-1 rounded-full">PASSED</span>
                  </div>
                </MotionReveal>
              </div>

              <div className="p-4 rounded-2xl bg-primary/5 border border-primary/10">
                <div className="flex items-start gap-3">
                  <Shield className="w-4 h-4 text-primary mt-0.5 flex-shrink-0 animate-pulse-soft" />
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    <span className="font-medium text-foreground">Verified.</span> Certificate found in institutional database. No issues detected.
                  </p>
                </div>
              </div>
            </div>
          </MotionReveal>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-24">
        <div className="container mx-auto px-6">
          <MotionReveal variant="up" className="text-center max-w-xl mx-auto mb-16">
            <h2 className="font-display text-2xl md:text-3xl font-bold text-foreground mb-3">
              How EduProof Works
            </h2>
            <p className="text-muted-foreground">
              A transparent, four-step verification process.
            </p>
          </MotionReveal>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {workflowSteps.map((step, index) => (
              <MotionReveal key={step.title} variant="up" delay={index * 100}>
                <div className="group relative h-full bg-card rounded-3xl p-7 shadow-card border border-border text-center hover:shadow-2xl hover:-translate-y-3 hover:scale-[1.03] hover:border-primary/40 transition-all duration-300 cursor-default">
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 w-7 h-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold text-xs group-hover:scale-125 group-hover:shadow-md transition-all duration-300">
                    {index + 1}
                  </div>

                  <div className="w-12 h-12 rounded-2xl bg-primary/8 flex items-center justify-center mx-auto mb-4 mt-2 group-hover:bg-primary/20 group-hover:scale-110 group-hover:rotate-3 transition-all duration-300 shadow-xs">
                    <step.icon className="w-6 h-6 text-primary" />
                  </div>

                  <h3 className="font-display text-base font-semibold text-foreground mb-2">
                    {step.title}
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {step.description}
                  </p>
                </div>
              </MotionReveal>
            ))}
          </div>

          <MotionReveal variant="up" delay={350} className="text-center mt-10">
            <Button variant="outline" size="lg" className="group" asChild>
              <Link to="/how-it-works">
                Learn More
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
              </Link>
            </Button>
          </MotionReveal>
        </div>
      </section>

      {/* Who It Helps */}
      <section className="py-24 bg-secondary/50">
        <div className="container mx-auto px-6">
          <MotionReveal variant="up" className="text-center max-w-xl mx-auto mb-16">
            <h2 className="font-display text-2xl md:text-3xl font-bold text-foreground mb-3">
              Who EduProof Helps
            </h2>
            <p className="text-muted-foreground">
              Building trust across the credential ecosystem.
            </p>
          </MotionReveal>

          <div className="grid md:grid-cols-3 gap-6">
            {audiences.map((audience, index) => (
              <MotionReveal key={audience.title} variant="up" delay={index * 110}>
                <div className="group h-full bg-card rounded-3xl p-8 shadow-card border border-border hover:shadow-2xl hover:-translate-y-3.5 hover:scale-[1.03] hover:border-primary/40 transition-all duration-300 cursor-default flex flex-col">
                  <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center mb-5 group-hover:bg-primary/25 group-hover:scale-110 group-hover:rotate-3 transition-all duration-300 shadow-xs">
                    <audience.icon className="w-6 h-6 text-primary" />
                  </div>

                  <h3 className="font-display text-lg font-semibold text-foreground mb-2 group-hover:text-primary transition-colors">
                    {audience.title}
                  </h3>
                  <p className="text-muted-foreground text-sm leading-relaxed mb-6 flex-1">
                    {audience.description}
                  </p>
                  <div>
                    <Button variant="outline" size="sm" className="rounded-full hover:scale-105" asChild>
                      <Link to={audience.to}>
                        {audience.cta}
                        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                      </Link>
                    </Button>
                  </div>
                </div>
              </MotionReveal>
            ))}
          </div>
        </div>
      </section>

      {/* Why EduProof */}
      <section className="py-24">
        <div className="container mx-auto px-6">
          <MotionReveal variant="up" className="text-center max-w-xl mx-auto mb-16">
            <h2 className="font-display text-2xl md:text-3xl font-bold text-foreground mb-3">
              Why Choose EduProof?
            </h2>
            <p className="text-muted-foreground">
              Enterprise-grade verification for the education sector.
            </p>
          </MotionReveal>

          <div className="grid md:grid-cols-3 gap-6">
            {benefits.map((benefit, index) => (
              <MotionReveal key={benefit.title} variant="up" delay={index * 110}>
                <div className="group h-full bg-card rounded-3xl p-8 shadow-card border border-border hover:shadow-2xl hover:-translate-y-3.5 hover:scale-[1.03] hover:border-primary/40 transition-all duration-300 cursor-default">
                  <div className="w-12 h-12 rounded-2xl bg-primary/8 flex items-center justify-center mb-5 group-hover:bg-primary/25 group-hover:scale-110 group-hover:rotate-3 transition-all duration-300 shadow-xs">
                    <benefit.icon className="w-6 h-6 text-primary" />
                  </div>

                  <h3 className="font-display text-lg font-semibold text-foreground mb-2 group-hover:text-primary transition-colors">
                    {benefit.title}
                  </h3>
                  <p className="text-muted-foreground text-sm leading-relaxed">
                    {benefit.description}
                  </p>
                </div>
              </MotionReveal>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="relative py-24 bg-secondary/50 overflow-hidden">
        <AmbientBackground />
        <div className="container relative z-10 mx-auto px-6">
          <MotionReveal variant="scale" className="max-w-2xl mx-auto text-center">
            <h2 className="font-display text-2xl md:text-3xl font-bold text-foreground mb-4">
              Ready to Build Trust in Credentials?
            </h2>
            <p className="text-muted-foreground mb-8">
              Join EduProof today and experience enterprise-grade verification for your credentials.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Button variant="hero" size="xl" className="btn-shimmer group" asChild>
                <Link to={primaryCta.to}>
                  {user ? "Go to Dashboard" : "Verify Credential"}
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                </Link>
              </Button>
              <Button variant="outline" size="xl" asChild>
                <Link to="/demo">View Demo</Link>
              </Button>
            </div>
          </MotionReveal>
        </div>
      </section>
    </Layout>
  );
};

export default Index;
