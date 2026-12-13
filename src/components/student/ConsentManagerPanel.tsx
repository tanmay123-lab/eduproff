import { useState, useEffect, useCallback } from "react";
import { Shield, EyeOff, Link2, Clock, CheckCircle2, Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import type { Certificate } from "@/hooks/useCertificates";
import { toast } from "sonner";

interface ConsentRecord {
  id: string;
  certificate_id: string;
  scope: string;
  expires_at: string;
  revoked_at: string | null;
  created_at: string;
}

interface ShareRecord {
  id: string;
  certificate_id: string;
  token_prefix: string;
  expires_at: string;
  revoked_at: string | null;
  view_count: number;
  created_at: string;
}

interface ConsentManagerPanelProps {
  certificates: Certificate[];
  refreshKey?: number;
}

export function ConsentManagerPanel({ certificates, refreshKey = 0 }: ConsentManagerPanelProps) {
  const { user } = useAuth();
  const [consents, setConsents] = useState<ConsentRecord[]>([]);
  const [shares, setShares] = useState<ShareRecord[]>([]);
  const [selectedCertId, setSelectedCertId] = useState<string>("");
  const [saving, setSaving] = useState(false);

  const verifiedCerts = certificates.filter((c) => c.verification_status === "verified");

  const loadPrivacyRecords = useCallback(async () => {
    if (!user) return;
    try {
      const [{ data: consentData }, { data: shareData }] = await Promise.all([
        supabase
          .from("candidate_consents")
          .select("id, certificate_id, scope, expires_at, revoked_at, created_at")
          .eq("candidate_id", user.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("verification_shares")
          .select("id, certificate_id, token_prefix, expires_at, revoked_at, view_count, created_at")
          .eq("candidate_id", user.id)
          .order("created_at", { ascending: false }),
      ]);
      if (consentData) setConsents(consentData as ConsentRecord[]);
      if (shareData) setShares(shareData as ShareRecord[]);
    } catch {
      // Tables may not be provisioned yet in offline/mock environments
    }
  }, [user]);

  useEffect(() => {
    void loadPrivacyRecords();
  }, [loadPrivacyRecords, refreshKey]);

  useEffect(() => {
    if (!selectedCertId && verifiedCerts.length > 0) {
      setSelectedCertId(verifiedCerts[0].id);
    }
  }, [verifiedCerts, selectedCertId]);

  const handleGrantRecruiterConsent = async () => {
    if (!user || !selectedCertId) return;
    setSaving(true);
    try {
      const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      const { error } = await supabase.from("candidate_consents").insert({
        candidate_id: user.id,
        certificate_id: selectedCertId,
        scope: "verified_recruiters",
        purpose: "credential_verification",
        expires_at: expiresAt,
      });
      if (error) {
        toast.error("Unable to record consent. Ensure your email is verified.");
        return;
      }
      toast.success("Consent granted for 30 days (revocable anytime).");
      await loadPrivacyRecords();
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeConsent = async (consentId: string) => {
    if (!user) return;
    const { error } = await supabase
      .from("candidate_consents")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", consentId)
      .eq("candidate_id", user.id);

    if (error) {
      toast.error("Failed to revoke consent");
      return;
    }
    toast.success("Recruiter consent revoked.");
    await loadPrivacyRecords();
  };

  const handleRevokeShare = async (shareId: string) => {
    if (!user) return;
    const { error } = await supabase
      .from("verification_shares")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", shareId)
      .eq("candidate_id", user.id);

    if (error) {
      toast.error("Failed to revoke verification link");
      return;
    }
    toast.success("Verification link revoked.");
    await loadPrivacyRecords();
  };

  const certTitleById = new Map(certificates.map((c) => [c.id, c.title]));

  return (
    <div className="bg-card rounded-3xl p-6 shadow-soft border border-border/50 space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-display text-lg font-semibold text-foreground flex items-center gap-2">
            <Shield className="w-5 h-5 text-primary" />
            Privacy &amp; Recruiter Consent (DPDP Act)
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            Recruiters can only view credentials you explicitly share. All grants expire automatically and can be revoked immediately.
          </p>
        </div>
      </div>

      {verifiedCerts.length > 0 && (
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end bg-secondary/40 p-4 rounded-2xl border border-border/50">
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="consent-cert-select" className="text-xs font-medium">
              Share Verified Credential with Verified Recruiters (30 Days)
            </Label>
            <select
              id="consent-cert-select"
              value={selectedCertId}
              onChange={(e) => setSelectedCertId(e.target.value)}
              className="w-full h-10 rounded-xl border border-input bg-background px-3 text-sm"
            >
              {verifiedCerts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} — {c.issuer}
                </option>
              ))}
            </select>
          </div>
          <Button
            type="button"
            variant="hero"
            size="sm"
            disabled={saving || !selectedCertId}
            onClick={() => void handleGrantRecruiterConsent()}
          >
            {saving ? "Granting..." : "Grant Recruiter Consent"}
          </Button>
        </div>
      )}

      {consents.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Recruiter Consent Grants
          </h4>
          {consents.slice(0, 5).map((consent) => {
            const isRevoked = Boolean(consent.revoked_at);
            const isExpired = new Date(consent.expires_at) <= new Date();
            const isActive = !isRevoked && !isExpired;
            return (
              <div
                key={consent.id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-muted/40 border border-border/50 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-foreground truncate">
                    {certTitleById.get(consent.certificate_id) || "Credential"}
                  </p>
                  <p className="text-muted-foreground flex items-center gap-1.5 mt-0.5">
                    {isActive ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                        <span>Active until {new Date(consent.expires_at).toLocaleDateString()}</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5 text-muted-foreground" />
                        <span>{isRevoked ? "Revoked" : "Expired"}</span>
                      </>
                    )}
                  </p>
                </div>
                {isActive && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs text-destructive"
                    onClick={() => void handleRevokeConsent(consent.id)}
                  >
                    <Ban className="w-3 h-3 mr-1" />
                    Revoke
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {shares.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Scoped Public Share Links
          </h4>
          {shares.slice(0, 5).map((share) => {
            const isRevoked = Boolean(share.revoked_at);
            const isExpired = new Date(share.expires_at) <= new Date();
            const isActive = !isRevoked && !isExpired;
            return (
              <div
                key={share.id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-muted/40 border border-border/50 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-foreground flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 text-primary" />
                    <span>{certTitleById.get(share.certificate_id) || "Credential"}</span>
                    <code className="px-1.5 py-0.5 rounded bg-background border text-[10px]">
                      {share.token_prefix}...
                    </code>
                  </p>
                  <p className="text-muted-foreground flex items-center gap-2 mt-0.5">
                    <Clock className="w-3 h-3" />
                    <span>
                      {isActive ? `Expires ${new Date(share.expires_at).toLocaleDateString()}` : isRevoked ? "Revoked" : "Expired"}
                      {` • ${share.view_count} views`}
                    </span>
                  </p>
                </div>
                {isActive && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs text-destructive"
                    onClick={() => void handleRevokeShare(share.id)}
                  >
                    <Ban className="w-3 h-3 mr-1" />
                    Revoke
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
