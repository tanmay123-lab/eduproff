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
  hasInstitutionalCode: boolean;
  issueDate: string;
  uploadedAt: string;
  certificateUrl: string | null;
  rawStatus: string;
  authenticity: AuthenticityStatus;
  trustScore: number;
  verificationMessage: string;
  checks: CertificateCheck[];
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
  if (
    normalized === "failed" ||
    normalized === "invalid" ||
    normalized === "revoked" ||
    normalized === "not_found" ||
    normalized === "not_genuine"
  ) {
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
      { label: `Institutional Registry Match: Not confirmed at ${issuer}`, passed: false },
      { label: "Authenticity Seal / ID Validation: Failed", passed: false },
      { label: "Uploaded Document Logged for Recruiter Audit", passed: true },
    ];
  }
  return [
    { label: "Uploaded Document Received & Stored", passed: true },
    { label: `Institutional Registry Confirmation (${issuer}): Pending or Inconclusive`, passed: false },
  ];
}

function defaultMessageForAuthenticity(authenticity: AuthenticityStatus): string {
  if (authenticity === "genuine") {
    return "Certificate verified as genuine against institutional issuance records.";
  }
  if (authenticity === "not_genuine") {
    return "Flagged as not genuine: certificate record could not be authenticated with the issuing institution.";
  }
  return "Verification pending or inconclusive — authenticity not yet established.";
}

function computeStudentSummary(
  id: string,
  name: string,
  email: string | null,
  certificates: UploadedCertificate[]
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
  };
}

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
  certificate_code?: string | null;
  trust_score?: number | null;
  verification_status: string;
  verification_message: string | null;
  created_at: string;
}

function mapRawRowToUploadedCertificate(cert: RawCertificateRow): UploadedCertificate {
  const authenticity = mapVerificationStatusToAuthenticity(cert.verification_status);
  const trustScore =
    typeof cert.trust_score === "number"
      ? cert.trust_score
      : authenticity === "genuine"
      ? 100
      : 0;
  const issuer = cert.issuer || "Issuing Institution";
  const hasInstitutionalCode = Boolean(cert.certificate_code?.trim());

  return {
    id: cert.id,
    title: cert.title || "Uploaded Certificate",
    issuer,
    certificateId: cert.certificate_code?.trim() || "Unassigned",
    hasInstitutionalCode,
    issueDate: cert.issue_date || cert.created_at,
    uploadedAt: cert.created_at,
    certificateUrl: cert.certificate_url || null,
    rawStatus: cert.verification_status || "pending",
    authenticity,
    trustScore,
    verificationMessage: cert.verification_message || defaultMessageForAuthenticity(authenticity),
    checks: buildChecks(authenticity, issuer),
  };
}

/**
 * Fetches candidate credentials explicitly shared with the authenticated recruiter via active consent RLS.
 * Fails closed to an empty list when unconfigured, unauthorized, or no consented candidates exist.
 */
export const fetchRecruiterTalentPool = async (): Promise<StudentCandidate[]> => {
  try {
    const { data: certs, error } = await supabase
      .from("certificates")
      .select("*")
      .order("created_at", { ascending: false });

    if (error || !certs || certs.length === 0) {
      return [];
    }

    const remoteRows = certs as RawCertificateRow[];
    const userIds = [...new Set(remoteRows.map((c) => c.user_id))];

    const { data: profiles } = await supabase
      .from("profiles")
      .select("user_id, full_name")
      .in("user_id", userIds);

    const profileMap = new Map<string, string | null>(
      (profiles || []).map((p) => [p.user_id, p.full_name])
    );

    const grouped = new Map<string, RawCertificateRow[]>();
    for (const row of remoteRows) {
      const list = grouped.get(row.user_id) || [];
      list.push(row);
      grouped.set(row.user_id, list);
    }

    const students: StudentCandidate[] = [];
    for (const [userId, userCerts] of grouped.entries()) {
      const name = profileMap.get(userId) || `Candidate #${userId.slice(0, 6).toUpperCase()}`;
      const mappedCerts = userCerts.map(mapRawRowToUploadedCertificate);
      students.push(computeStudentSummary(userId, name, null, mappedCerts));
    }

    return students;
  } catch {
    return [];
  }
};

function extractStoragePath(certificateUrl: string): string | null {
  if (!certificateUrl) return null;
  if (/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|png|jpe?g)$/i.test(certificateUrl)) {
    return certificateUrl;
  }
  try {
    const urlObj = new URL(certificateUrl);
    if (urlObj.protocol !== "https:") return null;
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
  if (/\.(png|jpe?g)$/i.test(clean)) {
    return "image";
  }
  if (/\.pdf$/i.test(clean)) {
    return "pdf";
  }
  return "other";
}

export function isSafeSignedHttpsUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Resolves only canonical Supabase storage paths into short-lived signed HTTPS URLs.
 * Rejects javascript:, data:, or untrusted external URLs to prevent XSS / phishing.
 */
export async function resolveCertificateFileUrl(
  certificateUrl: string | null
): Promise<ResolvedCertificateFile> {
  if (!certificateUrl) {
    return { url: null, kind: "none" };
  }

  const storagePath = extractStoragePath(certificateUrl);
  if (!storagePath) {
    return { url: null, kind: "none" };
  }

  try {
    const { data, error } = await supabase.storage
      .from("certificates")
      .createSignedUrl(storagePath, 900);

    if (!error && isSafeSignedHttpsUrl(data?.signedUrl)) {
      return { url: data.signedUrl, kind: detectFileKind(storagePath) };
    }
  } catch {
    // Fail closed if storage signing fails
  }

  return { url: null, kind: detectFileKind(storagePath) };
}
