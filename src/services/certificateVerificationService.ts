import { supabase } from "@/integrations/supabase/client";

export type VerificationOutcomeStatus =
  | "verified"
  | "not_found"
  | "inconclusive"
  | "revoked"
  | "expired"
  | "tampered"
  | "duplicate_claim"
  | "identity_mismatch"
  | "unavailable";

export interface CertificateVerificationResponse {
  status: VerificationOutcomeStatus;
  trust_score: number;
  message: string;
  course_name?: string;
  student_name?: string;
  issue_date?: string;
  issuer?: string;
}

export interface PublicShareVerificationResponse {
  found: boolean;
  message?: string;
  certificate?: {
    id: string;
    title: string;
    issuer: string;
    status: string;
    issueDate: string | null;
    verifiedAt: string;
  };
}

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

export async function computeSha256HexFromBuffer(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function computeFileSha256(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  return computeSha256HexFromBuffer(buffer);
}

export async function computeTextSha256(value: string): Promise<string> {
  const encoded = new TextEncoder().encode(value);
  return computeSha256HexFromBuffer(encoded.buffer);
}

const VALID_SERVER_STATUSES = new Set<VerificationOutcomeStatus>([
  "verified",
  "not_found",
  "inconclusive",
  "revoked",
  "expired",
  "tampered",
  "duplicate_claim",
  "identity_mismatch",
]);

/**
 * Verifies a certificate strictly on the server via Supabase Edge Functions.
 * Fails closed ("unavailable" or "inconclusive") if backend services cannot be reached.
 * Never overrides server verification with client-side localStorage records.
 */
export async function verifyCertificateById(
  certificateId: string,
  options?: {
    userCertificateId?: string;
    fileSha256?: string;
    aiSupportingEvidence?: {
      source?: string;
      ocr_confidence?: number;
      extracted_code_matched?: boolean;
    };
    requireAuthenticated?: boolean;
  }
): Promise<CertificateVerificationResponse> {
  const cleanCode = certificateId.trim();
  if (!cleanCode) {
    return {
      status: "not_found",
      trust_score: 0,
      message: "Certificate ID is required",
    };
  }

  try {
    const payload: Record<string, unknown> = { certificate_id: cleanCode };
    if (options?.userCertificateId) {
      payload.user_certificate_id = options.userCertificateId;
    }
    if (options?.fileSha256) {
      payload.file_sha256 = options.fileSha256;
    }
    if (options?.aiSupportingEvidence) {
      payload.ai_supporting_evidence = options.aiSupportingEvidence;
    }

    const { data, error } = await supabase.functions.invoke("verify-certificate", {
      body: payload,
    });

    if (!error && data && typeof data === "object") {
      const serverStatus = String(data.status || "inconclusive") as VerificationOutcomeStatus;
      if (VALID_SERVER_STATUSES.has(serverStatus)) {
        return {
          status: serverStatus,
          trust_score:
            serverStatus === "verified" && typeof data.trust_score === "number"
              ? data.trust_score
              : 0,
          message:
            typeof data.message === "string" && data.message.trim()
              ? data.message
              : "Verification completed.",
          student_name: data.student_name,
          course_name: data.course_name,
          issue_date: data.issue_date,
        };
      }
      return {
        status: "inconclusive",
        trust_score: 0,
        message: "Verification result could not be conclusively validated.",
      };
    }
  } catch (err) {
    console.warn("verify-certificate edge function unavailable:", err);
  }

  if (options?.requireAuthenticated || options?.userCertificateId) {
    return {
      status: "unavailable",
      trust_score: 0,
      message:
        "Unable to verify certificate: authenticated verification service is unreachable.",
    };
  }

  // Secondary non-PII public lookup only when not mutating a portfolio record
  try {
    const { data, error } = await supabase.functions.invoke("public-verify", {
      body: { certificateId: cleanCode },
    });

    if (!error && data && typeof data === "object") {
      if (data.found && data.certificate) {
        const certStatus = String(data.certificate.status || "").toLowerCase();
        if (certStatus === "verified") {
          return {
            status: "verified",
            trust_score: 100,
            message: "Certificate Verified Successfully",
            course_name: data.certificate.title,
            issuer: data.certificate.issuer,
            issue_date: data.certificate.issueDate ?? undefined,
          };
        }
        if (certStatus === "revoked") {
          return {
            status: "revoked",
            trust_score: 0,
            message: "Certificate was revoked by the issuing institution.",
          };
        }
        if (certStatus === "expired") {
          return {
            status: "expired",
            trust_score: 0,
            message: "Certificate has expired.",
          };
        }
        return {
          status: "inconclusive",
          trust_score: 0,
          message: "Certificate authenticity could not be established.",
        };
      }

      if (data.found === false) {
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

  return {
    status: "unavailable",
    trust_score: 0,
    message:
      "Unable to verify certificate: verification service is currently unreachable.",
  };
}

export async function verifyPublicCertificateLookup(params: {
  certificateId?: string;
  shareToken?: string;
}): Promise<PublicShareVerificationResponse> {
  const body: Record<string, string> = {};
  if (params.shareToken?.trim()) {
    body.shareToken = params.shareToken.trim();
  } else if (params.certificateId?.trim()) {
    body.certificateId = params.certificateId.trim();
  } else {
    return { found: false, message: "Certificate ID or verification token is required." };
  }

  const { data, error } = await supabase.functions.invoke("public-verify", { body });
  if (error || !data || typeof data !== "object") {
    throw error || new Error("Verification service unavailable");
  }
  return data as PublicShareVerificationResponse;
}
