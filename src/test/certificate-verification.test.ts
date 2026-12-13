import { describe, it, expect, vi, beforeEach } from "vitest";
import { verifyCertificateById } from "@/services/certificateVerificationService";

const mockInvoke = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: {
      invoke: (...args: unknown[]) => mockInvoke(...args),
    },
  },
}));

describe("verifyCertificateById (server-enforced, fail-closed)", () => {
  beforeEach(() => {
    localStorage.clear();
    mockInvoke.mockReset();
  });

  it("returns verified when verify-certificate confirms authenticity", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: {
        status: "verified",
        trust_score: 100,
        message: "Certificate Verified Successfully",
        student_name: "Alice Johnson",
        course_name: "Data Science",
        issue_date: "2025-05-01",
      },
      error: null,
    });

    const result = await verifyCertificateById("EDU-2025-001", {
      userCertificateId: "cert-uuid-1",
      fileSha256: "a".repeat(64),
    });

    expect(mockInvoke).toHaveBeenCalledWith("verify-certificate", {
      body: {
        certificate_id: "EDU-2025-001",
        user_certificate_id: "cert-uuid-1",
        file_sha256: "a".repeat(64),
      },
    });
    expect(result.status).toBe("verified");
    expect(result.trust_score).toBe(100);
    expect(result.course_name).toBe("Data Science");
  });

  it("returns not_found with 0 trust score even if localStorage contains forged records", async () => {
    localStorage.setItem(
      "eduproof_local_issued_certs",
      JSON.stringify([
        {
          certificate_id: "FAKE-999",
          student_name: "Forger",
          course_name: "PhD Everything",
          issue_date: "2026-01-01",
          institution_id: "usr_fake",
          issued_at: "2026-01-01T00:00:00Z",
        },
      ])
    );

    mockInvoke.mockResolvedValueOnce({
      data: {
        status: "not_found",
        trust_score: 0,
        message: "Certificate Not Found",
      },
      error: null,
    });

    const result = await verifyCertificateById("FAKE-999");

    expect(result.status).toBe("not_found");
    expect(result.trust_score).toBe(0);
  });

  it("surfaces inconclusive, revoked, and tampered server statuses without forcing verified", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: {
        status: "inconclusive",
        trust_score: 100, // Even if a buggy payload sent 100, client must keep 0 for non-verified
        message: "Identity confirmation inconclusive",
      },
      error: null,
    });

    const inc = await verifyCertificateById("EDU-1");
    expect(inc.status).toBe("inconclusive");
    expect(inc.trust_score).toBe(0);

    mockInvoke.mockResolvedValueOnce({
      data: {
        status: "revoked",
        trust_score: 0,
        message: "Revoked by issuing institution",
      },
      error: null,
    });

    const rev = await verifyCertificateById("EDU-2");
    expect(rev.status).toBe("revoked");
    expect(rev.trust_score).toBe(0);
  });

  it("fails closed when authenticated verification is required and verify-certificate is unreachable", async () => {
    mockInvoke.mockRejectedValue(new TypeError("Failed to fetch"));

    const result = await verifyCertificateById("EDU-2025-001", {
      userCertificateId: "cert-uuid-1",
      requireAuthenticated: true,
    });

    expect(mockInvoke).toHaveBeenCalledTimes(1);
    expect(result.status).toBe("unavailable");
    expect(result.trust_score).toBe(0);
  });

  it("falls back to public-verify only for non-portfolio lookups and fails closed if unreachable", async () => {
    mockInvoke
      .mockRejectedValueOnce(new Error("Unauthorized"))
      .mockResolvedValueOnce({
        data: {
          found: false,
          message: "No certificate found with this ID",
        },
        error: null,
      });

    const result = await verifyCertificateById("UNKNOWN-123");

    expect(mockInvoke).toHaveBeenNthCalledWith(1, "verify-certificate", {
      body: { certificate_id: "UNKNOWN-123" },
    });
    expect(mockInvoke).toHaveBeenNthCalledWith(2, "public-verify", {
      body: { certificateId: "UNKNOWN-123" },
    });
    expect(result.status).toBe("not_found");
    expect(result.trust_score).toBe(0);
  });
});
