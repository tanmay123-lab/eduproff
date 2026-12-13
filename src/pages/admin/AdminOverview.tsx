import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AnimatedCounter, MotionReveal } from "@/components/ui/motion";
import { useToast } from "@/hooks/use-toast";
import {
  adminReviewRoleRequest,
  adminUpdateCertificateStatus,
} from "@/services/adminService";
import { useAdminPortal } from "./AdminContext";
import {
  Activity,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  FileCheck2,
  ShieldAlert,
  Users,
  XCircle,
} from "lucide-react";

const AdminOverview = () => {
  const { snapshot, refresh } = useAdminPortal();
  const { toast } = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);

  const totalUsers = snapshot.users.length;
  const totalCerts = snapshot.certificates.length;
  const verifiedCerts = snapshot.certificates.filter(
    (c) => c.verification_status === "verified"
  ).length;
  const flaggedOrPending = snapshot.certificates.filter(
    (c) => c.verification_status !== "verified"
  ).length;

  const pendingCerts = snapshot.certificates
    .filter((c) => c.verification_status === "pending")
    .slice(0, 5);
  const pendingRequests = snapshot.roleRequests
    .filter((r) => r.status === "pending")
    .slice(0, 5);
  const recentAudit = snapshot.auditLogs.slice(0, 6);

  const handleQuickModeration = async (
    certificateId: string,
    status: "verified" | "invalid"
  ) => {
    setBusyId(certificateId);
    try {
      const res = await adminUpdateCertificateStatus({
        certificateId,
        status,
        message:
          status === "verified"
            ? "Approved by EduProff Administrator"
            : "Flagged as invalid by EduProff Administrator",
      });
      if (!res.ok) {
        toast({
          title: "Moderation failed",
          description: res.error,
          variant: "destructive",
        });
        return;
      }
      toast({
        title: status === "verified" ? "Certificate Verified" : "Certificate Flagged",
        description: `Updated certificate ${certificateId.slice(0, 12)}`,
      });
      await refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleRoleRequest = async (
    requestId: string,
    decision: "approved" | "rejected"
  ) => {
    setBusyId(requestId);
    try {
      const res = await adminReviewRoleRequest({
        requestId,
        decision,
      });
      if (!res.ok) {
        toast({
          title: "Action failed",
          description: res.error,
          variant: "destructive",
        });
        return;
      }
      toast({
        title: decision === "approved" ? "Role Request Approved" : "Role Request Rejected",
      });
      await refresh();
    } finally {
      setBusyId(null);
    }
  };

  const kpis = [
    {
      label: "Total Users",
      value: totalUsers,
      sub: `${snapshot.users.filter((u) => u.role === "recruiter").length} recruiters · ${snapshot.users.filter((u) => u.role === "institution").length} institutions`,
      icon: Users,
      color: "bg-primary/10 text-primary",
    },
    {
      label: "Uploaded Certs",
      value: totalCerts,
      sub: `${snapshot.issuedCertificates.length} registry records`,
      icon: FileCheck2,
      color: "bg-primary/10 text-primary",
    },
    {
      label: "Verified Genuine",
      value: verifiedCerts,
      sub: "Approved authentic credentials",
      icon: Award,
      color: "bg-success/10 text-success",
    },
    {
      label: "Pending / Flagged",
      value: flaggedOrPending,
      sub: "Requires review or rejected",
      icon: ShieldAlert,
      color: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    },
  ];

  return (
    <div className="space-y-8">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        {kpis.map((kpi, idx) => (
          <MotionReveal key={kpi.label} variant="up" delay={idx * 60}>
            <div className="h-full bg-card rounded-3xl p-5 sm:p-6 shadow-soft border border-border/50">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  {kpi.label}
                </span>
                <div className={`w-10 h-10 rounded-2xl flex items-center justify-center ${kpi.color}`}>
                  <kpi.icon className="w-5 h-5" />
                </div>
              </div>
              <div className="text-3xl font-bold text-foreground">
                <AnimatedCounter value={kpi.value} duration={700} />
              </div>
              <p className="text-xs text-muted-foreground mt-1">{kpi.sub}</p>
            </div>
          </MotionReveal>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Pending Moderation Queue */}
        <MotionReveal variant="up" delay={120}>
          <div className="bg-card rounded-3xl p-6 shadow-soft border border-border/50 h-full flex flex-col">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="font-display text-lg font-semibold text-foreground flex items-center gap-2">
                  <Clock className="w-5 h-5 text-amber-500" />
                  Pending Certificate Queue
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Quickly verify or flag uploaded credentials awaiting review
                </p>
              </div>
              <Button variant="ghost" size="sm" className="rounded-full text-xs" asChild>
                <Link to="/admin/certificates">
                  View All <ArrowRight className="w-3.5 h-3.5 ml-1" />
                </Link>
              </Button>
            </div>

            {pendingCerts.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-10 text-center text-muted-foreground">
                <CheckCircle2 className="w-10 h-10 text-success mb-2 opacity-80" />
                <p className="text-sm font-medium text-foreground">All caught up!</p>
                <p className="text-xs">No pending certificates require immediate moderation.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {pendingCerts.map((cert) => (
                  <div
                    key={cert.id}
                    className="rounded-2xl border border-border/60 bg-secondary/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-sm text-foreground truncate">{cert.title}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {cert.student_name} · {cert.issuer}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 rounded-full text-xs text-success border-success/30 hover:bg-success/10"
                        disabled={busyId === cert.id}
                        onClick={() => void handleQuickModeration(cert.id, "verified")}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                        Verify
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 rounded-full text-xs text-destructive border-destructive/30 hover:bg-destructive/10"
                        disabled={busyId === cert.id}
                        onClick={() => void handleQuickModeration(cert.id, "invalid")}
                      >
                        <XCircle className="w-3.5 h-3.5 mr-1" />
                        Flag
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </MotionReveal>

        {/* Recent Admin Activity & Role Requests */}
        <MotionReveal variant="up" delay={180}>
          <div className="bg-card rounded-3xl p-6 shadow-soft border border-border/50 h-full flex flex-col space-y-6">
            {pendingRequests.length > 0 && (
              <div>
                <h2 className="font-display text-lg font-semibold text-foreground mb-3">
                  Pending Role Requests
                </h2>
                <div className="space-y-2.5">
                  {pendingRequests.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-2xl border border-border/60 bg-secondary/25 p-3.5 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-medium text-foreground">
                          {req.organization_name}
                        </p>
                        <p className="text-xs text-muted-foreground capitalize">
                          Requested: {req.requested_role}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 rounded-full text-xs text-success border-success/30"
                          disabled={busyId === req.id}
                          onClick={() => void handleRoleRequest(req.id, "approved")}
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 rounded-full text-xs text-destructive border-destructive/30"
                          disabled={busyId === req.id}
                          onClick={() => void handleRoleRequest(req.id, "rejected")}
                        >
                          Reject
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex-1 flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-foreground flex items-center gap-2">
                    <Activity className="w-5 h-5 text-primary" />
                    Recent Admin Audit Trail
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Latest administrative actions across the platform
                  </p>
                </div>
                <Button variant="ghost" size="sm" className="rounded-full text-xs" asChild>
                  <Link to="/admin/logs">
                    All Logs <ArrowRight className="w-3.5 h-3.5 ml-1" />
                  </Link>
                </Button>
              </div>

              {recentAudit.length === 0 ? (
                <p className="text-sm text-muted-foreground py-8 text-center">
                  No administrative audit events recorded yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {recentAudit.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-2xl border border-border/50 px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Badge variant="secondary" className="rounded-full text-[11px] font-mono">
                            {entry.action}
                          </Badge>
                          {entry.target_type && (
                            <span className="text-xs text-muted-foreground">
                              {entry.target_type}
                            </span>
                          )}
                        </div>
                        {entry.target_id && (
                          <p className="text-xs text-muted-foreground truncate mt-1 font-mono">
                            Target: {entry.target_id}
                          </p>
                        )}
                      </div>
                      <span className="text-[11px] text-muted-foreground flex-shrink-0">
                        {new Date(entry.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </MotionReveal>
      </div>
    </div>
  );
};

export default AdminOverview;
