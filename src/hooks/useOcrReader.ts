import { useCallback, useState } from "react";
import {
  readDocumentTextWithOcr,
  type OcrProgress,
  type OcrReadResult,
} from "@/services/ocrReaderService";

export function useOcrReader() {
  const [isReading, setIsReading] = useState(false);
  const [progress, setProgress] = useState<OcrProgress | null>(null);
  const [result, setResult] = useState<OcrReadResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const scanFile = useCallback(async (file: File): Promise<OcrReadResult | null> => {
    setIsReading(true);
    setProgress({ status: "Starting OCR text reader...", progress: 5 });
    setError(null);
    try {
      const data = await readDocumentTextWithOcr(file, (nextProgress) => {
        setProgress(nextProgress);
      });
      setResult(data);
      return data;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not read text from this file.";
      setError(message);
      setResult(null);
      return null;
    } finally {
      setIsReading(false);
    }
  }, []);

  const reset = useCallback(() => {
    setIsReading(false);
    setProgress(null);
    setResult(null);
    setError(null);
  }, []);

  return { isReading, progress, result, error, scanFile, reset };
}
