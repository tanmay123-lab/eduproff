import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Layout } from "@/components/layout/Layout";
import { Upload, FileCheck, AlertCircle, Loader2, Shield } from "lucide-react";
import { MotionReveal, AmbientBackground } from "@/components/ui/motion";
import { useCertificates } from "@/hooks/useCertificates";
import { useAuth } from "@/hooks/useAuth";
import { useOcrReader } from "@/hooks/useOcrReader";
import { OcrTextReaderPanel } from "@/components/ocr/OcrTextReaderPanel";
import { supabase } from "@/integrations/supabase/client";
import {
  computeFileSha256,
  verifyCertificateById,
} from "@/services/certificateVerificationService";
import type { ParsedCertificateFields } from "@/services/ocrReaderService";
import { toast } from "sonner";

const MIME_TO_EXT: Record<string, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
};

const ALLOWED_TYPES = Object.keys(MIME_TO_EXT);

const resolveSafeExtension = (file: File): string | null => {
  if (file.type && MIME_TO_EXT[file.type]) {
    return MIME_TO_EXT[file.type];
  }
  return null;
};

const validateFileType = (file: File): boolean => {
  if (!file.type || !ALLOWED_TYPES.includes(file.type)) {
    toast.error("Please upload a PDF, PNG, or JPG certificate file.");
    return false;
  }
  return true;
};

