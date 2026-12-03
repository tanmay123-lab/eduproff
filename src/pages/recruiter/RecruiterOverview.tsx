import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  fetchRecruiterTalentPool,
  getShortlistedIds,
  toggleShortlistId,
  type AuthenticityStatus,
  type StudentCandidate,
  type UploadedCertificate,
} from "@/services/recruiterTalentService";
import { AuthenticityBadge, StudentVerdictBadge } from "@/components/recruiter/AuthenticityBadge";
import { RecruiterCertificateInspector } from "@/components/recruiter/RecruiterCertificateInspector";
import { toast } from "sonner";
import { AnimatedCounter, MotionReveal } from "@/components/ui/motion";
import {
  Award,
  Bookmark,
  BookmarkCheck,
  Building2,
  Calendar,
  Clock,
  Eye,
  FileCheck2,
  FileText,
  Loader2,
  Mail,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";

type OverviewFilter = "all" | AuthenticityStatus | "shortlisted";

const RecruiterOverview = () => {
  const [students, setStudents] = useState<StudentCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [includeSamples, setIncludeSamples] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<OverviewFilter>("all");
  const [shortlistedIds, setShortlistedIds] = useState<string[]>([]);
  const [inspectedStudent, setInspectedStudent] = useState<StudentCandidate | null>(null);
  const [inspectedCert, setInspectedCert] = useState<UploadedCertificate | null>(null);

  useEffect(() => {
    void loadTalentPool(includeSamples);
    setShortlistedIds(getShortlistedIds());
  }, [includeSamples]);

  const loadTalentPool = async (withSamples: boolean) => {
    setLoading(true);
    try {
      const data = await fetchRecruiterTalentPool({
        includeSamplesWhenRealExists: withSamples,
      });
      setStudents(data);
    } catch (e) {
      console.error("Error loading student certificates:", e);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleShortlist = (id: string, name: string) => {
    const isNow = toggleShortlistId(id);
    setShortlistedIds(getShortlistedIds());
    if (isNow) {
      toast.success(`${name} added to shortlist`);
    } else {
      toast.info(`${name} removed from shortlist`);
    }
  };

  const openInspector = (student: StudentCandidate, cert: UploadedCertificate) => {
    setInspectedStudent(student);
    setInspectedCert(cert);
  };

  const allCertificates = students.flatMap((s) => s.certificates);
  const totalStudents = students.length;
  const totalCertificates = allCertificates.length;
  const genuineCertificatesCount = allCertificates.filter((c) => c.authenticity === "genuine").length;
  const notGenuineCertificatesCount = allCertificates.filter((c) => c.authenticity === "not_genuine").length;
  const pendingCertificatesCount = allCertificates.filter((c) => c.authenticity === "pending").length;
  const hasRealRecords = students.some((s) => !s.isSample);
  const showingOnlySamples = students.length > 0 && students.every((s) => s.isSample);

  const filteredStudents = students.filter((student) => {
    const isShortlisted = shortlistedIds.includes(student.id);

    if (activeFilter === "shortlisted" && !isShortlisted) return false;
    if (
      activeFilter === "genuine" ||
      activeFilter === "not_genuine" ||
      activeFilter === "pending"
    ) {
      const hasMatchingCert = student.certificates.some((c) => c.authenticity === activeFilter);
      if (!hasMatchingCert) return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = student.name.toLowerCase().includes(q);
      const matchEmail = student.email?.toLowerCase().includes(q) || false;
      const matchCert = student.certificates.some(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.issuer.toLowerCase().includes(q) ||
          c.certificateId.toLowerCase().includes(q)
      );
      return matchName || matchEmail || matchCert;
    }

    return true;
  });

  const formatDate = (raw: string) => {
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? raw : d.toLocaleDateString();
  };

  return (
    <div className="space-y-8">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        <MotionReveal variant="up" delay={0}>
          <div className="h-full bg-card rounded-3xl p-5 sm:p-6 shadow-soft border border-border/50">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Students
              </span>
              <div className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
            </div>
            <div className="text-3xl font-bold text-foreground">
              <AnimatedCounter value={totalStudents} duration={700} />
            </div>
            <p className="text-xs text-muted-foreground mt-1">With uploaded credentials</p>
          </div>
        </MotionReveal>

        <MotionReveal variant="up" delay={60}>
          <div className="h-full bg-card rounded-3xl p-5 sm:p-6 shadow-soft border border-border/50">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Uploaded Certs
              </span>
              <div className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                <FileText className="w-5 h-5" />
              </div>
            </div>
            <div className="text-3xl font-bold text-foreground">
              <AnimatedCounter value={totalCertificates} duration={700} />
            </div>
            <p className="text-xs text-muted-foreground mt-1">Submitted for verification</p>
          </div>
        </MotionReveal>

        <MotionReveal variant="up" delay={120}>
          <div className="h-full bg-card rounded-3xl p-5 sm:p-6 shadow-soft border border-success/30">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-success uppercase tracking-wider">
                Genuine
              </span>
              <div className="w-10 h-10 rounded-2xl bg-success/10 text-success flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
            </div>
            <div className="text-3xl font-bold text-success">
              <AnimatedCounter value={genuineCertificatesCount} duration={700} />
            </div>
            <p className="text-xs text-muted-foreground mt-1">Verified authentic certificates</p>
          </div>
        </MotionReveal>

        <MotionReveal variant="up" delay={180}>
          <div className="h-full bg-card rounded-3xl p-5 sm:p-6 shadow-soft border border-destructive/30">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-destructive uppercase tracking-wider">
                Not Genuine
              </span>
              <div className="w-10 h-10 rounded-2xl bg-destructive/10 text-destructive flex items-center justify-center">
                <ShieldAlert className="w-5 h-5" />
              </div>
            </div>
            <div className="text-3xl font-bold text-destructive">
              <AnimatedCounter value={notGenuineCertificatesCount} duration={700} />
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {pendingCertificatesCount > 0
                ? `${pendingCertificatesCount} pending check`
                : "Failed authenticity check"}
            </p>
          </div>
        </MotionReveal>
      </div>

      {/* Search & Authenticity Filters */}
      <div className="bg-card rounded-3xl p-5 sm:p-6 shadow-soft border border-border/50 space-y-4">
        <div className="flex flex-col lg:flex-row gap-4 justify-between items-stretch lg:items-center">
          <div className="relative flex-1 max-w-xl">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by student name, uploaded certificate, issuer, or ID..."
              className="pl-11 h-11 rounded-full border-border/60 bg-background/60"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveFilter("all")}
              className={`px-4 py-2 rounded-full text-xs font-semibold transition-all ${
                activeFilter === "all"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              All ({totalStudents})
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter("genuine")}
              className={`px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                activeFilter === "genuine"
                  ? "bg-success text-success-foreground shadow-sm"
                  : "bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Genuine ({genuineCertificatesCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter("not_genuine")}
              className={`px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                activeFilter === "not_genuine"
                  ? "bg-destructive text-destructive-foreground shadow-sm"
                  : "bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              Not Genuine ({notGenuineCertificatesCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter("pending")}
              className={`px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                activeFilter === "pending"
                  ? "bg-warning text-warning-foreground shadow-sm"
                  : "bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              Pending ({pendingCertificatesCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter("shortlisted")}
              className={`px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                activeFilter === "shortlisted"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              Shortlisted ({shortlistedIds.length})
            </button>
          </div>
        </div>

        {(showingOnlySamples || hasRealRecords) && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/40 text-xs text-muted-foreground">
            <span>
              {showingOnlySamples
                ? "Showing sample student submissions (live student uploads appear here automatically)."
                : "Showing live student certificate submissions."}
            </span>
            {hasRealRecords && (
              <button
                type="button"
                onClick={() => setIncludeSamples((prev) => !prev)}
                className="text-primary font-medium hover:underline"
              >
                {includeSamples ? "Hide sample records" : "Include sample records"}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Students + Uploaded Certificates Feed */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-foreground">
            Students & Uploaded Certificates
          </h2>
          <span className="text-xs text-muted-foreground font-medium">
            Showing {filteredStudents.length} student{filteredStudents.length !== 1 ? "s" : ""}
          </span>
        </div>

        {loading ? (
          <div className="bg-card rounded-3xl p-16 text-center border border-border/50 shadow-soft">
            <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">
              Loading students and certificate authenticity records...
            </p>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="bg-card rounded-3xl p-12 text-center border border-border/50 shadow-soft space-y-4">
            <div className="w-16 h-16 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto">
              <Users className="w-8 h-8" />
            </div>
            <h3 className="font-display text-lg font-semibold text-foreground">
              No matching students or certificates
            </h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Try clearing your search or selecting another authenticity filter.
            </p>
            <Button
              variant="outline"
              className="rounded-full"
              onClick={() => {
                setSearchQuery("");
                setActiveFilter("all");
              }}
            >
              Reset Filters
            </Button>
          </div>
        ) : (
          <div className="grid lg:grid-cols-2 gap-6">
            {filteredStudents.map((student) => {
              const isShortlisted = shortlistedIds.includes(student.id);
              const visibleCerts =
                activeFilter === "genuine" ||
                activeFilter === "not_genuine" ||
                activeFilter === "pending"
                  ? student.certificates.filter((c) => c.authenticity === activeFilter)
                  : student.certificates;

              return (
                <div
                  key={student.id}
                  className="bg-card rounded-3xl p-6 shadow-soft border border-border/60 flex flex-col justify-between gap-5"
                >
                  {/* Student Identity Header */}
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-12 h-12 rounded-2xl gradient-hero text-primary-foreground flex items-center justify-center font-bold text-base flex-shrink-0">
                          {student.avatarInitials}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display font-bold text-foreground text-lg truncate">
                              {student.name}
                            </h3>
                            <StudentVerdictBadge verdict={student.overallVerdict} />
                          </div>
                          {student.email ? (
                            <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5 truncate">
                              <Mail className="w-3 h-3 flex-shrink-0" />
                              {student.email}
                            </p>
                          ) : (
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {student.certificates.length} uploaded certificate
                              {student.certificates.length !== 1 ? "s" : ""}
                            </p>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleShortlist(student.id, student.name)}
                        aria-label={isShortlisted ? "Remove from shortlist" : "Shortlist student"}
                        className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 transition-all ${
                          isShortlisted
                            ? "bg-primary text-primary-foreground shadow-sm"
                            : "bg-muted text-muted-foreground hover:text-primary hover:bg-primary/10"
                        }`}
                        title={isShortlisted ? "Remove from shortlist" : "Save student"}
                      >
                        {isShortlisted ? (
                          <BookmarkCheck className="w-4 h-4" />
                        ) : (
                          <Bookmark className="w-4 h-4" />
                        )}
                      </button>
                    </div>

                    {/* Uploaded Certificates List for this Student */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-1">
                        <span>Uploaded Certificates ({visibleCerts.length})</span>
                        <span>Authenticity</span>
                      </div>

                      {visibleCerts.map((cert) => (
                        <div
                          key={cert.id}
                          className={`rounded-2xl p-3.5 border transition-colors ${
                            cert.authenticity === "not_genuine"
                              ? "bg-destructive/5 border-destructive/25"
                              : cert.authenticity === "genuine"
                              ? "bg-secondary/40 border-border/50"
                              : "bg-warning/5 border-warning/25"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-2.5 min-w-0">
                              <div
                                className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5 ${
                                  cert.authenticity === "genuine"
                                    ? "bg-success/10 text-success"
                                    : cert.authenticity === "not_genuine"
                                    ? "bg-destructive/10 text-destructive"
                                    : "bg-warning/10 text-warning"
                                }`}
                              >
                                <Award className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold text-sm text-foreground truncate">
                                  {cert.title}
                                </p>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground mt-0.5">
                                  <span className="inline-flex items-center gap-1">
                                    <Building2 className="w-3 h-3" />
                                    {cert.issuer}
                                  </span>
                                  <span className="inline-flex items-center gap-1">
                                    <Calendar className="w-3 h-3" />
                                    {formatDate(cert.issueDate)}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                              <AuthenticityBadge status={cert.authenticity} />
                              <span className="text-[11px] font-mono text-muted-foreground">
                                {cert.certificateId}
                              </span>
                            </div>
                          </div>

                          <div className="mt-3 pt-2.5 border-t border-border/40 flex items-center justify-between gap-2">
                            <p className="text-[11px] text-muted-foreground line-clamp-1">
                              {cert.verificationMessage}
                            </p>
                            <Button
                              size="sm"
                              variant="outline"
                              className="rounded-full h-7 px-3 text-xs flex-shrink-0"
                              onClick={() => openInspector(student, cert)}
                            >
                              <Eye className="w-3.5 h-3.5 mr-1" />
                              View Certificate
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="pt-3 border-t border-border/40 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="text-success font-medium">
                        {student.genuineCount} Genuine
                      </span>
                      <span>•</span>
                      <span
                        className={
                          student.notGenuineCount > 0
                            ? "text-destructive font-semibold"
                            : "text-muted-foreground"
                        }
                      >
                        {student.notGenuineCount} Not Genuine
                      </span>
                      {student.pendingCount > 0 && (
                        <>
                          <span>•</span>
                          <span className="text-warning font-medium">
                            {student.pendingCount} Pending
                          </span>
                        </>
                      )}
                    </div>

                    {visibleCerts[0] && (
                      <Button
                        variant="hero"
                        size="sm"
                        className="rounded-full text-xs"
                        onClick={() => openInspector(student, visibleCerts[0])}
                      >
                        <FileCheck2 className="w-3.5 h-3.5 mr-1.5" />
                        Inspect Document
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Certificate & Authenticity Inspector Modal */}
      <RecruiterCertificateInspector
        student={inspectedStudent}
        certificate={inspectedCert}
        onClose={() => {
          setInspectedStudent(null);
          setInspectedCert(null);
        }}
        onSelectCertificate={(cert) => setInspectedCert(cert)}
      />
    </div>
  );
};

export default RecruiterOverview;
