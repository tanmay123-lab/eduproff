import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  fetchRecruiterTalentPool,
  getShortlistedIds,
  toggleShortlistId,
  type AuthenticityStatus,
  type StudentCandidate,
  type UploadedCertificate,
} from "@/services/recruiterTalentService";
import { AuthenticityBadge } from "@/components/recruiter/AuthenticityBadge";
import { RecruiterCertificateInspector } from "@/components/recruiter/RecruiterCertificateInspector";
import { toast } from "sonner";
import { MotionReveal } from "@/components/ui/motion";
import {
  Bookmark,
  BookmarkCheck,
  Clock,
  Eye,
  FileCheck2,
  Loader2,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";

interface LedgerRow {
  student: StudentCandidate;
  certificate: UploadedCertificate;
}

const RecruiterStudents = () => {
  const [students, setStudents] = useState<StudentCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | AuthenticityStatus>("all");
  const [shortlistedIds, setShortlistedIds] = useState<string[]>([]);
  const [inspectedStudent, setInspectedStudent] = useState<StudentCandidate | null>(null);
  const [inspectedCert, setInspectedCert] = useState<UploadedCertificate | null>(null);

  useEffect(() => {
    void loadData();
    setShortlistedIds(getShortlistedIds());
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await fetchRecruiterTalentPool();
      setStudents(data);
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

  const allRows: LedgerRow[] = students.flatMap((student) =>
    student.certificates.map((certificate) => ({ student, certificate }))
  );

  const filteredRows = allRows.filter(({ student, certificate }) => {
    if (statusFilter !== "all" && certificate.authenticity !== statusFilter) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        student.name.toLowerCase().includes(q) ||
        certificate.title.toLowerCase().includes(q) ||
        certificate.issuer.toLowerCase().includes(q) ||
        certificate.certificateId.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const genuineCount = allRows.filter((r) => r.certificate.authenticity === "genuine").length;
  const notGenuineCount = allRows.filter((r) => r.certificate.authenticity === "not_genuine").length;
  const pendingCount = allRows.filter((r) => r.certificate.authenticity === "pending").length;

  return (
    <div className="space-y-6">
      <MotionReveal variant="up">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold uppercase tracking-wider mb-2">
              <FileCheck2 className="w-3.5 h-3.5" />
              Certificate Authenticity Ledger
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-foreground">
              Student Uploaded Certificates
            </h2>
            <p className="text-muted-foreground text-sm mt-1">
              Side-by-side ledger of student names, uploaded certificates, and authenticity results (Genuine or Not Genuine).
            </p>
          </div>
        </div>
      </MotionReveal>

      {/* Search & Filter Toolbar */}
      <div className="bg-card rounded-3xl p-5 shadow-soft border border-border/50 flex flex-col lg:flex-row gap-4 items-stretch lg:items-center justify-between">
        <div className="relative flex-1 max-w-lg">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search student name, certificate title, issuer, or ID..."
            className="pl-11 h-11 rounded-full border-border/60"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setStatusFilter("all")}
            className={`px-4 py-2 rounded-full text-xs font-semibold transition-all ${
              statusFilter === "all"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "bg-secondary text-muted-foreground hover:text-foreground"
            }`}
          >
            All ({allRows.length})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter("genuine")}
            className={`px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
              statusFilter === "genuine"
                ? "bg-success text-success-foreground shadow-sm"
                : "bg-secondary text-muted-foreground hover:text-foreground"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Genuine ({genuineCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter("not_genuine")}
            className={`px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
              statusFilter === "not_genuine"
                ? "bg-destructive text-destructive-foreground shadow-sm"
                : "bg-secondary text-muted-foreground hover:text-foreground"
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Not Genuine ({notGenuineCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter("pending")}
            className={`px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
              statusFilter === "pending"
                ? "bg-warning text-warning-foreground shadow-sm"
                : "bg-secondary text-muted-foreground hover:text-foreground"
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            Pending ({pendingCount})
          </button>
        </div>
      </div>

      {/* Ledger Table */}
      {loading ? (
        <div className="bg-card rounded-3xl p-16 text-center border border-border/50 shadow-soft">
          <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto" />
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="bg-card rounded-3xl p-12 text-center border border-border/50 shadow-soft space-y-3">
          <h3 className="font-display text-lg font-semibold text-foreground">
            No matching certificate records
          </h3>
          <p className="text-sm text-muted-foreground">
            Adjust your search query or authenticity filter.
          </p>
        </div>
      ) : (
        <div className="bg-card rounded-3xl shadow-soft border border-border/60 overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student Name</TableHead>
                <TableHead>Uploaded Certificate</TableHead>
                <TableHead>Issuing Authority</TableHead>
                <TableHead>Certificate ID</TableHead>
                <TableHead>Authenticity</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRows.map(({ student, certificate }) => {
                const isShortlisted = shortlistedIds.includes(student.id);
                return (
                  <TableRow key={`${student.id}-${certificate.id}`}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl gradient-hero text-primary-foreground flex items-center justify-center text-xs font-bold flex-shrink-0">
                          {student.avatarInitials}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-foreground text-sm truncate">
                            {student.name}
                          </p>
                          {student.email && (
                            <p className="text-xs text-muted-foreground truncate">
                              {student.email}
                            </p>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <p className="font-medium text-foreground text-sm">{certificate.title}</p>
                      <p className="text-xs text-muted-foreground line-clamp-1">
                        {certificate.certificateUrl ? "File attached" : "Credential record"}
                      </p>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {certificate.issuer}
                    </TableCell>
                    <TableCell>
                      <code className="px-2 py-0.5 rounded bg-primary/10 text-primary text-xs font-mono">
                        {certificate.certificateId}
                      </code>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <AuthenticityBadge status={certificate.authenticity} />
                        <span className="text-xs text-muted-foreground font-medium">
                          {certificate.trustScore}%
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="rounded-full h-8 text-xs"
                          onClick={() => {
                            setInspectedStudent(student);
                            setInspectedCert(certificate);
                          }}
                        >
                          <Eye className="w-3.5 h-3.5 mr-1" />
                          View
                        </Button>
                        <button
                          type="button"
                          onClick={() => handleToggleShortlist(student.id, student.name)}
                          aria-label={isShortlisted ? "Remove from shortlist" : "Shortlist student"}
                          className={`w-8 h-8 rounded-full inline-flex items-center justify-center transition-colors ${
                            isShortlisted
                              ? "bg-primary text-primary-foreground"
                              : "bg-muted text-muted-foreground hover:text-primary"
                          }`}
                        >
                          {isShortlisted ? (
                            <BookmarkCheck className="w-4 h-4" />
                          ) : (
                            <Bookmark className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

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

export default RecruiterStudents;
