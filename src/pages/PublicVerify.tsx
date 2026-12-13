import { useState, useEffect, useRef, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { Layout } from "@/components/layout/Layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Search, CheckCircle, XCircle, Clock, Shield, Award, Building, Calendar, ScanText } from "lucide-react";
import { MotionReveal, AmbientBackground } from "@/components/ui/motion";
import { OcrTextReaderPanel } from "@/components/ocr/OcrTextReaderPanel";
import { useOcrReader } from "@/hooks/useOcrReader";
import {
  verifyPublicCertificateLookup,
  type PublicShareVerificationResponse,
} from "@/services/certificateVerificationService";
import { useToast } from "@/hooks/use-toast";

export default function PublicVerify() {
  const [searchParams] = useSearchParams();
  const [certificateId, setCertificateId] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<PublicShareVerificationResponse | null>(null);
  const [ocrFile, setOcrFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const ocr = useOcrReader();
  const isOcrEnabled = import.meta.env.DEV || import.meta.env.VITE_ENABLE_OCR === "true";
  const { toast } = useToast();

  const handleOcrFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setOcrFile(file);
    const ocrResult = await ocr.scanFile(file);
    if (ocrResult?.extractedFields.certificateCode) {
      setCertificateId(ocrResult.extractedFields.certificateCode);
    }
  };

  const runLookup = useCallback(async (params: { certificateId?: string; shareToken?: string }) => {
    setIsLoading(true);
    setResult(null);

    try {
      const data = await verifyPublicCertificateLookup(params);
      setResult(data);
    } catch {
      toast({
        title: "Verification unavailable",
        description: "Unable to reach verification service. Please try again shortly.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const tokenFromUrl = searchParams.get("token");
    const idFromUrl = searchParams.get("id");
    if (tokenFromUrl) {
      void runLookup({ shareToken: tokenFromUrl });
    } else if (idFromUrl) {
      setCertificateId(idFromUrl);
      void runLookup({ certificateId: idFromUrl });
    }
  }, [searchParams, runLookup]);

  const handleVerify = () => {
    if (!certificateId.trim()) {
      toast({
        title: "Enter Certificate ID",
        description: "Please enter a certificate ID to verify.",
        variant: "destructive",
      });
      return;
    }
    void runLookup({ certificateId: certificateId.trim() });
  };

  const getStatusConfig = (status: string) => {
    switch (status) {
      case "verified":
        return {
          icon: CheckCircle,
          label: "Verified",
          variant: "default" as const,
          color: "text-green-600",
          bgColor: "bg-green-50 dark:bg-green-950/30",
          borderColor: "border-green-200 dark:border-green-800",
        };
      case "revoked":
      case "expired":
      case "failed":
        return {
          icon: XCircle,
          label: status === "revoked" ? "Revoked" : status === "expired" ? "Expired" : "Verification Failed",
          variant: "destructive" as const,
          color: "text-destructive",
          bgColor: "bg-red-50 dark:bg-red-950/30",
          borderColor: "border-red-200 dark:border-red-800",
        };
      default:
        return {
          icon: Clock,
          label: "Inconclusive / Pending",
          variant: "secondary" as const,
          color: "text-amber-600",
          bgColor: "bg-amber-50 dark:bg-amber-950/30",
          borderColor: "border-amber-200 dark:border-amber-800",
        };
    }
  };

  return (
    <Layout>
      <div className="relative min-h-[calc(100vh-4rem)] bg-gradient-to-b from-background to-secondary/20 py-12 overflow-hidden">
        <AmbientBackground />
        <div className="container relative z-10 mx-auto px-4 max-w-2xl">
          <MotionReveal variant="up" className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl gradient-hero mb-4 shadow-glow-primary animate-float-slow">
              <Shield className="w-8 h-8 text-primary-foreground" />
            </div>
            <h1 className="text-3xl md:text-4xl font-display font-bold text-foreground mb-2">
              Verify Certificate
            </h1>
            <p className="text-muted-foreground max-w-md mx-auto">
              Enter an institutional certificate ID or open a candidate&apos;s scoped verification link.
            </p>
          </MotionReveal>

          <MotionReveal variant="scale" delay={100}>
            <Card className="mb-6 shadow-lg">
              <CardHeader>
                <CardTitle className="text-lg">Certificate Lookup</CardTitle>
                <CardDescription>
                  Enter the institutional Certificate ID (privacy-preserving lookup)
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex gap-3">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      placeholder="e.g., EDU-2025-001"
                      value={certificateId}
                      onChange={(e) => setCertificateId(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleVerify()}
                      className="pl-10"
                    />
                  </div>
                  <Button
                    onClick={handleVerify}
                    disabled={isLoading}
                    className="gradient-hero text-primary-foreground shadow-glow-primary"
                  >
                    {isLoading ? "Verifying..." : "Verify"}
                  </Button>
                </div>
                {isOcrEnabled && (
                  <>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border/60">
                      <p className="text-xs text-muted-foreground">
                        Have a certificate PDF or image? Scan it with OCR to extract its text and ID.
                      </p>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg"
                        onChange={handleOcrFileChange}
                        className="hidden"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={ocr.isReading}
                      >
                        <ScanText className="w-4 h-4 mr-1.5" />
                        {ocr.isReading ? "Scanning..." : "Scan with OCR"}
                      </Button>
                    </div>

                    <OcrTextReaderPanel
                      isReading={ocr.isReading}
                      progress={ocr.progress}
                      result={ocr.result}
                      error={ocr.error}
                      onRescan={ocrFile ? () => void ocr.scanFile(ocrFile) : undefined}
                      onApplyFields={(fields) => {
                        if (fields.certificateCode) {
                          setCertificateId(fields.certificateCode);
                        }
                      }}
                    />
                  </>
                )}
              </CardContent>
            </Card>
          </MotionReveal>

          {result && (
            <Card className={`shadow-lg transition-all duration-300 animate-fade-in-up ${result.found && result.certificate
                ? getStatusConfig(result.certificate.status).bgColor + " " + getStatusConfig(result.certificate.status).borderColor
                : "bg-muted/50"
              }`}>
              <CardContent className="pt-6">
                {result.found && result.certificate ? (
                  <div className="space-y-6">
                    {(() => {
                      const config = getStatusConfig(result.certificate.status);
                      const StatusIcon = config.icon;
                      return (
                        <div className={`flex items-center gap-3 p-4 rounded-lg ${config.bgColor} border ${config.borderColor}`}>
                          <StatusIcon className={`w-8 h-8 ${config.color}`} />
                          <div>
                            <Badge variant={config.variant} className="mb-1">
                              {config.label}
                            </Badge>
                            <p className="text-sm text-muted-foreground">
                              {result.certificate.status === "verified"
                                ? "This certificate has been verified by EduProof"
                                : result.certificate.status === "revoked"
                                ? "This certificate was revoked by the issuing institution"
                                : result.certificate.status === "expired"
                                ? "This certificate has expired"
                                : "This certificate could not be verified"
                              }
                            </p>
                          </div>
                        </div>
                      );
                    })()}

                    <div className="space-y-4">
                      <div className="flex items-start gap-3">
                        <Award className="w-5 h-5 text-primary mt-0.5" />
                        <div>
                          <p className="text-sm text-muted-foreground">Certificate Title</p>
                          <p className="font-semibold text-foreground">{result.certificate.title}</p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3">
                        <Building className="w-5 h-5 text-primary mt-0.5" />
                        <div>
                          <p className="text-sm text-muted-foreground">Issuing Organization</p>
                          <p className="font-semibold text-foreground">{result.certificate.issuer}</p>
                        </div>
                      </div>

                      {result.certificate.issueDate && (
                        <div className="flex items-start gap-3">
                          <Calendar className="w-5 h-5 text-primary mt-0.5" />
                          <div>
                            <p className="text-sm text-muted-foreground">Issue Date</p>
                            <p className="font-semibold text-foreground">
                              {new Date(result.certificate.issueDate).toLocaleDateString("en-US", {
                                year: "numeric",
                                month: "long",
                                day: "numeric",
                              })}
                            </p>
                          </div>
                        </div>
                      )}

                      <div className="pt-4 border-t border-border">
                        <p className="text-xs text-muted-foreground">
                          Certificate ID: <code className="bg-muted px-1.5 py-0.5 rounded text-xs">{result.certificate.id}</code>
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <XCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                    <h3 className="font-semibold text-foreground mb-2">Certificate Not Found</h3>
                    <p className="text-sm text-muted-foreground max-w-sm mx-auto">
                      {result.message || "No certificate exists with this ID or verification link."}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          <div className="mt-8 text-center text-sm text-muted-foreground">
            <p>
              EduProof uses server-side institutional database matching to validate educational credentials.
              <br />
              If you have questions, visit our{" "}
              <a href="/support" className="text-primary hover:underline">Support</a> page.
            </p>
          </div>
        </div>
      </div>
    </Layout>
  );
}
