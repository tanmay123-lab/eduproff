import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { BarChart3, TrendingUp, Award, XCircle, Loader2 } from "lucide-react";
import { MotionReveal, AnimatedCounter, AnimatedProgress } from "@/components/ui/motion";

interface IssuedCert {
  certificate_id: string;
  issue_date: string;
}

const InstitutionAnalytics = () => {
  const [certs, setCerts] = useState<IssuedCert[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCerts = async () => {
      const { data, error } = await supabase
        .from('issued_certificates')
        .select('certificate_id, issue_date')
        .order('issued_at', { ascending: false });

      if (!error && data) setCerts(data as IssuedCert[]);
      setLoading(false);
    };
    fetchCerts();
  }, []);

  // Mock verification stats
  const verified = 3;
  const invalid = 2;
  const total = 5;
  const verifyRate = total > 0 ? Math.round((verified / total) * 100) : 0;

  // Certificates by month
  const byMonth: Record<string, number> = {};
  certs.forEach(c => {
    const m = c.issue_date.substring(0, 7);
    byMonth[m] = (byMonth[m] || 0) + 1;
  });
  const months = Object.entries(byMonth).sort((a, b) => a[0].localeCompare(b[0]));

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div>
      <MotionReveal variant="up" className="mb-8">
        <h1 className="font-display text-2xl font-bold text-foreground mb-2 flex items-center gap-2">
          <BarChart3 className="w-6 h-6 text-primary" />
          Analytics
        </h1>
        <p className="text-muted-foreground">Overview of your institution's certificate activity.</p>
      </MotionReveal>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <MotionReveal variant="up" delay={0}>
          <div className="bg-card rounded-xl p-6 shadow-soft border border-border/50 text-center hover:shadow-elevated hover:-translate-y-1 transition-all duration-300">
            <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mx-auto mb-3">
              <Award className="w-6 h-6 text-primary" />
            </div>
            <p className="text-3xl font-bold text-foreground">
              <AnimatedCounter value={certs.length} duration={800} />
            </p>
            <p className="text-sm text-muted-foreground">Total Issued</p>
          </div>
        </MotionReveal>
        <MotionReveal variant="up" delay={90}>
          <div className="bg-card rounded-xl p-6 shadow-soft border border-border/50 text-center hover:shadow-elevated hover:-translate-y-1 transition-all duration-300">
            <div className="w-12 h-12 rounded-xl bg-success/10 flex items-center justify-center mx-auto mb-3">
              <TrendingUp className="w-6 h-6 text-success" />
            </div>
            <p className="text-3xl font-bold text-foreground">
              <AnimatedCounter value={verifyRate} suffix="%" duration={900} />
            </p>
            <p className="text-sm text-muted-foreground">Verification Rate</p>
          </div>
        </MotionReveal>
        <MotionReveal variant="up" delay={180}>
          <div className="bg-card rounded-xl p-6 shadow-soft border border-border/50 text-center hover:shadow-elevated hover:-translate-y-1 transition-all duration-300">
            <div className="w-12 h-12 rounded-xl bg-destructive/10 flex items-center justify-center mx-auto mb-3">
              <XCircle className="w-6 h-6 text-destructive" />
            </div>
            <p className="text-3xl font-bold text-foreground">
              <AnimatedCounter value={invalid} duration={800} />
            </p>
            <p className="text-sm text-muted-foreground">Invalid Attempts</p>
          </div>
        </MotionReveal>
      </div>

      <MotionReveal variant="up" delay={200} className="bg-card rounded-2xl p-6 shadow-soft border border-border/50">
        <h2 className="font-display text-lg font-semibold text-foreground mb-4">Certificates by Month</h2>
        {months.length === 0 ? (
          <p className="text-muted-foreground text-sm">No data yet.</p>
        ) : (
          <div className="space-y-3">
            {months.map(([month, count], idx) => {
              const maxCount = Math.max(...months.map(([, c]) => c));
              const pct = (count / maxCount) * 100;
              return (
                <div key={month} className="flex items-center gap-4">
                  <span className="text-sm text-muted-foreground w-20 shrink-0">{month}</span>
                  <div className="flex-1 flex items-center gap-3">
                    <AnimatedProgress
                      value={pct}
                      className="h-7 rounded-lg"
                      barClassName="gradient-hero rounded-lg"
                      delay={150 + idx * 80}
                    />
                    <span className="text-xs font-semibold text-foreground w-6 text-right">{count}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </MotionReveal>
    </div>
  );
};

export default InstitutionAnalytics;
