export interface OcrProgress {
  status: string;
  progress: number;
}

export interface ParsedCertificateFields {
  title?: string;
  issuer?: string;
  certificateCode?: string;
}

export interface OcrReadResult {
  text: string;
  confidence: number | null;
  source: "image-ocr" | "pdf-text" | "pdf-ocr";
  pagesProcessed: number;
  extractedFields: ParsedCertificateFields;
}

const KNOWN_ISSUERS = [
  "Amazon Web Services",
  "LinkedIn Learning",
  "freeCodeCamp",
  "HackerRank",
  "Coursera",
  "Microsoft",
  "Stanford",
  "EduProff",
  "EduProof",
  "Harvard",
  "Udacity",
  "Kaggle",
  "Google",
  "Oracle",
  "Udemy",
  "Cisco",
  "NPTEL",
  "NMIMS",
  "Meta",
  "AWS",
  "IBM",
  "edX",
  "MIT",
  "IIT",
  "NIT",
];

function findKnownIssuer(text: string): string | undefined {
  for (const name of KNOWN_ISSUERS) {
    const pattern = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    const match = text.match(pattern);
    if (match?.[0]) {
      return name;
    }
  }
  return undefined;
}

/**
 * Extracts likely certificate title, issuer, and certificate ID from raw OCR/PDF text.
 */
