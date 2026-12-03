import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Copy, Check, ScanText, Sparkles, Loader2, RefreshCw } from "lucide-react";
import type { OcrProgress, OcrReadResult } from "@/services/ocrReaderService";

interface OcrTextReaderPanelProps {
  isReading: boolean;
  progress: OcrProgress | null;
  result: OcrReadResult | null;
  error: string | null;
  onRescan?: () => void;
  onApplyFields?: (fields: OcrReadResult["extractedFields"]) => void;
}

const SOURCE_LABELS: Record<OcrReadResult["source"], string> = {
  "image-ocr": "Image OCR",
  "pdf-text": "PDF Text Reader",
  "pdf-ocr": "Scanned PDF OCR",
};

export function OcrTextReaderPanel({
  isReading,
  progress,
  result,
  error,
  onRescan,
  onApplyFields,
}: OcrTextReaderPanelProps) {
  const [copied, setCopied] = useState(false);

  if (!isReading && !result && !error) return null;

  const handleCopy = async () => {
    if (!result?.text) return;
    try {
      await navigator.clipboard.writeText(result.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const hasDetectedFields = Boolean(
    result?.extractedFields.title ||
      result?.extractedFields.issuer ||
      result?.extractedFields.certificateCode
  );

  return (
    <div className="mt-5 rounded-2xl border border-primary/20 bg-card/90 p-4 shadow-soft space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
            {isReading ? (
              <Loader2 className="w-4 h-4 text-primary animate-spin" />
            ) : (
              <ScanText className="w-4 h-4 text-primary" />
            )}
          </div>
          <span className="text-sm font-semibold text-foreground">OCR Text Reader</span>
          {result && (
            <Badge variant="secondary" className="text-[11px] font-medium">
              {SOURCE_LABELS[result.source]}
              {result.confidence !== null ? ` · ${result.confidence}% confidence` : ""}
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2">
          {result?.text && !isReading && (
            <Button type="button" variant="ghost" size="sm" onClick={handleCopy} className="h-7 px-2.5 text-xs">
              {copied ? <Check className="w-3.5 h-3.5 mr-1 text-success" /> : <Copy className="w-3.5 h-3.5 mr-1" />}
              {copied ? "Copied" : "Copy Text"}
            </Button>
          )}
          {onRescan && !isReading && (
            <Button type="button" variant="outline" size="sm" onClick={onRescan} className="h-7 px-2.5 text-xs">
              <RefreshCw className="w-3 h-3 mr-1" />
              Re-scan
            </Button>
          )}
        </div>
      </div>

      {isReading && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{progress?.status || "Reading document text..."}</span>
            <span>{progress?.progress ?? 10}%</span>
          </div>
          <Progress value={progress?.progress ?? 10} className="h-2" />
        </div>
      )}

      {error && !isReading && (
        <p className="text-xs text-destructive bg-destructive/10 rounded-xl px-3 py-2">
          {error}
        </p>
      )}

      {result && !isReading && (
        <>
          {hasDetectedFields && (
            <div className="rounded-xl bg-primary/5 border border-primary/15 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-foreground flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-primary" />
                  Detected Certificate Details
                </span>
                {onApplyFields && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-7 px-2.5 text-xs"
                    onClick={() => onApplyFields(result.extractedFields)}
                  >
                    Auto-fill Fields
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                {result.extractedFields.certificateCode && (
                  <span className="bg-background px-2 py-0.5 rounded-md border border-border">
                    ID: <strong className="text-foreground">{result.extractedFields.certificateCode}</strong>
                  </span>
                )}
                {result.extractedFields.title && (
                  <span className="bg-background px-2 py-0.5 rounded-md border border-border truncate max-w-[260px]">
                    Title: <strong className="text-foreground">{result.extractedFields.title}</strong>
                  </span>
                )}
                {result.extractedFields.issuer && (
                  <span className="bg-background px-2 py-0.5 rounded-md border border-border">
                    Issuer: <strong className="text-foreground">{result.extractedFields.issuer}</strong>
                  </span>
                )}
              </div>
            </div>
          )}

          {result.text ? (
            <div className="rounded-xl border border-border bg-muted/40 p-3 max-h-44 overflow-y-auto">
              <pre className="whitespace-pre-wrap break-words font-mono text-xs text-foreground leading-relaxed">
                {result.text}
              </pre>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              No readable text was detected in this file. Try a clearer image or enter details manually.
            </p>
          )}
        </>
      )}
    </div>
  );
}
