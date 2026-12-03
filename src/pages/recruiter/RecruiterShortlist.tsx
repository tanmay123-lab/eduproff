import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  fetchRecruiterTalentPool,
  getShortlistedIds,
  toggleShortlistId,
  type StudentCandidate,
  type UploadedCertificate,
} from "@/services/recruiterTalentService";
import { AuthenticityBadge, StudentVerdictBadge } from "@/components/recruiter/AuthenticityBadge";
import { RecruiterCertificateInspector } from "@/components/recruiter/RecruiterCertificateInspector";
import { toast } from "sonner";
import { MotionReveal } from "@/components/ui/motion";
import {
  Award,
  BookmarkCheck,
  BookmarkX,
  Building2,
  Eye,
  FileCheck2,
  Mail,
  Users,
} from "lucide-react";

const RecruiterShortlist = () => {
  const [students, setStudents] = useState<StudentCandidate[]>([]);
  const [shortlistedIds, setShortlistedIds] = useState<string[]>([]);
  const [inspectedStudent, setInspectedStudent] = useState<StudentCandidate | null>(null);
  const [inspectedCert, setInspectedCert] = useState<UploadedCertificate | null>(null);

  useEffect(() => {
    void loadData();
    setShortlistedIds(getShortlistedIds());
  }, []);

  const loadData = async () => {
    const data = await fetchRecruiterTalentPool();
    setStudents(data);
  };

  const handleRemoveShortlist = (id: string, name: string) => {
    toggleShortlistId(id);
    setShortlistedIds(getShortlistedIds());
    toast.info(`${name} removed from your shortlist`);
  };

  const shortlistedStudents = students.filter((s) => shortlistedIds.includes(s.id));

  return (
    <div className="space-y-6">
      <MotionReveal variant="up">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold uppercase tracking-wider mb-2">
          <BookmarkCheck className="w-3.5 h-3.5" />
          Hiring Pipeline
        </div>
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-foreground">
          Shortlisted Students ({shortlistedStudents.length})
        </h2>
        <p className="text-muted-foreground text-sm mt-1">
          Students saved for review, showing their uploaded certificates and authenticity status.
        </p>
      </MotionReveal>

      {shortlistedStudents.length === 0 ? (
        <MotionReveal
          variant="scale"
          delay={80}
          className="bg-card rounded-3xl p-12 text-center border border-border/50 shadow-soft space-y-4"
        >
          <div className="w-16 h-16 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto">
            <BookmarkCheck className="w-8 h-8" />
          </div>
          <h3 className="font-display text-lg font-semibold text-foreground">
            No students shortlisted yet
          </h3>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            Browse students and their uploaded certificates, then click the bookmark icon to save candidates here.
          </p>
          <Button variant="hero" className="rounded-full" asChild>
            <Link to="/recruiter">
              <Users className="w-4 h-4 mr-2" />
              View Students & Certificates
            </Link>
          </Button>
        </MotionReveal>
      ) : (
        <div className="grid lg:grid-cols-2 gap-6">
          {shortlistedStudents.map((student) => (
            <div
              key={student.id}
              className="bg-card rounded-3xl p-6 shadow-soft border border-border/60 flex flex-col justify-between gap-4"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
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
                      {student.email && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5 truncate">
                          <Mail className="w-3 h-3" />
                          {student.email}
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemoveShortlist(student.id, student.name)}
                    className="w-9 h-9 rounded-full flex items-center justify-center bg-destructive/10 text-destructive hover:bg-destructive/20 transition-all"
                    title="Remove from shortlist"
                  >
                    <BookmarkX className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2">
                  {student.certificates.map((cert) => (
                    <div
                      key={cert.id}
                      className="rounded-2xl p-3.5 bg-secondary/40 border border-border/50 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Award className="w-4 h-4 text-primary flex-shrink-0" />
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-foreground truncate">
                            {cert.title}
                          </p>
                          <p className="text-xs text-muted-foreground flex items-center gap-1 truncate">
                            <Building2 className="w-3 h-3" />
                            {cert.issuer}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <AuthenticityBadge status={cert.authenticity} />
                        <Button
                          size="sm"
                          variant="outline"
                          className="rounded-full h-7 px-2.5 text-xs"
                          onClick={() => {
                            setInspectedStudent(student);
                            setInspectedCert(cert);
                          }}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-border/40 flex items-center gap-3">
                {student.certificates[0] && (
                  <Button
                    variant="hero"
                    size="sm"
                    className="flex-1 rounded-full text-xs font-semibold"
                    onClick={() => {
                      setInspectedStudent(student);
                      setInspectedCert(student.certificates[0]);
                    }}
                  >
                    <FileCheck2 className="w-3.5 h-3.5 mr-1.5" />
                    Inspect Certificate
                  </Button>
                )}
                {student.email && (
                  <Button variant="outline" size="sm" className="rounded-full text-xs" asChild>
                    <a href={`mailto:${student.email}?subject=EduProff Interview Opportunity`}>
                      <Mail className="w-3.5 h-3.5 mr-1" />
                      Email
                    </a>
                  </Button>
                )}
              </div>
            </div>
          ))}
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

export default RecruiterShortlist;