const Verify = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addCertificate } = useCertificates();
  const [file, setFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (!file || !file.type.startsWith("image/")) {
      setImagePreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setImagePreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const [isVerifying, setIsVerifying] = useState(false);
  const [title, setTitle] = useState("");
  const [issuer, setIssuer] = useState("");
  const [certificateCode, setCertificateCode] = useState("");
  const ocr = useOcrReader();
  const isOcrEnabled = import.meta.env.DEV || import.meta.env.VITE_ENABLE_OCR === "true";

  const MAX_FILE_SIZE = 10 * 1024 * 1024;
  const MAX_TITLE_LENGTH = 200;
  const MAX_ISSUER_LENGTH = 200;
  const MAX_CODE_LENGTH = 100;

  const applyExtractedFields = (fields: ParsedCertificateFields, overwrite = false) => {
    if (fields.title && (overwrite || !title.trim())) {
      setTitle(fields.title.slice(0, MAX_TITLE_LENGTH));
    }
    if (fields.issuer && (overwrite || !issuer.trim())) {
      setIssuer(fields.issuer.slice(0, MAX_ISSUER_LENGTH));
    }
    if (fields.certificateCode && (overwrite || !certificateCode.trim())) {
      setCertificateCode(fields.certificateCode.slice(0, MAX_CODE_LENGTH));
    }
  };

  const processSelectedFile = async (selectedFile: File) => {
    if (!validateFileType(selectedFile)) return;
    if (selectedFile.size > MAX_FILE_SIZE) {
      toast.error("File must be less than 10MB");
      return;
    }
    setFile(selectedFile);
    if (!isOcrEnabled) return;
    const ocrResult = await ocr.scanFile(selectedFile);
    if (ocrResult?.text) {
      applyExtractedFields(ocrResult.extractedFields, false);
      toast.success("OCR text extracted from certificate (supporting hint only)");
    }
  };

  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = () => { setIsDragging(false); };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile) void processSelectedFile(droppedFile);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) void processSelectedFile(selectedFile);
  };

  const uploadCertificateFile = async (fileToUpload: File, certificateId: string): Promise<string | null> => {
    if (!user) return null;
    const safeExt = resolveSafeExtension(fileToUpload);
    if (!safeExt) return null;
    try {
      const filePath = `${user.id}/${certificateId}.${safeExt}`;
      const { error: uploadError } = await supabase.storage
        .from('certificates')
        .upload(filePath, fileToUpload, {
          upsert: false,
          contentType: fileToUpload.type,
        });
      if (uploadError) {
        console.error("Upload error:", uploadError);
        return null;
      }
      return filePath;
    } catch {
      return null;
    }
  };

  const handleVerify = async () => {
    if (!file || !title.trim() || !issuer.trim() || !certificateCode.trim()) {
      toast.error("Please fill in all required fields including certificate code");
      return;
    }
    if (!validateFileType(file)) return;
    if (file.size > MAX_FILE_SIZE) { toast.error("File must be less than 10MB"); return; }
    if (title.trim().length > MAX_TITLE_LENGTH) { toast.error(`Title must be less than ${MAX_TITLE_LENGTH} characters`); return; }
    if (issuer.trim().length > MAX_ISSUER_LENGTH) { toast.error(`Issuer must be less than ${MAX_ISSUER_LENGTH} characters`); return; }
    if (!user) { toast.error("Please log in to upload certificates"); navigate("/auth"); return; }
    if (!user.email_confirmed_at) {
      toast.error("Please verify your email address before submitting certificates.");
      return;
    }

    setIsVerifying(true);
    const cleanCode = certificateCode.trim();

    try {
      const fileSha256 = await computeFileSha256(file);

      // Create pending certificate record first (always server-enforced status='pending')
      const { data: certificate, error } = await addCertificate(
        title.trim(),
        issuer.trim()
      );

      if (error || !certificate) {
        toast.error(error || "Failed to save certificate record");
        return;
      }

      const fileUrl = await uploadCertificateFile(file, certificate.id);
      if (!fileUrl) {
        toast.error("Document upload failed. Verification requires the uploaded file.");
        return;
      }

      const { error: attachError } = await supabase
        .from('certificates')
        .update({ certificate_url: fileUrl, file_sha256: fileSha256 })
        .eq('id', certificate.id)
        .eq('user_id', user.id);

      if (attachError) {
        toast.error("Failed to attach uploaded document for verification.");
        return;
      }

      const verificationResult = await verifyCertificateById(cleanCode, {
        userCertificateId: certificate.id,
        fileSha256,
        aiSupportingEvidence: ocr.result
          ? {
              source: ocr.result.source,
              ocr_confidence: ocr.result.confidence ?? undefined,
              extracted_code_matched:
                ocr.result.extractedFields.certificateCode?.toLowerCase() === cleanCode.toLowerCase(),
            }
          : undefined,
        requireAuthenticated: true,
      });

      const isVerified = verificationResult.status === "verified";
      const statusLabelMap: Record<string, string> = {
        unavailable: "UNAVAILABLE",
        inconclusive: "INCONCLUSIVE",
        revoked: "REVOKED",
        expired: "EXPIRED",
        tampered: "TAMPERED",
        duplicate_claim: "DUPLICATE CLAIM",
        identity_mismatch: "IDENTITY MISMATCH",
        not_found: "NOT FOUND",
      };

      const resultState = {
        trustScore: verificationResult.trust_score,
        status: verificationResult.status,
        statusLabel: statusLabelMap[verificationResult.status] || "NOT VERIFIED",
        explanation: verificationResult.message,
        checks: [
          {
            name: "Institutional Registry & Identity Check",
            passed: isVerified,
            score: verificationResult.trust_score,
            details: verificationResult.message,
          },
        ],
      };

      if (isVerified) {
        navigate("/upload-success", { state: resultState });
      } else {
        navigate("/upload-failed", { state: resultState });
      }
    } catch {
      toast.error("An error occurred during verification");
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <Layout>
      <section className="relative py-16 overflow-hidden">
        <AmbientBackground />
        <div className="container relative z-10 mx-auto px-6">
          <MotionReveal variant="up" className="max-w-lg mx-auto text-center mb-10">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/8 text-primary text-sm font-medium mb-4">
              <Shield className="w-3.5 h-3.5" />
              Certificate Verification
            </div>
            <h1 className="font-display text-2xl md:text-3xl font-bold text-foreground mb-3">
              Verify Your Certificate
            </h1>
            <p className="text-muted-foreground">
              Upload your certificate PDF or image (PNG/JPG) and enter the Certificate ID for server-side verification.
            </p>
          </MotionReveal>
        </div>
      </section>

      <section className="pb-24">
        <div className="container mx-auto px-6">
          <MotionReveal variant="up" delay={100} className="max-w-lg mx-auto">
            {/* Upload Area */}
            <div
              className={`relative border-2 border-dashed rounded-3xl p-10 text-center transition-all ${isDragging
                  ? "border-primary bg-primary/5"
                  : file
                    ? "border-success bg-success/5"
                    : "border-border hover:border-primary/30 hover:bg-secondary/30"
                }`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                onChange={handleFileChange}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
              {file ? (
                <div className="space-y-3">
                  {imagePreviewUrl ? (
                    <div className="mx-auto w-28 h-20 rounded-2xl overflow-hidden border border-border shadow-soft bg-background">
                      <img
                        src={imagePreviewUrl}
                        alt={file.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="w-14 h-14 rounded-2xl bg-success/10 flex items-center justify-center mx-auto">
                      <FileCheck className="w-7 h-7 text-success" />
                    </div>
                  )}
                  <div>
                    <p className="font-medium text-foreground text-sm">{file.name}</p>
                    <p className="text-xs text-muted-foreground">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="rounded-full"
                    onClick={(e) => {
                      e.stopPropagation();
                      setFile(null);
                      ocr.reset();
                    }}
                  >
                    Change file
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="w-14 h-14 rounded-2xl bg-primary/8 flex items-center justify-center mx-auto">
                    <Upload className="w-7 h-7 text-primary" />
                  </div>
                  <div>
                    <p className="font-medium text-foreground text-sm">Drop your certificate PDF or image here</p>
                    <p className="text-xs text-muted-foreground">
                      or click to browse (PDF, PNG, JPG{isOcrEnabled ? " — OCR enabled" : ""}, max 10MB)
                    </p>
                  </div>
                </div>
              )}
            </div>

            {isOcrEnabled && (
              <OcrTextReaderPanel
                isReading={ocr.isReading}
                progress={ocr.progress}
                result={ocr.result}
                error={ocr.error}
                onRescan={file ? () => void ocr.scanFile(file) : undefined}
                onApplyFields={(fields) => {
                  applyExtractedFields(fields, true);
                  toast.success("Certificate fields updated from OCR");
                }}
              />
            )}

            {/* Form */}
            <div className="mt-6 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="title" className="text-sm font-medium">
                  Certificate Title * <span className="text-muted-foreground text-xs">({title.length}/{MAX_TITLE_LENGTH})</span>
                </Label>
                <Input id="title" placeholder="e.g., Full Stack Web Development" value={title} onChange={(e) => setTitle(e.target.value.slice(0, MAX_TITLE_LENGTH))} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="issuer" className="text-sm font-medium">
                  Issuing Organization * <span className="text-muted-foreground text-xs">({issuer.length}/{MAX_ISSUER_LENGTH})</span>
                </Label>
                <Input id="issuer" placeholder="e.g., Coursera, AWS, Google" value={issuer} onChange={(e) => setIssuer(e.target.value.slice(0, MAX_ISSUER_LENGTH))} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="certificateCode" className="text-sm font-medium">
                  Certificate ID * <span className="text-muted-foreground text-xs">({certificateCode.length}/{MAX_CODE_LENGTH})</span>
                </Label>
                <Input id="certificateCode" placeholder="e.g., EDU-2025-001" value={certificateCode} onChange={(e) => setCertificateCode(e.target.value.slice(0, MAX_CODE_LENGTH))} />
                <p className="text-xs text-muted-foreground">Enter the Certificate ID issued by your institution</p>
              </div>
            </div>

            {/* Info */}
            <div className="mt-6 p-4 rounded-2xl bg-secondary/50 border border-border">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-muted-foreground flex-shrink-0 mt-0.5" />
                <p className="text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">
                    Cryptographic &amp; Registry Verification.
                  </span>{" "}
                  Your file SHA-256 hash and credential ID are validated server-side against institutional records.
                </p>
              </div>
            </div>

            {/* Verify Button */}
            <Button
              size="lg"
              className="w-full mt-6"
              onClick={handleVerify}
              disabled={!file || !title || !issuer || !certificateCode || isVerifying}
            >
              {isVerifying ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Verifying...
                </>
              ) : (
                <>
                  <Shield className="w-4 h-4" />
                  Verify Certificate
                </>
              )}
            </Button>

            {/* Trust Badges */}
            <div className="mt-6 flex items-center justify-center gap-6 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <FileCheck className="w-3.5 h-3.5 text-success" />
                Secure Upload
              </span>
              <span className="flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-primary" />
                Server Verified
              </span>
            </div>
          </MotionReveal>
        </div>
      </section>
    </Layout>
  );
};

export default Verify;
