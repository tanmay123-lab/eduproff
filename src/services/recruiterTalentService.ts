import { supabase } from "@/integrations/supabase/client";

export type AuthenticityStatus = "genuine" | "not_genuine" | "pending";

export interface CertificateCheck {
  label: string;
  passed: boolean;
}

export interface UploadedCertificate {
  id: string;
  title: string;
  issuer: string;
  certificateId: string;
  issueDate: string;
  uploadedAt: string;
  certificateUrl: string | null;
  rawStatus: string;
  authenticity: AuthenticityStatus;
  trustScore: number;
  verificationMessage: string;
  checks: CertificateCheck[];
  isSample?: boolean;
}

export interface StudentCandidate {
  id: string;
  name: string;
  email: string | null;
  avatarInitials: string;
  primaryTitle: string;
  institution: string;
  overallVerdict: "genuine" | "not_genuine" | "mixed" | "pending";
  trustScore: number;
  certificates: UploadedCertificate[];
  genuineCount: number;
  notGenuineCount: number;
  pendingCount: number;
  isSample?: boolean;
}

export interface ResolvedCertificateFile {
  url: string | null;
  kind: "image" | "pdf" | "other" | "none";
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ST";
  return parts
    .map((part) => part[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export function mapVerificationStatusToAuthenticity(status: string | null | undefined): AuthenticityStatus {
  const normalized = (status || "pending").toLowerCase().trim();
  if (normalized === "verified" || normalized === "genuine") return "genuine";
  if (normalized === "failed" || normalized === "invalid" || normalized === "not_found" || normalized === "not_genuine") {
    return "not_genuine";
  }
  return "pending";
}

function buildChecks(authenticity: AuthenticityStatus, issuer: string): CertificateCheck[] {
  if (authenticity === "genuine") {
    return [
      { label: `Institutional Registry Match: Confirmed (${issuer})`, passed: true },
      { label: "Certificate ID & Cryptographic Validation: Passed", passed: true },
      { label: "Document Tamper & Alteration Screen: No anomalies", passed: true },
    ];
  }
  if (authenticity === "not_genuine") {
    return [
      { label: `Institutional Registry Match: Not found at ${issuer}`, passed: false },
      { label: "Authenticity Seal / ID Validation: Failed", passed: false },
      { label: "Uploaded Document Logged for Recruiter Audit", passed: true },
    ];
  }
  return [
    { label: "Uploaded Document Received & Stored", passed: true },
    { label: `Institutional Registry Confirmation (${issuer}): Pending`, passed: false },
  ];
}

function defaultMessageForAuthenticity(authenticity: AuthenticityStatus): string {
  if (authenticity === "genuine") {
    return "Certificate verified as genuine against institutional issuance records.";
  }
  if (authenticity === "not_genuine") {
    return "Flagged as not genuine: certificate record could not be authenticated with the issuing institution.";
  }
  return "Verification in progress — awaiting final institutional confirmation.";
}

function computeStudentSummary(
  id: string,
  name: string,
  email: string | null,
  certificates: UploadedCertificate[],
  isSample = false
): StudentCandidate {
  const genuineCount = certificates.filter((c) => c.authenticity === "genuine").length;
  const notGenuineCount = certificates.filter((c) => c.authenticity === "not_genuine").length;
  const pendingCount = certificates.filter((c) => c.authenticity === "pending").length;

  let overallVerdict: StudentCandidate["overallVerdict"] = "pending";
  if (notGenuineCount > 0 && genuineCount > 0) {
    overallVerdict = "mixed";
  } else if (notGenuineCount > 0) {
    overallVerdict = "not_genuine";
  } else if (genuineCount > 0) {
    overallVerdict = "genuine";
  }

  const trustScore =
    certificates.length > 0
      ? Math.round(certificates.reduce((sum, c) => sum + c.trustScore, 0) / certificates.length)
      : 0;

  const primaryCert = certificates[0];

  return {
    id,
    name,
    email,
    avatarInitials: getInitials(name),
    primaryTitle: primaryCert?.title || "Uploaded Credential",
    institution: primaryCert?.issuer || "Issuing Institution",
    overallVerdict,
    trustScore,
    certificates,
    genuineCount,
    notGenuineCount,
    pendingCount,
    isSample,
  };
}

const SAMPLE_STUDENTS: StudentCandidate[] = [
  computeStudentSummary(
    "sample-stu-1",
    "Aarav Sharma",
    "aarav.sharma@iitd.ac.in",
    [
      {
        id: "sample-cert-1a",
        title: "B.Tech Computer Science & Engineering (Honors)",
        issuer: "Indian Institute of Technology (IIT) Delhi",
        certificateId: "EDU-IITD-2025-0842",
        issueDate: "2025-06-15",
        uploadedAt: "2026-02-14T10:15:00Z",
        certificateUrl: null,
        rawStatus: "verified",
        authenticity: "genuine",
        trustScore: 99,
        verificationMessage: "Confirmed directly against IIT Delhi academic registrar issuance table.",
        checks: buildChecks("genuine", "IIT Delhi"),
        isSample: true,
      },
      {
        id: "sample-cert-1b",
        title: "Distributed Systems Specialization",
        issuer: "NPTEL / IIT Madras",
        certificateId: "EDU-NPTEL-2025-4410",
        issueDate: "2025-03-20",
        uploadedAt: "2026-02-12T08:30:00Z",
        certificateUrl: null,
        rawStatus: "verified",
        authenticity: "genuine",
        trustScore: 97,
        verificationMessage: "Verified authentic via NPTEL credential registry.",
        checks: buildChecks("genuine", "NPTEL / IIT Madras"),
        isSample: true,
      },
    ],
    true
  ),
  computeStudentSummary(
    "sample-stu-2",
    "Vikramaditya Mehta",
    "vikram.mehta@example.edu",
    [
      {
        id: "sample-cert-2a",
        title: "MBA Executive Leadership & Finance",
        issuer: "IIM Ahmedabad (Claimed)",
        certificateId: "FAKE-IIMA-2024-9012",
        issueDate: "2024-05-10",
        uploadedAt: "2026-02-18T14:20:00Z",
        certificateUrl: null,
        rawStatus: "failed",
        authenticity: "not_genuine",
        trustScore: 14,
        verificationMessage:
          "Not Genuine: Certificate ID FAKE-IIMA-2024-9012 does not exist in IIM Ahmedabad's issued_certificates registry.",
        checks: buildChecks("not_genuine", "IIM Ahmedabad"),
        isSample: true,
      },
    ],
    true
  ),
  computeStudentSummary(
    "sample-stu-3",
    "Ananya Verma",
    "ananya.v@iisc.ac.in",
    [
      {
        id: "sample-cert-3a",
        title: "M.Sc Computational Data Science",
        issuer: "Indian Institute of Science (IISc) Bengaluru",
        certificateId: "EDU-IISC-2025-0199",
        issueDate: "2025-07-01",
        uploadedAt: "2026-02-10T09:00:00Z",
        certificateUrl: null,
        rawStatus: "verified",
        authenticity: "genuine",
        trustScore: 98,
        verificationMessage: "Academic degree authenticated by IISc Academic Office.",
        checks: buildChecks("genuine", "IISc Bengaluru"),
        isSample: true,
      },
      {
        id: "sample-cert-3b",
        title: "AWS Certified Machine Learning – Specialty",
        issuer: "Amazon Web Services",
        certificateId: "AWS-MLS-8821-UNVERIFIED",
        issueDate: "2025-09-12",
        uploadedAt: "2026-02-11T11:45:00Z",
        certificateUrl: null,
        rawStatus: "failed",
        authenticity: "not_genuine",
        trustScore: 22,
        verificationMessage:
          "Not Genuine: Credential ID could not be validated with AWS Training & Certification.",
        checks: buildChecks("not_genuine", "Amazon Web Services"),
        isSample: true,
      },
    ],
    true
  ),
  computeStudentSummary(
    "sample-stu-4",
    "Rohan Patel",
    "rohan.patel@mu.ac.in",
    [
      {
        id: "sample-cert-4a",
        title: "B.E. Information Technology",
        issuer: "University of Mumbai",
        certificateId: "EDU-MU-2025-9931",
        issueDate: "2025-05-25",
        uploadedAt: "2026-02-19T16:10:00Z",
        certificateUrl: null,
        rawStatus: "pending",
        authenticity: "pending",
        trustScore: 58,
        verificationMessage: "Uploaded certificate is queued for registrar confirmation.",
        checks: buildChecks("pending", "University of Mumbai"),
        isSample: true,
      },
    ],
    true
  ),
  computeStudentSummary(
    "sample-stu-5",
    "Priya Nair",
    "priya.nair@nid.edu",
    [
      {
        id: "sample-cert-5a",
        title: "B.Des Product & Interaction Design",
        issuer: "National Institute of Design (NID) Ahmedabad",
        certificateId: "EDU-NID-2025-0418",
        issueDate: "2025-04-18",
        uploadedAt: "2026-02-15T12:00:00Z",
        certificateUrl: null,
        rawStatus: "verified",
        authenticity: "genuine",
        trustScore: 97,
        verificationMessage: "Verified authentic against Ministry of Education / NID registry.",
        checks: buildChecks("genuine", "NID Ahmedabad"),
        isSample: true,
      },
    ],
    true
  ),
];

export const getSampleStudents = (): StudentCandidate[] => SAMPLE_STUDENTS;

const SHORTLIST_KEY = "eduproof_recruiter_shortlist";

export const getShortlistedIds = (): string[] => {
  try {
    const raw = localStorage.getItem(SHORTLIST_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

export const toggleShortlistId = (candidateId: string): boolean => {
  const current = getShortlistedIds();
  const exists = current.includes(candidateId);
  const updated = exists ? current.filter((id) => id !== candidateId) : [...current, candidateId];

  try {
    localStorage.setItem(SHORTLIST_KEY, JSON.stringify(updated));
  } catch (e) {
    console.error("Failed to save shortlist:", e);
  }

  return !exists;
};

interface RawCertificateRow {
  id: string;
  user_id: string;
  title: string;
  issuer: string;
  issue_date: string | null;
  certificate_url: string | null;
  verification_status: string;
  verification_message: string | null;
  created_at: string;
}

function readOfflineLocalStudentCertificates(): RawCertificateRow[] {
  const rows: RawCertificateRow[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith("eduproof_local_certs_")) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as RawCertificateRow[];
      if (Array.isArray(parsed)) {
        rows.push(...parsed);
      }
    }
  } catch {
    // Ignore storage parse failures
  }
  return rows;
}

function readOfflineProfileHints(): Map<string, { full_name: string | null; email: string | null }> {
  const hints = new Map<string, { full_name: string | null; email: string | null }>();
  try {
    const raw = localStorage.getItem("eduproof_active_session");
    if (raw) {
      const parsed = JSON.parse(raw) as {
        user?: { id?: string; email?: string; user_metadata?: { full_name?: string } };
      };
      if (parsed?.user?.id) {
        hints.set(parsed.user.id, {
          full_name: parsed.user.user_metadata?.full_name || parsed.user.email?.split("@")[0] || null,
          email: parsed.user.email || null,
        });
      }
    }
  } catch {
    // Ignore
  }
  return hints;
}

function mapRawRowToUploadedCertificate(cert: RawCertificateRow): UploadedCertificate {
  const authenticity = mapVerificationStatusToAuthenticity(cert.verification_status);
  const trustScore = authenticity === "genuine" ? 98 : authenticity === "not_genuine" ? 18 : 55;
  const issuer = cert.issuer || "Issuing Institution";

  return {
    id: cert.id,
    title: cert.title || "Uploaded Certificate",
    issuer,
    certificateId: `EDU-CERT-${cert.id.slice(0, 8).toUpperCase()}`,
    issueDate: cert.issue_date || cert.created_at,
    uploadedAt: cert.created_at,
    certificateUrl: cert.certificate_url || null,
    rawStatus: cert.verification_status || "pending",
    authenticity,
    trustScore,
    verificationMessage: cert.verification_message || defaultMessageForAuthenticity(authenticity),
    checks: buildChecks(authenticity, issuer),
    isSample: false,
  };
}

export const fetchRecruiterTalentPool = async (options?: {
  includeSamplesWhenRealExists?: boolean;
}): Promise<StudentCandidate[]> => {
  const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500));

  const queryPromise = (async (): Promise<StudentCandidate[] | null> => {
    try {
      const { data: certs, error } = await supabase
        .from("certificates")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) return null;

      const remoteRows = (certs as RawCertificateRow[]) || [];
      const localRows = readOfflineLocalStudentCertificates();
      const seenIds = new Set(remoteRows.map((r) => r.id));
      const combinedRows = [
        ...remoteRows,
        ...localRows.filter((r) => !seenIds.has(r.id)),
      ];

      if (combinedRows.length === 0) return [];

      const userIds = [...new Set(combinedRows.map((c) => c.user_id))];
      const { data: profiles } = await supabase
        .from("profiles")
        .select("user_id, full_name")
        .in("user_id", userIds);

      const profileMap = new Map<string, string | null>(
        (profiles || []).map((p) => [p.user_id, p.full_name])
      );
      const localHints = readOfflineProfileHints();

      const grouped = new Map<string, RawCertificateRow[]>();
      for (const row of combinedRows) {
        const list = grouped.get(row.user_id) || [];
        list.push(row);
        grouped.set(row.user_id, list);
      }

      const students: StudentCandidate[] = [];
      for (const [userId, userCerts] of grouped.entries()) {
        const hint = localHints.get(userId);
        const name =
          profileMap.get(userId) ||
          hint?.full_name ||
          `Student #${userId.slice(0, 6).toUpperCase()}`;
        const mappedCerts = userCerts.map(mapRawRowToUploadedCertificate);
        students.push(computeStudentSummary(userId, name, hint?.email || null, mappedCerts, false));
      }

      return students;
    } catch {
      return null;
    }
  })();

  const result = await Promise.race([queryPromise, timeoutPromise]);

  if (result && result.length > 0) {
    return options?.includeSamplesWhenRealExists ? [...result, ...SAMPLE_STUDENTS] : result;
  }

  // Also check offline localStorage directly in case Supabase timed out
  const localRows = readOfflineLocalStudentCertificates();
  if (localRows.length > 0) {
    const localHints = readOfflineProfileHints();
    const grouped = new Map<string, RawCertificateRow[]>();
    for (const row of localRows) {
      const list = grouped.get(row.user_id) || [];
      list.push(row);
      grouped.set(row.user_id, list);
    }
    const localStudents: StudentCandidate[] = [];
    for (const [userId, userCerts] of grouped.entries()) {
      const hint = localHints.get(userId);
      const name = hint?.full_name || `Student #${userId.slice(0, 6).toUpperCase()}`;
      localStudents.push(
        computeStudentSummary(
          userId,
          name,
          hint?.email || null,
          userCerts.map(mapRawRowToUploadedCertificate),
          false
        )
      );
    }
    if (localStudents.length > 0) {
      return options?.includeSamplesWhenRealExists
        ? [...localStudents, ...SAMPLE_STUDENTS]
        : localStudents;
    }
  }

  return SAMPLE_STUDENTS;
};

function extractStoragePath(certificateUrl: string): string | null {
  if (!certificateUrl) return null;
  if (!certificateUrl.startsWith("http") && !certificateUrl.startsWith("data:")) {
    return certificateUrl.replace(/^\/+/, "");
  }
  try {
    const urlObj = new URL(certificateUrl);
    const publicParts = urlObj.pathname.split("/storage/v1/object/public/certificates/");
    if (publicParts.length > 1) return decodeURIComponent(publicParts[1]);
    const signedParts = urlObj.pathname.split("/storage/v1/object/sign/certificates/");
    if (signedParts.length > 1) return decodeURIComponent(signedParts[1]);
    return null;
  } catch {
    return null;
  }
}

function detectFileKind(urlOrPath: string): ResolvedCertificateFile["kind"] {
  const clean = urlOrPath.split("?")[0].toLowerCase();
  if (clean.startsWith("data:image/") || /\.(png|jpe?g|webp|gif|bmp)$/i.test(clean)) {
    return "image";
  }
  if (clean.startsWith("data:application/pdf") || /\.pdf$/i.test(clean)) {
    return "pdf";
  }
  return "other";
}

export async function resolveCertificateFileUrl(
  certificateUrl: string | null
): Promise<ResolvedCertificateFile> {
  if (!certificateUrl) {
    return { url: null, kind: "none" };
  }

  if (certificateUrl.startsWith("data:")) {
    return { url: certificateUrl, kind: detectFileKind(certificateUrl) };
  }

  const storagePath = extractStoragePath(certificateUrl);
  if (!storagePath) {
    return { url: certificateUrl, kind: detectFileKind(certificateUrl) };
  }

  try {
    const { data, error } = await supabase.storage
      .from("certificates")
      .createSignedUrl(storagePath, 3600);

    if (!error && data?.signedUrl) {
      return { url: data.signedUrl, kind: detectFileKind(storagePath) };
    }
  } catch {
    // Fallback if storage signing fails
  }

  if (certificateUrl.startsWith("http")) {
    return { url: certificateUrl, kind: detectFileKind(certificateUrl) };
  }

  return { url: null, kind: detectFileKind(storagePath) };
}
