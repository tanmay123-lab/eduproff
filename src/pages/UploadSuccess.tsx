import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Layout } from "@/components/layout/Layout";
import { CheckCircle, FileText, Share2, ArrowRight, Shield } from "lucide-react";
import {
  MotionReveal,
  AnimatedCounter,
  AnimatedProgress,
  AmbientBackground,
} from "@/components/ui/motion";

interface VerificationCheck {
  name: string;
  passed: boolean;
  score: number;
  details: string;
}

interface LocationState {
  trustScore?: number;
  checks?: VerificationCheck[];
  explanation?: string;
  status?: 'verified' | 'partially_verified' | 'invalid';
}

const UploadSuccess = () => {
  const location = useLocation();
  const state = location.state as LocationState | null;
  
  const trustScore = state?.trustScore ?? 100;
  const status = state?.status ?? 'verified';
  const checks = state?.checks ?? [
    { name: "Certificate ID Lookup", passed: true, score: 100, details: "Certificate found in institutional database" },
  ];
  const explanation = state?.explanation ?? "Certificate Verified Successfully.";

  return (
    <Layout>
      <section className="relative min-h-[80vh] flex items-center py-16 overflow-hidden">
        <AmbientBackground />
        <div className="container relative z-10 mx-auto px-6">
          <div className="max-w-lg mx-auto text-center">
            {/* Success Icon */}
            <MotionReveal variant="scale" delay={0} className="mb-8">
              <div className="relative w-20 h-20 rounded-2xl bg-success/10 flex items-center justify-center mx-auto">
                <span className="absolute inset-0 rounded-2xl bg-success/20 animate-pulse-ring" />
                <CheckCircle className="w-10 h-10 text-success relative" />
              </div>
            </MotionReveal>

            <MotionReveal variant="up" delay={80}>
              <h1 className="font-display text-2xl md:text-3xl font-bold text-foreground mb-3">
                Certificate Verified
              </h1>
              <p className="text-muted-foreground mb-8">
                Your credential has been authenticated and added to your profile.
              </p>
            </MotionReveal>

            {/* Trust Score */}
            <MotionReveal variant="up" delay={140} className="bg-card rounded-2xl p-6 shadow-card border border-border mb-6 text-left">
              <div className="flex items-center justify-between mb-4">
                <span className="text-sm font-medium text-muted-foreground">Trust Score</span>
                <span className={`font-display text-3xl font-bold ${
                  trustScore >= 70 ? 'text-success' : trustScore >= 50 ? 'text-warning' : 'text-destructive'
                }`}>
                  <AnimatedCounter value={trustScore} duration={900} />
                  <span className="text-base text-muted-foreground font-normal">/100</span>
                </span>
              </div>
              <AnimatedProgress
                value={trustScore}
                className="mb-4"
                barClassName={trustScore >= 70 ? 'bg-success' : trustScore >= 50 ? 'bg-warning' : 'bg-destructive'}
                delay={200}
              />
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-success/10 text-success">
                <Shield className="w-3 h-3" />
                {status === 'partially_verified' ? 'PARTIALLY VERIFIED' : 'VERIFIED'}
              </div>
              <p className="text-sm text-muted-foreground mt-3">{explanation}</p>
            </MotionReveal>

            {/* Checks */}
            <MotionReveal variant="up" delay={220} className="bg-card rounded-2xl p-6 shadow-card border border-border mb-8 text-left">
              <h3 className="font-display text-sm font-semibold text-foreground mb-4">Verification Checks</h3>
              <div className="space-y-2">
                {checks.map((check, index) => (
                  <MotionReveal key={index} variant="left" delay={260 + index * 70}>
                    <div 
                      className={`flex items-center justify-between p-3 rounded-xl hover-row ${
                        check.passed ? 'bg-success/5 border border-success/10' : 'bg-warning/5 border border-warning/10'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <CheckCircle className={`w-4 h-4 ${check.passed ? 'text-success' : 'text-warning'}`} />
                        <span className="text-sm font-medium text-foreground">{check.name}</span>
                      </div>
                      <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                        check.passed ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'
                      }`}>{check.score}%</span>
                    </div>
                  </MotionReveal>
                ))}
              </div>
            </MotionReveal>

            {/* Actions */}
            <MotionReveal variant="up" delay={300}>
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <Button size="lg" className="btn-shimmer" asChild>
                  <Link to="/student">
                    View Your CV
                    <FileText className="w-4 h-4" />
                  </Link>
                </Button>
                <Button variant="outline" size="lg">
                  <Share2 className="w-4 h-4" />
                  Share Certificate
                </Button>
              </div>

              <div className="mt-4">
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/verify">
                    Verify Another
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </Button>
              </div>
            </MotionReveal>
          </div>
        </div>
      </section>
    </Layout>
  );
};

export default UploadSuccess;
