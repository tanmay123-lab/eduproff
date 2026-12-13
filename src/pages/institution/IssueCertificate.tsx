import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { computeTextSha256 } from "@/services/certificateVerificationService";
import { FilePlus, CheckCircle, Copy, Loader2 } from "lucide-react";
import { MotionReveal } from "@/components/ui/motion";

const IssueCertificate = () => {
  const [certificateId, setCertificateId] = useState("");
  const [studentName, setStudentName] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [courseName, setCourseName] = useState("");
  const [issueDate, setIssueDate] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [documentSha256, setDocumentSha256] = useState("");
  const [issuedCode, setIssuedCode] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { user } = useAuth();
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!certificateId.trim() || !studentName.trim() || !recipientEmail.trim() || !courseName.trim() || !issueDate) {
      toast({ title: "All required fields (including recipient email) must be filled", variant: "destructive" });
      return;
    }
    if (!user) {
      toast({ title: "Not authenticated", variant: "destructive" });
      return;
    }
    if (!user.email_confirmed_at) {
      toast({ title: "Verify your institutional email before issuing certificates", variant: "destructive" });
      return;
    }

    const cleanHash = documentSha256.trim().toLowerCase();
    if (cleanHash && !/^[a-f0-9]{64}$/.test(cleanHash)) {
      toast({ title: "Invalid SHA-256 hash", description: "Must be a 64-character hex SHA-256 digest.", variant: "destructive" });
      return;
    }

    setIsSubmitting(true);
    const trimmedId = certificateId.trim();
    const trimmedStudent = studentName.trim();
    const trimmedCourse = courseName.trim();

    try {
      const recipientEmailHash = recipientEmail.trim()
        ? await computeTextSha256(recipientEmail.trim().toLowerCase())
        : null;

      const { error } = await supabase
        .from('issued_certificates')
        .insert({
          certificate_id: trimmedId,
          student_name: trimmedStudent,
          course_name: trimmedCourse,
          issue_date: issueDate,
          institution_id: user.id,
          recipient_email_hash: recipientEmailHash,
          document_sha256: cleanHash || null,
          expires_at: expiresAt || null,
        });

      if (error) {
        if (error.code === '23505') {
          toast({ title: "Certificate ID already exists", description: "Please use a unique Certificate ID.", variant: "destructive" });
        } else {
          toast({ title: "Failed to issue certificate", description: "Please verify your institution permissions and try again.", variant: "destructive" });
        }
        return;
      }

      setIssuedCode(trimmedId);
      toast({ title: "Certificate Issued!", description: `ID: ${trimmedId}` });
      setCertificateId("");
      setStudentName("");
      setRecipientEmail("");
      setCourseName("");
      setIssueDate("");
      setExpiresAt("");
      setDocumentSha256("");
    } catch {
      toast({ title: "Unable to issue certificate", description: "Verification backend is unavailable.", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const copyCode = () => {
    if (issuedCode) {
      navigator.clipboard.writeText(issuedCode);
      toast({ title: "Copied!", description: "Certificate ID copied to clipboard." });
    }
  };

  return (
    <div className="max-w-lg">
      <MotionReveal variant="up" className="mb-8">
        <h1 className="font-display text-2xl font-bold text-foreground mb-1 flex items-center gap-2">
          <FilePlus className="w-5 h-5 text-primary" />
          Issue Certificate
        </h1>
        <p className="text-sm text-muted-foreground">
          Issue a tamper-evident certificate bound to recipient identity and optional document SHA-256 hash.
        </p>
      </MotionReveal>

      {issuedCode && (
        <div className="mb-6 p-4 rounded-xl bg-success/8 border border-success/15 animate-scale-in">
          <div className="flex items-center gap-2 mb-2">
            <CheckCircle className="w-4 h-4 text-success" />
            <span className="font-semibold text-sm text-foreground">Certificate Issued Successfully</span>
          </div>
          <div className="flex items-center gap-2">
            <code className="px-3 py-1.5 bg-background rounded-lg text-sm font-mono font-bold text-foreground">
              {issuedCode}
            </code>
            <Button variant="ghost" size="icon" onClick={copyCode} className="h-8 w-8">
              <Copy className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      <MotionReveal variant="up" delay={100}>
        <form onSubmit={(e) => void handleSubmit(e)} className="bg-card rounded-2xl p-6 shadow-card border border-border space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="certificateId" className="text-sm font-medium">Certificate ID / Issue ID *</Label>
            <Input id="certificateId" value={certificateId} onChange={e => setCertificateId(e.target.value)} placeholder="e.g. EDU-2025-004" />
            <p className="text-xs text-muted-foreground">Must be unique. Used for verification.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="studentName" className="text-sm font-medium">Student Name *</Label>
            <Input id="studentName" value={studentName} onChange={e => setStudentName(e.target.value)} placeholder="e.g. Alice Johnson" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="recipientEmail" className="text-sm font-medium">Recipient Email (Hashed for Identity Binding) *</Label>
            <Input id="recipientEmail" type="email" required value={recipientEmail} onChange={e => setRecipientEmail(e.target.value)} placeholder="alice@university.edu" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="courseName" className="text-sm font-medium">Course Name *</Label>
            <Input id="courseName" value={courseName} onChange={e => setCourseName(e.target.value)} placeholder="e.g. Data Science Fundamentals" />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="issueDate" className="text-sm font-medium">Issue Date *</Label>
              <Input id="issueDate" type="date" value={issueDate} onChange={e => setIssueDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="expiresAt" className="text-sm font-medium">Expiry Date (Optional)</Label>
              <Input id="expiresAt" type="date" value={expiresAt} onChange={e => setExpiresAt(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="documentSha256" className="text-sm font-medium">Document SHA-256 Hash (Optional)</Label>
            <Input id="documentSha256" value={documentSha256} onChange={e => setDocumentSha256(e.target.value)} placeholder="64-char hex digest" className="font-mono text-xs" />
          </div>
          <Button type="submit" size="lg" className="w-full btn-shimmer" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Issuing...
              </>
            ) : (
              <>
                <FilePlus className="w-4 h-4" />
                Issue Certificate
              </>
            )}
          </Button>
        </form>
      </MotionReveal>
    </div>
  );
};

export default IssueCertificate;
