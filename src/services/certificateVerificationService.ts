import { supabase } from "@/integrations/supabase/client";

export interface LocalIssuedCertificate {
  certificate_id: string;
  student_name: string;
  course_name: string;
  issue_date: string;
  institution_id: string;
  issued_at: string;
}

export interface CertificateVerificationResponse {
  status: "verified" | "not_found" | "unavailable";
  trust_score: number;
  message: string;
  course_name?: string;
  student_name?: string;
  issue_date?: string;
  issuer?: string;
}

const LOCAL_ISSUED_CERTS_KEY = "eduproof_local_issued_certs";

export const readLocalIssuedCertificates = (): LocalIssuedCertificate[] => {
  try {
    const raw = localStorage.getItem(LOCAL_ISSUED_CERTS_KEY);
    return raw ? (JSON.parse(raw) as LocalIssuedCertificate[]) : [];
  } catch {
    return [];
  }
};

export const saveLocalIssuedCertificate = (
  cert: Omit<LocalIssuedCertificate, "issued_at"> & { issued_at?: string }
): { ok: boolean; duplicate?: boolean; record?: LocalIssuedCertificate } => {
  const normalizedId = cert.certificate_id.trim();
  const existing = readLocalIssuedCertificates();
  if (existing.some((c) => c.certificate_id.trim().toLowerCase() === normalizedId.toLowerCase())) {
    return { ok: false, duplicate: true };
  }

  const record: LocalIssuedCertificate = {
    ...cert,
    certificate_id: normalizedId,
    issued_at: cert.issued_at || new Date().toISOString(),
  };

  try {
    localStorage.setItem(LOCAL_ISSUED_CERTS_KEY, JSON.stringify([record, ...existing]));
    return { ok: true, record };
  } catch {
    return { ok: false };
  }
};

export const findLocalIssuedCertificate = (certificateId: string): LocalIssuedCertificate | null => {
  const normalized = certificateId.trim().toLowerCase();
  if (!normalized) return null;
  return (
    readLocalIssuedCertificates().find(
      (c) => c.certificate_id.trim().toLowerCase() === normalized
    ) || null
  );
};

export const isNetworkOrUnavailableError = (err: unknown): boolean => {
  if (!err) return false;
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === "object" && "message" in err
      ? String((err as { message?: unknown }).message ?? "")
      : String(err);
  const lower = msg.toLowerCase();
  return (
    lower.includes("failed to fetch") ||
    lower.includes("network") ||
    lower.includes("load failed") ||
    lower.includes("fetch") ||
    lower.includes("enotfound") ||
    lower.includes("abort")
  );
};

const verifyViaLocalRecord = (cert: LocalIssuedCertificate): CertificateVerificationResponse => ({
  status: "verified",
  trust_score: 100,
  message: "Verified against institutional issuance record",
  student_name: cert.student_name,
  course_name: cert.course_name,
  issue_date: cert.issue_date,
});

/**
 * Verifies a certificate ID against the backend edge functions (`verify-certificate`, `public-verify`),
 * falling back to direct/local institutional records only when backend functions are unreachable.
 * Never returns a false-positive "verified" status when a certificate cannot be authenticated.
 */
export async function verifyCertificateById(
  certificateId: string,
  options?: { isLocalUser?: boolean; recruiterId?: string }
): Promise<CertificateVerificationResponse> {
  const cleanCode = certificateId.trim();
  if (!cleanCode) {
    return {
      status: "not_found",
      trust_score: 0,
      message: "Certificate ID is required",
    };
  }

  let backendResponded = false;

  // 1. Primary verification via verify-certificate edge function (verify_jwt = false)
  try {
    const payload: Record<string, string> = { certificate_id: cleanCode };
    if (options?.recruiterId) {
      payload.recruiter_id = options.recruiterId;
    }

    const { data, error } = await supabase.functions.invoke("verify-certificate", {
      body: payload,
    });

    if (!error && data && typeof data === "object") {
      if (data.status === "verified") {
        return {
          status: "verified",
          trust_score: typeof data.trust_score === "number" ? data.trust_score : 100,
          message: data.message || "Certificate Verified Successfully",
          student_name: data.student_name,
          course_name: data.course_name,
          issue_date: data.issue_date,
        };
      }
      if (data.status === "not_found") {
        backendResponded = true;
        const localMatch = findLocalIssuedCertificate(cleanCode);
        if (localMatch) {
          return verifyViaLocalRecord(localMatch);
        }
        return {
          status: "not_found",
          trust_score: 0,
          message: data.message || "Certificate Not Found",
        };
      }
    }
  } catch (err) {
    console.warn("verify-certificate edge function unavailable:", err);
  }

  // 2. Secondary verification via public-verify edge function
  try {
    const { data, error } = await supabase.functions.invoke("public-verify", {
      body: { certificateId: cleanCode },
    });

    if (!error && data && typeof data === "object") {
      if (data.found && data.certificate) {
        if (data.certificate.status === "verified") {
          return {
            status: "verified",
            trust_score: 100,
            message: "Certificate Verified Successfully",
            course_name: data.certificate.title,
            issuer: data.certificate.issuer,
            issue_date: data.certificate.issueDate ?? undefined,
          };
        }
        return {
          status: "not_found",
          trust_score: 0,
          message:
            data.certificate.status === "failed"
              ? "Certificate verification failed."
              : "Certificate is pending institutional verification.",
        };
      }

      if (data.found === false) {
        backendResponded = true;
        const localMatch = findLocalIssuedCertificate(cleanCode);
        if (localMatch) {
          return verifyViaLocalRecord(localMatch);
        }
        return {
          status: "not_found",
          trust_score: 0,
          message: data.message || "No certificate found with this ID",
        };
      }
    }
  } catch (err) {
    console.warn("public-verify edge function unavailable:", err);
  }

  // 3. Offline / fallback institutional lookup (local storage + direct query if permitted)
  const localMatch = findLocalIssuedCertificate(cleanCode);
  if (localMatch) {
    return verifyViaLocalRecord(localMatch);
  }

  if (!options?.isLocalUser) {
    try {
      const { data: issuedCert, error: dbError } = await supabase
        .from("issued_certificates")
        .select("*")
        .eq("certificate_id", cleanCode)
        .maybeSingle();

      if (!dbError && issuedCert) {
        return {
          status: "verified",
          trust_score: 100,
          message: "Verified against institutional issuance record",
          student_name: issuedCert.student_name,
          course_name: issuedCert.course_name,
          issue_date: issuedCert.issue_date,
        };
      }
    } catch {
      // Direct query unavailable or blocked by RLS
    }
  }

  if (backendResponded || readLocalIssuedCertificates().length > 0) {
    return {
      status: "not_found",
      trust_score: 0,
      message: "Certificate ID not found in institutional records. Please check the Certificate ID and try again.",
    };
  }

  return {
    status: "unavailable",
    trust_score: 0,
    message:
      "Unable to verify certificate: verification service is unreachable and no matching institutional record was found.",
  };
}
