import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import jsPDF from "jspdf";
import DOMPurify from "dompurify";

const {
  mockVerifyCertificateById,
  mockUseAuth,
  mockUseCertificates,
  mockStorageUpload,
  mockStorageCreateSignedUrl,
  mockCertificatesUpdate,
  mockSharesInsert,
  mockToastSuccess,
  mockToastError,
} = vi.hoisted(() => ({
  mockVerifyCertificateById: vi.fn(),
  mockUseAuth: vi.fn(),
  mockUseCertificates: vi.fn(),
  mockStorageUpload: vi.fn(),
  mockStorageCreateSignedUrl: vi.fn(),
  mockCertificatesUpdate: vi.fn(),
  mockSharesInsert: vi.fn(),
  mockToastSuccess: vi.fn(),
  mockToastError: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: {
    success: (...args: unknown[]) => mockToastSuccess(...args),
    error: (...args: unknown[]) => mockToastError(...args),
    info: vi.fn(),
  },
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
    },
    storage: {
      from: vi.fn(() => ({
        upload: mockStorageUpload,
        createSignedUrl: mockStorageCreateSignedUrl,
      })),
    },
    from: vi.fn((table: string) => {
      if (table === "certificates") {
        return {
          update: mockCertificatesUpdate,
        };
      }
      if (table === "verification_shares") {
        return {
          insert: mockSharesInsert,
        };
      }
      return {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockResolvedValue({ data: [], error: null }),
      };
    }),
    functions: {
      invoke: mockVerifyCertificateById,
    },
  },
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("@/hooks/useCertificates", () => ({
  useCertificates: () => mockUseCertificates(),
}));

vi.mock("@/hooks/useOcrReader", () => ({
  useOcrReader: () => ({
    scanFile: vi.fn().mockResolvedValue(null),
    isReading: false,
    progress: 0,
    statusMessage: "",
    result: null,
    error: null,
    reset: vi.fn(),
  }),
}));

vi.mock("@/services/certificateVerificationService", async () => {
  const actual = await vi.importActual<typeof import("@/services/certificateVerificationService")>(
    "@/services/certificateVerificationService"
  );
  return {
    ...actual,
    verifyCertificateById: (...args: unknown[]) => mockVerifyCertificateById(...args),
  };
});

import GenerateCV from "@/pages/GenerateCV";
import Verify from "@/pages/Verify";
import { CertificateCard } from "@/components/student/CertificateCard";

describe("Independent Audit Phase 1-4 Regression & Integration Checks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      user: {
        id: "00000000-0000-0000-0000-000000000001",
        email: "candidate@example.edu",
        email_confirmed_at: "2026-12-01T00:00:00Z",
      },
      role: "candidate",
      loading: false,
      recovering: false,
      session: null,
    });
    mockUseCertificates.mockReturnValue({
      certificates: [
        {
          id: "cert-verified-1",
          user_id: "00000000-0000-0000-0000-000000000001",
          title: "Cloud Security Specialist",
          issuer: "EduProff Institute",
          certificate_code: "CERT-2026-001",
          issue_date: "2026-05-01",
          verification_status: "verified",
          trust_score: 98,
          verification_message: "Verified",
          verified_at: "2026-05-02T00:00:00Z",
          certificate_url:
            "00000000-0000-0000-0000-000000000001/11111111-1111-1111-1111-111111111111.pdf",
          file_sha256: "a".repeat(64),
          created_at: "2026-05-01T00:00:00Z",
          updated_at: "2026-05-02T00:00:00Z",
        },
      ],
      loading: false,
      addCertificate: vi.fn().mockResolvedValue({
        data: { id: "11111111-1111-1111-1111-111111111111" },
        error: null,
      }),
    });
  });

  it("generates a real unmocked PDF via jsPDF compatible with patched DOMPurify", () => {
    const sanitized = DOMPurify.sanitize('<img src=x onerror="alert(1)"><p>Verified Credential</p>');
    expect(sanitized).not.toContain("onerror");
    expect(sanitized).toContain("Verified Credential");

    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text("Ada Lovelace", 20, 20);
    doc.setFontSize(12);
    doc.text("Verified Credential: Cloud Security Specialist", 20, 35);

    const bytes = new Uint8Array(doc.output("arraybuffer"));
    const header = new TextDecoder().decode(bytes.slice(0, 8));
    const fullText = new TextDecoder().decode(bytes);

    expect(header).toMatch(/^%PDF-1\./);
    expect(fullText).toContain("%%EOF");
    expect(bytes.byteLength).toBeGreaterThan(500);
  });

  it("executes GenerateCV PDF export handler cleanly end-to-end with verified certificates", async () => {
    const exportedPdfPath = path.resolve(process.cwd(), "Ada_Lovelace_CV.pdf");
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:http://localhost/test-cv");
    const revokeObjectUrlSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    try {
      render(
        <MemoryRouter>
          <GenerateCV />
        </MemoryRouter>
      );

      expect(screen.getByText(/Cloud Security Specialist/i)).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText(/Full Name/i), {
        target: { value: "Ada Lovelace" },
      });

      const downloadBtn = screen.getByRole("button", { name: /Download CV as PDF/i });
      fireEvent.click(downloadBtn);

      await waitFor(() => {
        expect(mockToastSuccess).toHaveBeenCalledWith("CV generated successfully!");
      });
      expect(mockToastError).not.toHaveBeenCalled();

      if (fs.existsSync(exportedPdfPath)) {
        const exportedBytes = fs.readFileSync(exportedPdfPath, "utf8");
        expect(exportedBytes.startsWith("%PDF-1.")).toBe(true);
        expect(exportedBytes).toContain("%%EOF");
        const compact = exportedBytes.split("\0").join("").replace(/\s+/g, "");
        expect(compact).toContain("EduProffInstitute");
        expect(compact).toContain("jsPDF4.2.1");
      }
    } finally {
      fs.rmSync(exportedPdfPath, { force: true });
      createObjectUrlSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      anchorClickSpy.mockRestore();
    }
  });

  it("renders CertificateCard PDF preview link with safe signed HTTPS URL and creates hashed share token", async () => {
    mockStorageCreateSignedUrl.mockResolvedValue({
      data: {
        signedUrl:
          "https://example.supabase.co/storage/v1/object/sign/certificates/test.pdf?token=abc",
      },
      error: null,
    });
    mockSharesInsert.mockResolvedValue({ error: null });

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    render(
      <MemoryRouter>
        <CertificateCard
          certificate={{
            id: "cert-verified-1",
            user_id: "00000000-0000-0000-0000-000000000001",
            title: "Cloud Security Specialist",
            issuer: "EduProff Institute",
            certificate_code: "CERT-2026-001",
            issue_date: "2026-05-01",
            verification_status: "verified",
            trust_score: 98,
            verification_message: "Verified",
            verified_at: "2026-05-02T00:00:00Z",
            certificate_url:
              "00000000-0000-0000-0000-000000000001/11111111-1111-1111-1111-111111111111.pdf",
            file_sha256: "a".repeat(64),
            created_at: "2026-05-01T00:00:00Z",
            updated_at: "2026-05-02T00:00:00Z",
          }}
        />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("link", { name: /View PDF/i })).toHaveAttribute(
        "href",
        "https://example.supabase.co/storage/v1/object/sign/certificates/test.pdf?token=abc"
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /Create Share Link/i }));

    await waitFor(() => {
      expect(mockSharesInsert).toHaveBeenCalledTimes(1);
    });
    const insertedShare = mockSharesInsert.mock.calls[0][0];
    expect(insertedShare.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(insertedShare.token_prefix).toHaveLength(8);
  });

  it("fails closed on Verify page when Storage document upload fails", async () => {
    mockStorageUpload.mockResolvedValue({
      data: null,
      error: { message: "Storage upload blocked" },
    });

    const { container } = render(
      <MemoryRouter>
        <Verify />
      </MemoryRouter>
    );

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
    const file = new File([pdfBytes], "cert.pdf", { type: "application/pdf" });
    Object.defineProperty(file, "arrayBuffer", {
      value: async () => pdfBytes.buffer,
    });

    fireEvent.change(fileInput, { target: { files: [file] } });
    fireEvent.change(screen.getByLabelText(/Certificate Title/i), {
      target: { value: "Cloud Security" },
    });
    fireEvent.change(screen.getByLabelText(/Issuing Organization/i), {
      target: { value: "EduProff" },
    });
    fireEvent.change(screen.getByLabelText(/Certificate ID/i), {
      target: { value: "CERT-2026-001" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Verify Certificate/i }));

    await waitFor(() => {
      expect(mockStorageUpload).toHaveBeenCalled();
    });

    expect(mockToastError).toHaveBeenCalledWith(
      "Document upload failed. Verification requires the uploaded file."
    );
    expect(mockCertificatesUpdate).not.toHaveBeenCalled();
    expect(mockVerifyCertificateById).not.toHaveBeenCalled();
  });

  it("verifies Phase 2/3 SQL and Edge Function hardening invariants on disk", () => {
    const repoRoot = path.resolve(__dirname, "../..");
    const migrationSql = fs.readFileSync(
      path.join(repoRoot, "supabase/migrations/20261213000000_comprehensive_security_remediation.sql"),
      "utf8"
    );
    const verifyFn = fs.readFileSync(
      path.join(repoRoot, "supabase/functions/verify-certificate/index.ts"),
      "utf8"
    );
    const publicVerifyFn = fs.readFileSync(
      path.join(repoRoot, "supabase/functions/public-verify/index.ts"),
      "utf8"
    );

    expect(migrationSql).toContain(
      "REVOKE EXECUTE ON FUNCTION public.increment_rate_limit(TEXT, BIGINT, INT) FROM PUBLIC;"
    );
    expect(migrationSql).toContain(
      "REVOKE EXECUTE ON FUNCTION public.increment_rate_limit(TEXT, BIGINT, INT) FROM anon, authenticated;"
    );
    expect(migrationSql).toContain("REVOKE EXECUTE ON FUNCTION public.get_user_role(UUID) FROM PUBLIC;");
    expect(migrationSql).toContain("REVOKE EXECUTE ON FUNCTION public.get_user_role(UUID) FROM anon;");
    expect(migrationSql).toContain("REVOKE EXECUTE ON FUNCTION public.is_email_verified(UUID) FROM PUBLIC;");
    expect(migrationSql).toContain("REVOKE EXECUTE ON FUNCTION public.is_email_verified(UUID) FROM anon;");
    expect(migrationSql).toContain("REVOKE EXECUTE ON FUNCTION public.mark_message_as_read(UUID) FROM PUBLIC;");
    expect(migrationSql).toContain("REVOKE EXECUTE ON FUNCTION public.mark_message_as_read(UUID) FROM anon;");
    expect(migrationSql).toContain(
      "REVOKE EXECUTE ON FUNCTION public.consume_verification_share(TEXT, TEXT) FROM PUBLIC;"
    );
    expect(migrationSql).toContain(
      "REVOKE EXECUTE ON FUNCTION public.consume_verification_share(TEXT, TEXT) FROM anon, authenticated;"
    );
    expect(migrationSql).toContain("CREATE TRIGGER trg_protect_user_roles_mutations");
    expect(migrationSql).toContain("CREATE TRIGGER trg_protect_consent_immutability");
    expect(migrationSql).toContain("CREATE TRIGGER trg_protect_share_immutability");
    expect(migrationSql).toContain("CREATE TRIGGER trg_propagate_issued_certificate_revocation");
    expect(migrationSql).toContain("ON DELETE SET NULL");

    expect(verifyFn).toContain('.from("certificates")');
    expect(verifyFn).toContain(".download(");
    expect(verifyFn).toContain("hasAllowedMagicBytes");
    expect(verifyFn).toContain("sha256BytesHex");
    expect(verifyFn).not.toContain('.from("profiles")');
    expect(verifyFn).toContain('.eq("verification_status", "pending")');
    expect(verifyFn).toContain("23505");

    expect(publicVerifyFn).toContain('.rpc("consume_verification_share"');
  });
});
