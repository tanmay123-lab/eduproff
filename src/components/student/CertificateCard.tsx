import { useState, useEffect } from "react";
import { Award, Building2, Calendar, FileCheck, Clock, XCircle, Trash2, Eye, Share2, ExternalLink, Loader2, ShieldQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Certificate } from "@/hooks/useCertificates";
import { format } from "date-fns";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { computeTextSha256 } from "@/services/certificateVerificationService";
import { isSafeSignedHttpsUrl } from "@/services/recruiterTalentService";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

interface CertificateCardProps {
  certificate: Certificate;
  onDelete?: (id: string) => void;
  onShareCreated?: () => void;
}

function generateSecureShareToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export const CertificateCard = ({ certificate, onDelete, onShareCreated }: CertificateCardProps) => {
  const [showPreview, setShowPreview] = useState(false);
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loadingUrl, setLoadingUrl] = useState(false);
  const [creatingShare, setCreatingShare] = useState(false);

  const statusConfig = {
    verified: {
      icon: FileCheck,
      label: "Verified",
      className: "bg-success/10 text-success",
    },
    pending: {
      icon: Clock,
      label: "Pending",
      className: "bg-warning/10 text-warning",
    },
    inconclusive: {
      icon: ShieldQuestion,
      label: "Inconclusive",
      className: "bg-warning/10 text-warning",
    },
    failed: {
      icon: XCircle,
      label: "Failed",
      className: "bg-destructive/10 text-destructive",
    },
    invalid: {
      icon: XCircle,
      label: "Invalid",
      className: "bg-destructive/10 text-destructive",
    },
    revoked: {
      icon: XCircle,
      label: "Revoked",
      className: "bg-destructive/10 text-destructive",
    },
  };

  const status = statusConfig[certificate.verification_status] || statusConfig.pending;
  const StatusIcon = status.icon;

  const formattedDate = certificate.issue_date
    ? format(new Date(certificate.issue_date), "MMMM yyyy")
    : format(new Date(certificate.created_at), "MMMM yyyy");

  const createAndCopyScopedShareLink = async () => {
    setCreatingShare(true);
    try {
      const rawToken = generateSecureShareToken();
      const tokenHash = await computeTextSha256(rawToken);
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

      const { error } = await supabase.from("verification_shares").insert({
        candidate_id: certificate.user_id,
        certificate_id: certificate.id,
        token_hash: tokenHash,
        token_prefix: rawToken.slice(0, 8),
        expires_at: expiresAt,
      });

      if (error) {
        toast.error("Could not create scoped verification link. Ensure your email is verified.");
        return;
      }

      const link = `${window.location.origin}/check?token=${encodeURIComponent(rawToken)}`;
      await navigator.clipboard.writeText(link);
      toast.success("Scoped 7-day verification link copied!");
      onShareCreated?.();
    } catch {
      toast.error("Failed to create verification share link.");
    } finally {
      setCreatingShare(false);
    }
  };

  const isImage = certificate.certificate_url?.match(/\.(jpg|jpeg|png)$/i);
  const isPdf = certificate.certificate_url?.match(/\.pdf$/i);

  const getFilePath = (url: string): string | null => {
    if (/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|png|jpe?g)$/i.test(url)) {
      return url;
    }
    try {
      const urlObj = new URL(url);
      if (urlObj.protocol !== "https:") return null;
      const pathParts = urlObj.pathname.split('/storage/v1/object/public/certificates/');
      if (pathParts.length > 1) return pathParts[1];
      const signedParts = urlObj.pathname.split('/storage/v1/object/sign/certificates/');
      if (signedParts.length > 1) return signedParts[1];
      return null;
    } catch {
      return null;
    }
  };

  useEffect(() => {
    const generateSignedUrl = async () => {
      if (!certificate.certificate_url) return;

      const filePath = getFilePath(certificate.certificate_url);
      if (!filePath) {
        setSignedUrl(null);
        return;
      }

      setLoadingUrl(true);
      try {
        const { data, error } = await supabase.storage
          .from('certificates')
          .createSignedUrl(filePath, 900);

        if (error || !isSafeSignedHttpsUrl(data?.signedUrl)) {
          setSignedUrl(null);
        } else {
          setSignedUrl(data.signedUrl);
        }
      } catch {
        setSignedUrl(null);
      } finally {
        setLoadingUrl(false);
      }
    };

    void generateSignedUrl();
  }, [certificate.certificate_url]);

  return (
    <div className="group bg-card rounded-3xl p-6 shadow-soft border border-border/50 transition-all duration-300 hover:shadow-elevated hover:-translate-y-2 hover:border-primary/40">
      <div className="flex items-center gap-6">
        {certificate.certificate_url && isImage ? (
          <Dialog open={showPreview} onOpenChange={setShowPreview}>
            <DialogTrigger asChild>
              <button className="w-16 h-16 rounded-2xl overflow-hidden flex-shrink-0 border border-border hover:border-primary transition-colors cursor-pointer">
                {loadingUrl ? (
                  <div className="w-full h-full flex items-center justify-center bg-muted">
                    <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                  </div>
                ) : signedUrl ? (
                  <img
                    src={signedUrl}
                    alt={certificate.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-muted">
                    <Award className="w-6 h-6 text-muted-foreground" />
                  </div>
                )}
              </button>
            </DialogTrigger>
            <DialogContent className="max-w-4xl">
              <DialogHeader>
                <DialogTitle>{certificate.title}</DialogTitle>
              </DialogHeader>
              <div className="mt-4">
                {signedUrl ? (
                  <img
                    src={signedUrl}
                    alt={certificate.title}
                    className="w-full h-auto rounded-lg"
                  />
                ) : (
                  <div className="flex items-center justify-center h-64 bg-muted rounded-lg">
                    <p className="text-muted-foreground">Unable to load certificate image</p>
                  </div>
                )}
              </div>
            </DialogContent>
          </Dialog>
        ) : (
          <div className={`w-16 h-16 rounded-2xl flex items-center justify-center flex-shrink-0 ${
            certificate.verification_status === "verified"
              ? "bg-success/10"
              : certificate.verification_status === "pending" || certificate.verification_status === "inconclusive"
              ? "bg-warning/10"
              : "bg-destructive/10"
          }`}>
            <Award className={`w-7 h-7 ${
              certificate.verification_status === "verified"
                ? "text-success"
                : certificate.verification_status === "pending" || certificate.verification_status === "inconclusive"
                ? "text-warning"
                : "text-destructive"
            }`} />
          </div>
        )}

        <div className="flex-1 min-w-0">
          <h3 className="font-display font-semibold text-foreground mb-1 truncate">
            {certificate.title}
          </h3>
          <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
            <span className="flex items-center gap-1">
              <Building2 className="w-4 h-4" />
              {certificate.issuer}
            </span>
            <span className="flex items-center gap-1">
              <Calendar className="w-4 h-4" />
              {formattedDate}
            </span>
          </div>
          {certificate.verification_message && (
            <p className="text-sm text-muted-foreground mt-1 line-clamp-1">
              {certificate.verification_message}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium ${status.className}`}>
            <StatusIcon className="w-4 h-4" />
            {status.label}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 mt-4 pt-4 border-t border-border/50">
        {certificate.certificate_url && (
          <>
            {isImage && signedUrl && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowPreview(true)}
              >
                <Eye className="w-4 h-4 mr-1" />
                Preview
              </Button>
            )}
            {isPdf && signedUrl && (
              <Button
                variant="outline"
                size="sm"
                asChild
              >
                <a href={signedUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="w-4 h-4 mr-1" />
                  View PDF
                </a>
              </Button>
            )}
          </>
        )}

        {certificate.verification_status === "verified" && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => void createAndCopyScopedShareLink()}
            disabled={creatingShare}
          >
            <Share2 className="w-4 h-4 mr-1" />
            {creatingShare ? "Creating Link..." : "Create Share Link"}
          </Button>
        )}

        <div className="flex-1" />

        {onDelete && (
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground hover:text-destructive"
            onClick={() => onDelete(certificate.id)}
          >
            <Trash2 className="w-4 h-4 mr-1" />
            Delete
          </Button>
        )}
      </div>
    </div>
  );
};
