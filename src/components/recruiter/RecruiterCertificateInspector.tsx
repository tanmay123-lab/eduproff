import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  isSafeSignedHttpsUrl,
  resolveCertificateFileUrl,
  type ResolvedCertificateFile,
  type StudentCandidate,
  type UploadedCertificate,
} from "@/services/recruiterTalentService";
import { verifyCertificateById, type VerificationOutcomeStatus } from "@/services/certificateVerificationService";
import { useAuth } from "@/hooks/useAuth";
import { AuthenticityBadge } from "./AuthenticityBadge";
import {
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Loader2,
  Mail,
  Search,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";

interface RecruiterCertificateInspectorProps {
  student: StudentCandidate | null;
  certificate: UploadedCertificate | null;
  onClose: () => void;
  onSelectCertificate?: (cert: UploadedCertificate) => void;
}

export function RecruiterCertificateInspector({
  student,
  certificate,
  onClose,
  onSelectCertificate,
}: RecruiterCertificateInspectorProps) {
  const { user } = useAuth();
  const [resolvedFile, setResolvedFile] = useState<ResolvedCertificateFile>({
    url: null,
    kind: "none",
  });
  const [loadingFile, setLoadingFile] = useState(false);

  const [verifyCode, setVerifyCode] = useState("");
  const [checkingCode, setCheckingCode] = useState(false);
  const [liveCheckResult, setLiveCheckResult] = useState<{
    status: VerificationOutcomeStatus;
    message: string;
    studentName?: string;
    courseName?: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    setLiveCheckResult(null);

    if (!certificate) {
      setResolvedFile({ url: null, kind: "none" });
      setVerifyCode("");
      return;
    }

    setVerifyCode(certificate.hasInstitutionalCode ? certificate.certificateId : "");

    if (!certificate.certificateUrl) {
      setResolvedFile({ url: null, kind: "none" });
      setLoadingFile(false);
      return;
    }

    setLoadingFile(true);
    resolveCertificateFileUrl(certificate.certificateUrl)
      .then((res) => {
        if (active) setResolvedFile(res);
      })
      .finally(() => {
        if (active) setLoadingFile(false);
      });

    return () => {
      active = false;
    };
  }, [certificate]);

  const handleLiveVerify = async () => {
    if (!verifyCode.trim()) return;
    setCheckingCode(true);
    setLiveCheckResult(null);
    try {
      const res = await verifyCertificateById(verifyCode.trim(), {
        requireAuthenticated: true,
      });
      setLiveCheckResult({
        status: res.status,
        message: res.message,
        studentName: res.student_name,
        courseName: res.course_name,
      });
    } finally {
      setCheckingCode(false);
    }
  };

  if (!student || !certificate) return null;

  const isGenuine = certificate.authenticity === "genuine";
  const isNotGenuine = certificate.authenticity === "not_genuine";

  const formattedIssueDate = (() => {
    try {
      const d = new Date(certificate.issueDate);
      return Number.isNaN(d.getTime()) ? certificate.issueDate : d.toLocaleDateString();
    } catch {
      return certificate.issueDate;
    }
  })();

  return (
    <Dialog open={Boolean(student && certificate)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl p-6 sm:p-8">
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl gradient-hero text-primary-foreground flex items-center justify-center font-bold text-sm">
                {student.avatarInitials}
              </div>
              <div>
                <DialogTitle className="text-xl font-bold text-foreground">
                  {student.name}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  {student.email ? `${student.email} • ` : ""}
                  {student.certificates.length} uploaded certificate
                  {student.certificates.length !== 1 ? "s" : ""}
                </DialogDescription>
              </div>
            </div>
            <AuthenticityBadge status={certificate.authenticity} size="md" />
          </div>
        </DialogHeader>

        {/* Certificate Switcher if student uploaded multiple */}
        {student.certificates.length > 1 && onSelectCertificate && (
          <div className="flex flex-wrap gap-2 pt-1">
            {student.certificates.map((cert) => {
              const selected = cert.id === certificate.id;
              return (
                <button
                  key={cert.id}
                  type="button"
                  onClick={() => onSelectCertificate(cert)}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                    selected
                      ? "bg-primary/10 text-primary border-primary/40 shadow-2xs"
                      : "bg-secondary/60 text-muted-foreground border-border/60 hover:text-foreground"
                  }`}
                >
                  <span className="truncate max-w-[180px]">{cert.title}</span>
                  <AuthenticityBadge status={cert.authenticity} />
                </button>
              );
            })}
          </div>
        )}

        {/* Prominent Authenticity Verdict Banner */}
        <div
          className={`rounded-2xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isGenuine
              ? "bg-success/10 border-success/30"
              : isNotGenuine
              ? "bg-destructive/10 border-destructive/30"
              : "bg-warning/10 border-warning/30"
          }`}
        >
          <div className="flex items-start gap-3">
            {isGenuine ? (
              <ShieldCheck className="w-6 h-6 text-success flex-shrink-0 mt-0.5" />
            ) : isNotGenuine ? (
              <ShieldAlert className="w-6 h-6 text-destructive flex-shrink-0 mt-0.5" />
            ) : (
              <Clock className="w-6 h-6 text-warning flex-shrink-0 mt-0.5" />
            )}
            <div>
              <p
                className={`text-sm font-bold ${
                  isGenuine
                    ? "text-success"
                    : isNotGenuine
                    ? "text-destructive"
                    : "text-warning"
                }`}
              >
                {isGenuine
                  ? "GENUINE — Verified Authentic Certificate"
                  : isNotGenuine
                  ? "NOT GENUINE — Failed Authenticity Verification"
                  : "PENDING — Verification In Progress"}
              </p>
              <p className="text-xs text-foreground/80 mt-0.5">
                {certificate.verificationMessage}
              </p>
            </div>
          </div>

          <div className="flex-shrink-0 text-left sm:text-right">
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground block font-semibold">
              Authenticity Score
            </span>
            <span
              className={`font-display text-2xl font-bold ${
                isGenuine
                  ? "text-success"
                  : isNotGenuine
                  ? "text-destructive"
                  : "text-warning"
              }`}
            >
              {certificate.trustScore}%
            </span>
          </div>
        </div>

        {/* Two-column body: Uploaded Certificate Preview + Audit Details */}
        <div className="grid md:grid-cols-2 gap-6 items-start">
          {/* Left: Uploaded Certificate Preview */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-display text-sm font-semibold text-foreground flex items-center gap-2">
                <FileText className="w-4 h-4 text-primary" />
                Uploaded Certificate Document
              </h4>
              {isSafeSignedHttpsUrl(resolvedFile.url) && resolvedFile.url && (
                <a
                  href={resolvedFile.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  Open File
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            {loadingFile ? (
              <div className="h-72 rounded-2xl border border-border/60 bg-secondary/30 flex flex-col items-center justify-center gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
                <p className="text-xs text-muted-foreground">Loading uploaded certificate...</p>
              </div>
            ) : isSafeSignedHttpsUrl(resolvedFile.url) && resolvedFile.url && resolvedFile.kind === "image" ? (
              <div className="rounded-2xl border border-border/60 overflow-hidden bg-muted/20">
                <img
                  src={resolvedFile.url}
                  alt={`${student.name} - ${certificate.title}`}
                  className="w-full max-h-80 object-contain bg-background"
                />
              </div>
            ) : isSafeSignedHttpsUrl(resolvedFile.url) && resolvedFile.url && resolvedFile.kind === "pdf" ? (
              <div className="rounded-2xl border border-border/60 overflow-hidden bg-muted/20">
                <iframe
                  src={resolvedFile.url}
                  sandbox="allow-same-origin"
                  referrerPolicy="no-referrer"
                  title={`${student.name} - ${certificate.title}`}
                  className="w-full h-72 bg-background"
                />
              </div>
            ) : (
              /* Structured Document Sheet when no binary image/PDF file URL is attached */
              <div className="rounded-2xl border-2 border-dashed border-border/70 bg-gradient-to-br from-card via-secondary/20 to-card p-6 relative overflow-hidden space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                    <Award className="w-5 h-5" />
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider border ${
                      isGenuine
                        ? "border-success/40 bg-success/10 text-success"
                        : isNotGenuine
                        ? "border-destructive/40 bg-destructive/10 text-destructive"
                        : "border-warning/40 bg-warning/10 text-warning"
                    }`}
                  >
                    {isGenuine ? "STAMP: GENUINE" : isNotGenuine ? "STAMP: NOT GENUINE" : "STAMP: PENDING"}
                  </span>
                </div>

                <div className="space-y-1">
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                    Certificate of Achievement
                  </p>
                  <p className="text-base font-display font-bold text-foreground">
                    {certificate.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Awarded to <span className="font-semibold text-foreground">{student.name}</span>
                  </p>
                </div>

                <div className="pt-3 border-t border-border/50 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-muted-foreground block text-[11px]">Issued By</span>
                    <span className="font-medium text-foreground">{certificate.issuer}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[11px]">Certificate ID</span>
                    <span className="font-mono font-semibold text-primary">{certificate.certificateId}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[11px]">Issue Date</span>
                    <span className="font-medium text-foreground">{formattedIssueDate}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[11px]">File Preview</span>
                    <span className="text-muted-foreground">
                      {certificate.certificateUrl ? "Protected storage link" : "Metadata record"}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right: Metadata, Authenticity Checks & Quick Re-Verify */}
          <div className="space-y-4">
            <div className="bg-secondary/40 rounded-2xl p-4 border border-border/50 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-foreground text-sm">{certificate.title}</span>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground">
                <Building2 className="w-3.5 h-3.5 flex-shrink-0" />
                <span>{certificate.issuer}</span>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground">
                <Calendar className="w-3.5 h-3.5 flex-shrink-0" />
                <span>Issued: {formattedIssueDate}</span>
              </div>
              <div className="pt-1">
                <span className="inline-block font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-primary/10 text-primary font-semibold">
                  ID: {certificate.certificateId}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="font-display text-sm font-semibold text-foreground flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-primary" />
                Authenticity Checks
              </h4>
              <div className="space-y-2">
                {certificate.checks.map((check, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-xl bg-muted/40 border border-border/50 text-xs flex items-center gap-2 text-foreground"
                  >
                    {check.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-success flex-shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-destructive flex-shrink-0" />
                    )}
                    <span>{check.label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Live Institutional Registry Check */}
            <div className="rounded-2xl border border-border/60 p-3.5 space-y-2.5 bg-card">
              <p className="text-xs font-semibold text-foreground">
                Run Live Institutional ID Verification
              </p>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value)}
                    placeholder="Enter Certificate ID..."
                    className="pl-8 h-9 text-xs"
                  />
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleLiveVerify}
                  disabled={checkingCode || !verifyCode.trim()}
                  className="rounded-full h-9 text-xs"
                >
                  {checkingCode ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Check ID"}
                </Button>
              </div>
              {liveCheckResult && (
                <div
                  className={`text-xs p-2.5 rounded-xl border ${
                    liveCheckResult.status === "verified"
                      ? "bg-success/10 border-success/30 text-success"
                      : "bg-destructive/10 border-destructive/30 text-destructive"
                  }`}
                >
                  <p className="font-semibold">
                    {liveCheckResult.status === "verified"
                      ? "Genuine — Confirmed in Registry"
                      : liveCheckResult.status === "not_found"
                      ? "Not Genuine — Not Found in Registry"
                      : "Verification Service Unavailable"}
                  </p>
                  <p className="text-foreground/80 mt-0.5">{liveCheckResult.message}</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 pt-2 border-t border-border/40">
          <Button variant="outline" className="rounded-full" onClick={onClose}>
            Close
          </Button>
          {student.email && (
            <Button variant="hero" className="rounded-full" asChild>
              <a
                href={`mailto:${student.email}?subject=EduProff Credential Inquiry - ${encodeURIComponent(
                  certificate.title
                )}`}
              >
                <Mail className="w-4 h-4 mr-2" />
                Contact Student
              </a>
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
