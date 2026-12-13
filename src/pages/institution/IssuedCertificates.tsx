import { useState, useEffect, useCallback } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Search, FileText, Calendar, User, Hash, Loader2, Ban } from "lucide-react";
import { MotionReveal } from "@/components/ui/motion";
import { toast } from "sonner";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";

interface IssuedCert {
  certificate_id: string;
  student_name: string;
  course_name: string;
  issue_date: string;
  issued_at: string;
  revoked_at: string | null;
}

const IssuedCertificates = () => {
  const { user } = useAuth();
  const [certs, setCerts] = useState<IssuedCert[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const fetchCerts = useCallback(async () => {
    if (!user) {
      setCerts([]);
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('issued_certificates')
        .select('certificate_id, student_name, course_name, issue_date, issued_at, revoked_at')
        .order('issued_at', { ascending: false });

      if (!error && data) {
        setCerts(data as IssuedCert[]);
      } else {
        setCerts([]);
      }
    } catch {
      setCerts([]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void fetchCerts();
  }, [fetchCerts]);

  const handleRevoke = async (certificateId: string) => {
    if (!user) return;
    const { error } = await supabase
      .from('issued_certificates')
      .update({
        revoked_at: new Date().toISOString(),
        revocation_reason: "Revoked by issuing institution",
      })
      .eq('certificate_id', certificateId)
      .eq('institution_id', user.id);

    if (error) {
      toast.error("Failed to revoke certificate.");
      return;
    }
    toast.success(`Certificate ${certificateId} revoked.`);
    await fetchCerts();
  };

  const filtered = certs.filter(c => {
    const q = search.toLowerCase();
    return c.student_name.toLowerCase().includes(q) || c.certificate_id.toLowerCase().includes(q);
  });

  return (
    <div>
      <MotionReveal variant="up" className="mb-8">
        <h1 className="font-display text-2xl font-bold text-foreground mb-2 flex items-center gap-2">
          <FileText className="w-6 h-6 text-primary" />
          Issued Certificates
        </h1>
        <p className="text-muted-foreground">
          {certs.length} certificate{certs.length !== 1 ? "s" : ""} issued
        </p>
      </MotionReveal>

      <MotionReveal variant="up" delay={70} className="mb-6 relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input placeholder="Search by student name or code..." value={search} onChange={e => setSearch(e.target.value)} className="pl-10" />
      </MotionReveal>

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : (
        <MotionReveal variant="up" delay={120} className="bg-card rounded-2xl shadow-soft border border-border/50 overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead><span className="flex items-center gap-1"><User className="w-3.5 h-3.5" /> Student Name</span></TableHead>
                <TableHead><span className="flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> Course</span></TableHead>
                <TableHead><span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> Issue Date</span></TableHead>
                <TableHead><span className="flex items-center gap-1"><Hash className="w-3.5 h-3.5" /> Certificate ID</span></TableHead>
                <TableHead className="text-right">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-12 text-muted-foreground">
                    No certificates found.
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((cert, index) => (
                  <TableRow
                    key={cert.certificate_id}
                    className="hover:bg-secondary/50 transition-colors animate-fade-in"
                    style={{ animationDelay: `${Math.min(index * 35, 300)}ms` }}
                  >
                    <TableCell className="font-medium">{cert.student_name}</TableCell>
                    <TableCell>{cert.course_name}</TableCell>
                    <TableCell>{new Date(cert.issue_date).toLocaleDateString()}</TableCell>
                    <TableCell>
                      <code className="px-2 py-0.5 bg-primary/10 text-primary rounded text-xs font-mono">
                        {cert.certificate_id}
                      </code>
                    </TableCell>
                    <TableCell className="text-right">
                      {cert.revoked_at ? (
                        <span className="text-xs font-semibold text-destructive">Revoked</span>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs text-destructive"
                          onClick={() => void handleRevoke(cert.certificate_id)}
                        >
                          <Ban className="w-3.5 h-3.5 mr-1" />
                          Revoke
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </MotionReveal>
      )}
    </div>
  );
};

export default IssuedCertificates;
