import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { MotionReveal } from "@/components/ui/motion";
import { useToast } from "@/hooks/use-toast";
import {
  adminRevokeIssuedCertificate,
  adminUpdateCertificateStatus,
  type AdminCertificateRecord,
} from "@/services/adminService";
import {
  isSafeSignedHttpsUrl,
  resolveCertificateFileUrl,
  type ResolvedCertificateFile,
} from "@/services/recruiterTalentService";
import { useAdminPortal } from "./AdminContext";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  Loader2,
  Search,
  ShieldAlert,
  Trash2,
  XCircle,
} from "lucide-react";

type CertFilter = "all" | "pending" | "verified" | "flagged";
type CertTab = "uploads" | "issued";

const AdminCertificates = () => {
  const { snapshot, refresh } = useAdminPortal();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<CertTab>("uploads");
  const [filter, setFilter] = useState<CertFilter>("all");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const [inspected, setInspected] = useState<AdminCertificateRecord | null>(null);
  const [resolvedFile, setResolvedFile] = useState<ResolvedCertificateFile>({
    url: null,
    kind: "none",
  });
  const [loadingFile, setLoadingFile] = useState(false);

  const [flagTarget, setFlagTarget] = useState<AdminCertificateRecord | null>(null);
  const [flagReason, setFlagReason] = useState("");

  const [revokeId, setRevokeId] = useState<string | null>(null);

  const filteredUploads = snapshot.certificates.filter((cert) => {
    const status = cert.verification_status.toLowerCase();
    if (filter === "pending" && status !== "pending") return false;
    if (filter === "verified" && status !== "verified") return false;
    if (filter === "flagged" && status !== "failed" && status !== "invalid" && status !== "revoked") {
      return false;
    }

    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        cert.title.toLowerCase().includes(q) ||
        cert.issuer.toLowerCase().includes(q) ||
        cert.student_name.toLowerCase().includes(q) ||
        cert.id.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filteredIssued = snapshot.issuedCertificates.filter((cert) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      cert.certificate_id.toLowerCase().includes(q) ||
      cert.student_name.toLowerCase().includes(q) ||
      cert.course_name.toLowerCase().includes(q)
    );
  });

  const openInspect = async (cert: AdminCertificateRecord) => {
    setInspected(cert);
    setResolvedFile({ url: null, kind: "none" });
    if (!cert.certificate_url) return;
    setLoadingFile(true);
    try {
      const res = await resolveCertificateFileUrl(cert.certificate_url);
      setResolvedFile(res);
    } finally {
      setLoadingFile(false);
    }
  };

  const handleStatusUpdate = async (
    cert: AdminCertificateRecord,
    status: "pending" | "verified" | "failed" | "invalid",
    message?: string
  ) => {
    setBusyId(cert.id);
    try {
      const res = await adminUpdateCertificateStatus({
        certificateId: cert.id,
        status,
        message,
      });
      if (!res.ok) {
        toast({
          title: "Update failed",
          description: res.error,
          variant: "destructive",
        });
        return;
      }
      toast({
        title: "Certificate status updated",
        description: `${cert.title} marked as ${status}.`,
      });
      await refresh();
    } finally {
      setBusyId(null);
    }
  };

  const confirmFlag = async () => {
    if (!flagTarget) return;
    await handleStatusUpdate(
      flagTarget,
      "invalid",
      flagReason.trim() || "Flagged as invalid by administrator"
    );
    setFlagTarget(null);
    setFlagReason("");
  };

  const confirmRevokeIssued = async () => {
    if (!revokeId) return;
    setBusyId(revokeId);
    try {
      const res = await adminRevokeIssuedCertificate({
        certificateId: revokeId,
      });
      if (!res.ok) {
        toast({
          title: "Revoke failed",
          description: res.error,
          variant: "destructive",
        });
        return;
      }
      toast({
        title: "Issued Certificate Revoked",
        description: `${revokeId} has been removed from the registry.`,
      });
      await refresh();
    } finally {
      setBusyId(null);
      setRevokeId(null);
    }
  };

  const renderStatusBadge = (status: string) => {
    const s = status.toLowerCase();
    if (s === "verified") {
      return (
        <Badge className="bg-success/10 text-success border-success/25 rounded-full">
          <CheckCircle2 className="w-3 h-3 mr-1" />
          Verified
        </Badge>
      );
    }
    if (s === "pending") {
      return (
        <Badge className="bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25 rounded-full">
          <Clock className="w-3 h-3 mr-1" />
          Pending
        </Badge>
      );
    }
    return (
      <Badge className="bg-destructive/10 text-destructive border-destructive/25 rounded-full">
        <XCircle className="w-3 h-3 mr-1" />
        {status}
      </Badge>
    );
  };

  return (
    <div className="space-y-6">
      <MotionReveal variant="up">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant={activeTab === "uploads" ? "default" : "outline"}
              size="sm"
              className="rounded-full"
              onClick={() => setActiveTab("uploads")}
            >
              <FileCheck2 className="w-4 h-4 mr-1.5" />
              Uploaded Certificates ({snapshot.certificates.length})
            </Button>
            <Button
              type="button"
              variant={activeTab === "issued" ? "default" : "outline"}
              size="sm"
              className="rounded-full"
              onClick={() => setActiveTab("issued")}
            >
              <FileText className="w-4 h-4 mr-1.5" />
              Issued Registry ({snapshot.issuedCertificates.length})
            </Button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, student, issuer, ID..."
              className="pl-9 rounded-full"
            />
          </div>
        </div>
      </MotionReveal>

      {activeTab === "uploads" ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: "all", label: "All" },
                { key: "pending", label: "Pending Review" },
                { key: "verified", label: "Verified" },
                { key: "flagged", label: "Failed / Invalid" },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors ${
                  filter === item.key
                    ? "bg-primary/15 text-primary border border-primary/30"
                    : "bg-card text-muted-foreground border border-border/60 hover:text-foreground"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <MotionReveal variant="up" delay={60}>
            <div className="bg-card rounded-3xl shadow-soft border border-border/50 overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Certificate</TableHead>
                    <TableHead>Student</TableHead>
                    <TableHead>Issuer</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredUploads.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-12 text-muted-foreground">
                        No certificates match the current filter.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredUploads.map((cert) => (
                      <TableRow key={cert.id}>
                        <TableCell>
                          <div className="font-medium text-foreground">{cert.title}</div>
                          <div className="text-xs text-muted-foreground font-mono">
                            {cert.id.slice(0, 14)}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm">{cert.student_name}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{cert.issuer}</TableCell>
                        <TableCell>{renderStatusBadge(cert.verification_status)}</TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 px-2.5 rounded-full text-xs"
                              onClick={() => void openInspect(cert)}
                            >
                              <Eye className="w-3.5 h-3.5 mr-1" />
                              Inspect
                            </Button>
                            {cert.verification_status !== "verified" && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 px-2.5 rounded-full text-xs text-success border-success/30 hover:bg-success/10"
                                disabled={busyId === cert.id}
                                onClick={() =>
                                  void handleStatusUpdate(
                                    cert,
                                    "verified",
                                    "Approved as genuine by EduProff Administrator"
                                  )
                                }
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                                Verify
                              </Button>
                            )}
                            {cert.verification_status !== "invalid" &&
                              cert.verification_status !== "failed" && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 px-2.5 rounded-full text-xs text-destructive border-destructive/30 hover:bg-destructive/10"
                                  disabled={busyId === cert.id}
                                  onClick={() => {
                                    setFlagTarget(cert);
                                    setFlagReason("");
                                  }}
                                >
                                  <ShieldAlert className="w-3.5 h-3.5 mr-1" />
                                  Flag
                                </Button>
                              )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </MotionReveal>
        </>
      ) : (
        <MotionReveal variant="up" delay={60}>
          <div className="bg-card rounded-3xl shadow-soft border border-border/50 overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Certificate ID</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Course</TableHead>
                  <TableHead>Issue Date</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredIssued.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-12 text-muted-foreground">
                      No issued certificates found.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredIssued.map((cert) => (
                    <TableRow key={cert.certificate_id}>
                      <TableCell>
                        <code className="px-2 py-0.5 bg-primary/10 text-primary rounded text-xs font-mono">
                          {cert.certificate_id}
                        </code>
                      </TableCell>
                      <TableCell className="font-medium">{cert.student_name}</TableCell>
                      <TableCell>{cert.course_name}</TableCell>
                      <TableCell>{new Date(cert.issue_date).toLocaleDateString()}</TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 px-3 rounded-full text-xs text-destructive border-destructive/30 hover:bg-destructive/10"
                          disabled={busyId === cert.certificate_id}
                          onClick={() => setRevokeId(cert.certificate_id)}
                        >
                          <Trash2 className="w-3.5 h-3.5 mr-1" />
                          Revoke
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </MotionReveal>
      )}

      {/* Inspect Modal */}
      <Dialog open={Boolean(inspected)} onOpenChange={(open) => !open && setInspected(null)}>
        <DialogContent className="max-w-xl rounded-3xl">
          <DialogHeader>
            <DialogTitle>{inspected?.title}</DialogTitle>
            <DialogDescription>
              Uploaded by {inspected?.student_name} · {inspected?.issuer}
            </DialogDescription>
          </DialogHeader>
          {inspected && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-secondary/40 p-3.5 text-xs">
                <div>
                  <span className="text-muted-foreground">Status: </span>
                  {renderStatusBadge(inspected.verification_status)}
                </div>
                <span className="text-muted-foreground font-mono">{inspected.id}</span>
              </div>

              {inspected.verification_message && (
                <div className="rounded-2xl border border-border/60 p-3.5 text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">Verification Message: </span>
                  {inspected.verification_message}
                </div>
              )}

              {loadingFile ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin text-primary" />
                </div>
              ) : isSafeSignedHttpsUrl(resolvedFile.url) && resolvedFile.url ? (
                <div className="space-y-2">
                  {resolvedFile.kind === "image" ? (
                    <img
                      src={resolvedFile.url}
                      alt={inspected.title}
                      className="w-full max-h-72 object-contain rounded-2xl border border-border/60 bg-secondary/20"
                    />
                  ) : (
                    <a
                      href={resolvedFile.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 text-sm text-primary hover:underline"
                    >
                      <ExternalLink className="w-4 h-4" />
                      Open Uploaded Document
                    </a>
                  )}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground italic">
                  No uploaded file preview attached to this record.
                </p>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" className="rounded-full" onClick={() => setInspected(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Flag Invalid Modal */}
      <Dialog open={Boolean(flagTarget)} onOpenChange={(open) => !open && setFlagTarget(null)}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle>Flag Certificate as Invalid</DialogTitle>
            <DialogDescription>
              Provide a reason for flagging "{flagTarget?.title}". This will appear on the student and recruiter views.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={flagReason}
            onChange={(e) => setFlagReason(e.target.value)}
            placeholder="e.g. Institutional record mismatch or tampered seal..."
            rows={3}
          />
          <DialogFooter>
            <Button variant="outline" className="rounded-full" onClick={() => setFlagTarget(null)}>
              Cancel
            </Button>
            <Button variant="destructive" className="rounded-full" onClick={() => void confirmFlag()}>
              Flag Invalid
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Revoke Issued Certificate Confirmation */}
      <AlertDialog open={Boolean(revokeId)} onOpenChange={(open) => !open && setRevokeId(null)}>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke Issued Certificate?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove <span className="font-mono font-semibold">{revokeId}</span> from the verified issuance registry. Public verification checks for this ID will no longer pass.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void confirmRevokeIssued()}
              className="rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Revoke Certificate
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AdminCertificates;
