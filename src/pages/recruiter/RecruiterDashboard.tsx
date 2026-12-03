import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { Layout } from "@/components/layout/Layout";
import { AmbientBackground, MotionReveal, PageTransition } from "@/components/ui/motion";
import { useAuth } from "@/hooks/useAuth";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { verifyCertificateById } from "@/services/certificateVerificationService";
import {
  BookmarkCheck,
  CheckCircle2,
  FileSearch,
  LayoutGrid,
  Loader2,
  Search,
  ShieldAlert,
  ShieldCheck,
  Table2,
  Users,
} from "lucide-react";

const recruiterTabs = [
  { title: "Students & Certificates", url: "/recruiter", icon: LayoutGrid, end: true },
  { title: "Authenticity Ledger", url: "/recruiter/students", icon: Table2, end: false },
  { title: "Shortlisted Talent", url: "/recruiter/shortlist", icon: BookmarkCheck, end: false },
];

const RecruiterDashboard = () => {
  const { user } = useAuth();
  const userName = user?.email?.split("@")[0] || "Recruiter";

  const [quickId, setQuickId] = useState("");
  const [checking, setChecking] = useState(false);
  const [quickResult, setQuickResult] = useState<{
    status: "verified" | "not_found" | "unavailable";
    message: string;
    studentName?: string;
    courseName?: string;
  } | null>(null);

  const handleQuickVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickId.trim()) return;
    setChecking(true);
    setQuickResult(null);
    try {
      const res = await verifyCertificateById(quickId.trim(), {
        isLocalUser: user?.id?.startsWith("usr_"),
        recruiterId: user?.id,
      });
      setQuickResult({
        status: res.status,
        message: res.message,
        studentName: res.student_name,
        courseName: res.course_name,
      });
    } finally {
      setChecking(false);
    }
  };

  return (
    <Layout disablePageTransition>
      {/* Hero Banner matching clean EduProff Dashboard Layout */}
      <section className="relative py-12 md:py-14 bg-gradient-to-b from-secondary/50 to-background border-b border-border/40 overflow-hidden">
        <AmbientBackground />
        <div className="container relative z-10 mx-auto px-4 sm:px-6">
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-8">
            <MotionReveal variant="right" className="max-w-2xl">
              <div className="flex flex-wrap items-center gap-2.5 mb-4">
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 text-primary text-xs font-semibold">
                  <Users className="w-3.5 h-3.5" />
                  Recruiter Dashboard
                </div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-success/10 text-success text-xs font-medium">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Authenticity Screening Active
                </div>
              </div>

              <h1 className="font-display text-3xl md:text-4xl font-bold text-foreground mb-3">
                Hello, {userName}! 👋
              </h1>
              <p className="text-base md:text-lg text-muted-foreground leading-relaxed">
                View every student, inspect their uploaded certificates, and check authenticity — genuine or not — at a glance.
              </p>

              {/* Horizontal Sub-Navigation Pills (replaces sidebar) */}
              <div className="flex flex-wrap items-center gap-2 mt-6">
                {recruiterTabs.map((tab) => (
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
                  </NavLink>
                ))}
              </div>
            </MotionReveal>

            {/* Right-side Quick Authenticity Check Card */}
            <MotionReveal variant="left" delay={100} className="w-full lg:w-[380px] flex-shrink-0">
              <div className="bg-card rounded-3xl p-5 shadow-soft border border-border/60 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-semibold text-foreground flex items-center gap-2">
                    <FileSearch className="w-4 h-4 text-primary" />
                    Quick Certificate Check
                  </h2>
                  <span className="text-[11px] text-muted-foreground">Instant ID lookup</span>
                </div>

                <form onSubmit={handleQuickVerify} className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                    <Input
                      value={quickId}
                      onChange={(e) => setQuickId(e.target.value)}
                      placeholder="e.g. EDU-2025-001"
                      className="pl-8 h-9 text-xs"
                    />
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    variant="hero"
                    disabled={checking || !quickId.trim()}
                    className="rounded-full h-9 px-4 text-xs"
                  >
                    {checking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Verify"}
                  </Button>
                </form>

                {quickResult ? (
                  <div
                    className={`rounded-2xl p-3 text-xs border ${
                      quickResult.status === "verified"
                        ? "bg-success/10 border-success/25 text-success"
                        : "bg-destructive/10 border-destructive/25 text-destructive"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-semibold">
                      {quickResult.status === "verified" ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                          <span>Genuine Certificate</span>
                        </>
                      ) : (
                        <>
                          <ShieldAlert className="w-4 h-4 flex-shrink-0" />
                          <span>
                            {quickResult.status === "not_found"
                              ? "Not Genuine / Not Found"
                              : "Service Unavailable"}
                          </span>
                        </>
                      )}
                    </div>
                    {quickResult.studentName && (
                      <p className="text-foreground font-medium mt-1">
                        Student: {quickResult.studentName}
                      </p>
                    )}
                    {quickResult.courseName && (
                      <p className="text-foreground/80">{quickResult.courseName}</p>
                    )}
                    <p className="text-muted-foreground mt-0.5">{quickResult.message}</p>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-secondary/50 p-3 text-xs text-muted-foreground">
                    Enter any Certificate ID to check if a candidate’s credential is{" "}
                    <span className="font-semibold text-foreground">Genuine</span> or{" "}
                    <span className="font-semibold text-foreground">Not Genuine</span>.
                  </div>
                )}
              </div>
            </MotionReveal>
          </div>
        </div>
      </section>

      {/* Main Full-Width Content */}
      <main className="container mx-auto px-4 sm:px-6 py-8 pb-20">
        <PageTransition>
          <Outlet />
        </PageTransition>
      </main>
    </Layout>
  );
};

export default RecruiterDashboard;
