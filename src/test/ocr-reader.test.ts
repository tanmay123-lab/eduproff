import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  parseCertificateFields,
  readDocumentTextWithOcr,
} from "@/services/ocrReaderService";

const mockRecognize = vi.fn();
const mockTerminate = vi.fn();

vi.mock("tesseract.js", () => ({
  createWorker: vi.fn(async () => ({
    recognize: (...args: unknown[]) => mockRecognize(...args),
    terminate: () => mockTerminate(),
  })),
}));

describe("parseCertificateFields", () => {
  it("extracts certificate ID, issuer, and course title from labeled certificate text", () => {
    const sample = `
      Certificate of Completion
      Course: Full Stack Web Development
      Issued by: Coursera
      Certificate ID: EDU-2025-001
    `;
    const fields = parseCertificateFields(sample);
    expect(fields.certificateCode).toBe("EDU-2025-001");
    expect(fields.issuer).toBe("Coursera");
    expect(fields.title).toBe("Full Stack Web Development");
  });

  it("detects standalone prefix codes and known issuers", () => {
    const sample = `
      AWS Certified Solutions Architect
      Amazon Web Services
      Credential Reference AWS-98765
    `;
    const fields = parseCertificateFields(sample);
    expect(fields.certificateCode).toBe("AWS-98765");
    expect(fields.issuer).toBe("Amazon Web Services");
    expect(fields.title).toBe("AWS Certified Solutions Architect");
  });
});

describe("readDocumentTextWithOcr", () => {
  beforeEach(() => {
    mockRecognize.mockReset();
    mockTerminate.mockReset();
  });

  it("reads text from an uploaded certificate image using Tesseract OCR", async () => {
    mockRecognize.mockResolvedValueOnce({
      data: {
        text: "Course: Cloud Architecture\nIssued by: Google\nCertificate ID: EDU-2026-777",
        confidence: 92.4,
      },
    });
    mockTerminate.mockResolvedValueOnce({});

    const file = new File(["fake-image-bytes"], "cert.png", { type: "image/png" });
    const result = await readDocumentTextWithOcr(file);

    expect(result.source).toBe("image-ocr");
    expect(result.confidence).toBe(92);
    expect(result.extractedFields.certificateCode).toBe("EDU-2026-777");
    expect(result.extractedFields.issuer).toBe("Google");
    expect(mockTerminate).toHaveBeenCalledTimes(1);
  });

  it("rejects unsupported file formats", async () => {
    const file = new File(["plain text"], "notes.txt", { type: "text/plain" });
    await expect(readDocumentTextWithOcr(file)).rejects.toThrow("Unsupported file format");
  });
});