export function parseCertificateFields(rawText: string): ParsedCertificateFields {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  if (!normalized) return {};

  const lines = normalized
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  let certificateCode: string | undefined;
  const labeledIdMatch = normalized.match(
    /(?:certificate\s*(?:id|no\.?|number|code)|credential\s*(?:id|no\.?|code)|cert(?:ificate)?\s*#)\s*[:#-]?\s*([A-Z0-9][A-Z0-9\-_/]{3,40})/i
  );
  if (labeledIdMatch?.[1]) {
    certificateCode = labeledIdMatch[1].trim();
  } else {
    const standaloneIdMatch = normalized.match(
      /\b((?:EDU|CERT|AWS|COURSE|GCP|AZ|MS|IBM|META|ID)-[A-Z0-9-]{3,32})\b/i
    );
    if (standaloneIdMatch?.[1]) {
      certificateCode = standaloneIdMatch[1].toUpperCase();
    }
  }

  let issuer: string | undefined;
  const labeledIssuerMatch = normalized.match(
    /(?:issued\s+by|provided\s+by|offered\s+by|issuer|organization|institution|university)\s*[:-]\s*([^\n]{2,80})/i
  );
  if (labeledIssuerMatch?.[1]) {
    issuer = labeledIssuerMatch[1].trim();
  } else {
    issuer = findKnownIssuer(normalized);
  }

  let title: string | undefined;
  const labeledTitleMatch = normalized.match(
    /(?:course|program|certification|title|awarded\s+for|completed(?:\s+the)?)\s*[:-]?\s*([^\n]{4,100})/i
  );
  if (labeledTitleMatch?.[1]) {
    const candidate = labeledTitleMatch[1].replace(/^["']|["']$/g, "").trim();
    if (candidate.length >= 4) {
      title = candidate;
    }
  }

  if (!title) {
    const fallbackLine = lines.find(
      (line) =>
        line.length >= 6 &&
        line.length <= 90 &&
        !/^(certificate|this is to certify|proudly presented|awarded to|date|signature|verify)/i.test(line) &&
        (!certificateCode || !line.includes(certificateCode))
    );
    if (fallbackLine) {
      title = fallbackLine;
    }
  }

  return { title, issuer, certificateCode };
}

function isPdfFile(file: File): boolean {
  return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
}

function isImageFile(file: File): boolean {
  return (
    file.type.startsWith("image/") ||
    /\.(png|jpe?g|webp|bmp|gif)$/i.test(file.name)
  );
}

async function runTesseractOcr(
  input: File | HTMLCanvasElement,
  onProgress?: (progress: OcrProgress) => void
): Promise<{ text: string; confidence: number }> {
  const { createWorker } = await import("tesseract.js");
  onProgress?.({ status: "Initializing OCR engine...", progress: 10 });

  const worker = await createWorker("eng", 1, {
    logger: (message) => {
      if (typeof message?.progress === "number") {
        const pct = Math.min(98, Math.max(12, Math.round(message.progress * 100)));
        const label =
          message.status === "recognizing text"
            ? "Reading text with OCR..."
            : message.status || "Loading OCR language data...";
        onProgress?.({ status: label, progress: pct });
      }
    },
  });

  try {
    const result = await worker.recognize(input);
    return {
      text: result.data.text?.trim() || "",
      confidence: typeof result.data.confidence === "number" ? Math.round(result.data.confidence) : 0,
    };
  } finally {
    await worker.terminate();
  }
}

async function extractTextFromPdf(
  file: File,
  onProgress?: (progress: OcrProgress) => void
): Promise<OcrReadResult> {
  onProgress?.({ status: "Loading PDF reader...", progress: 10 });

  const pdfjs = await import("pdfjs-dist");
  const workerModule = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;

  const buffer = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
  const maxPages = Math.min(pdf.numPages, 3);

  const pageTexts: string[] = [];
  for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
    onProgress?.({
      status: `Reading PDF page ${pageNum} of ${maxPages}...`,
      progress: 15 + Math.round((pageNum / maxPages) * 35),
    });
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const strings = content.items
      .map((item) => ("str" in item && typeof item.str === "string" ? item.str : ""))
      .filter(Boolean);
    if (strings.length > 0) {
      pageTexts.push(strings.join(" "));
    }
  }

  const combinedText = pageTexts.join("\n").trim();
  // If the PDF contains embedded selectable text, return it immediately; otherwise OCR the rendered pages.
  if (combinedText.replace(/\s+/g, "").length >= 30) {
    onProgress?.({ status: "Text extraction complete", progress: 100 });
    return {
      text: combinedText,
      confidence: null,
      source: "pdf-text",
      pagesProcessed: maxPages,
      extractedFields: parseCertificateFields(combinedText),
    };
  }

  const ocrPages = Math.min(pdf.numPages, 2);
  const ocrTexts: string[] = [];
  let totalConfidence = 0;

  for (let pageNum = 1; pageNum <= ocrPages; pageNum++) {
    onProgress?.({
      status: `Rendering scanned PDF page ${pageNum} for OCR...`,
      progress: 40 + Math.round(((pageNum - 1) / ocrPages) * 20),
    });
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale: 2.0 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Could not initialize canvas for PDF OCR.");
    }
    await page.render({ canvas, canvasContext: context, viewport }).promise;

    const pageOcr = await runTesseractOcr(canvas, onProgress);
    if (pageOcr.text) {
      ocrTexts.push(pageOcr.text);
    }
    totalConfidence += pageOcr.confidence;
  }

  const finalText = ocrTexts.join("\n\n").trim();
  onProgress?.({ status: "OCR scan complete", progress: 100 });

  return {
    text: finalText,
    confidence: ocrPages > 0 ? Math.round(totalConfidence / ocrPages) : 0,
    source: "pdf-ocr",
    pagesProcessed: ocrPages,
    extractedFields: parseCertificateFields(finalText),
  };
}

/**
 * Extracts text from an uploaded image or PDF using embedded PDF text or Tesseract OCR.
 */
export async function readDocumentTextWithOcr(
  file: File,
  onProgress?: (progress: OcrProgress) => void
): Promise<OcrReadResult> {
  if (isPdfFile(file)) {
    return extractTextFromPdf(file, onProgress);
  }

  if (isImageFile(file)) {
    const result = await runTesseractOcr(file, onProgress);
    onProgress?.({ status: "OCR scan complete", progress: 100 });
    return {
      text: result.text,
      confidence: result.confidence,
      source: "image-ocr",
      pagesProcessed: 1,
      extractedFields: parseCertificateFields(result.text),
    };
  }

  throw new Error("Unsupported file format. Please upload a PDF or image (PNG, JPG, WEBP).");
}
