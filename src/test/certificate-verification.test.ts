import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  verifyCertificateById,
  saveLocalIssuedCertificate,
} from "@/services/certificateVerificationService";

const mockInvoke = vi.fn();
const mockMaybeSingle = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: {
      invoke: (...args: unknown[]) => mockInvoke(...args),
    },
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: (...args: unknown[]) => mockMaybeSingle(...args),
    })),
  },
}));

describe("verifyCertificateById", () => {
  beforeEach(() => {
    localStorage.clear();
    mockInvoke.mockReset();
    mockMaybeSingle.mockReset();
    mockMaybeSingle.mockResolvedValue({ data: null, error: null });
  });

  it("returns verified when verify-certificate succeeds, even for local fallback users", async () => {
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

    const result = await verifyCertificateById("EDU-2025-001", { isLocalUser: true });

    expect(mockInvoke).toHaveBeenCalledWith("verify-certificate", {
      body: { certificate_id: "EDU-2025-001" },
    });
    expect(result.status).toBe("verified");
    expect(result.trust_score).toBe(100);
    expect(result.course_name).toBe("Data Science");
  });

  it("returns not_found with 0 trust score when verify-certificate does not find the ID", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: {
        status: "not_found",
        trust_score: 0,
        message: "Certificate Not Found",
      },
      error: null,
    });

    const result = await verifyCertificateById("FAKE-999", { isLocalUser: true });

    expect(result.status).toBe("not_found");
    expect(result.trust_score).toBe(0);
  });

  it("falls back to public-verify when verify-certificate is unavailable", async () => {
    mockInvoke
      .mockRejectedValueOnce(new Error("Function not deployed"))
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

  it("never returns a false-positive verified result when backend is unreachable", async () => {
    mockInvoke.mockRejectedValue(new TypeError("Failed to fetch"));

    const result = await verifyCertificateById("ANY-RANDOM-ID", { isLocalUser: true });

    expect(result.status).toBe("unavailable");
    expect(result.trust_score).toBe(0);
  });

  it("verifies locally issued certificates and rejects non-matching IDs offline", async () => {
    mockInvoke.mockRejectedValue(new TypeError("Failed to fetch"));

    saveLocalIssuedCertificate({
      certificate_id: "EDU-LOCAL-101",
      student_name: "Tanmay",
      course_name: "B.Tech CS",
      issue_date: "2026-01-15",
      institution_id: "usr_inst_1",
    });

    const validResult = await verifyCertificateById("EDU-LOCAL-101", { isLocalUser: true });
    expect(validResult.status).toBe("verified");
    expect(validResult.trust_score).toBe(100);

    const invalidResult = await verifyCertificateById("EDU-FAKE-404", { isLocalUser: true });
    expect(invalidResult.status).toBe("not_found");
    expect(invalidResult.trust_score).toBe(0);
  });
});
