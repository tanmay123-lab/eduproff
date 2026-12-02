import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Award, FileText, ShieldCheck, TrendingUp } from "lucide-react";
import { MotionReveal, AnimatedCounter } from "@/components/ui/motion";

const InstitutionOverview = () => {
  const { user } = useAuth();
  const userName = user?.email?.split("@")[0] || "Admin";
  const [certCount, setCertCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      const { count, error } = await supabase
        .from('issued_certificates')
        .select('*', { count: 'exact', head: true });

      if (!error && count !== null) setCertCount(count);
      setLoading(false);
    };
    fetchStats();
  }, []);

  // Mock verification stats (to be replaced with real data later)
  const verificationLogs = 5;
  const verified = 3;
  const invalid = 2;

  const stats = [
    { label: "Certificates Issued", value: certCount, loading, icon: FileText, color: "bg-primary/10 text-primary" },
    { label: "Verifications", value: verificationLogs, loading: false, icon: ShieldCheck, color: "bg-success/10 text-success" },
    { label: "Verified", value: verified, loading: false, icon: Award, color: "bg-accent/10 text-accent-foreground" },
    { label: "Invalid Attempts", value: invalid, loading: false, icon: TrendingUp, color: "bg-destructive/10 text-destructive" },
  ];

  return (
    <div>
      <MotionReveal variant="up" className="mb-8">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 text-primary text-sm font-medium mb-4">
          <Award className="w-4 h-4" />
          Institution Dashboard
        </div>
        <h1 className="font-display text-3xl font-bold text-foreground mb-2">
          Welcome, {userName}! 🏛️
        </h1>
        <p className="text-muted-foreground">
          Manage your institution's certificates and track verifications.
        </p>
      </MotionReveal>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat, index) => (
          <MotionReveal key={stat.label} variant="up" delay={index * 80}>
            <div className="bg-card rounded-xl p-5 shadow-soft border border-border/50 hover:shadow-elevated hover:-translate-y-1 transition-all duration-300">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${stat.color}`}>
                  <stat.icon className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-foreground">
                    {stat.loading ? "..." : <AnimatedCounter value={stat.value} duration={800} />}
                  </p>
                  <p className="text-sm text-muted-foreground">{stat.label}</p>
                </div>
              </div>
            </div>
          </MotionReveal>
        ))}
      </div>
    </div>
  );
};

export default InstitutionOverview;
