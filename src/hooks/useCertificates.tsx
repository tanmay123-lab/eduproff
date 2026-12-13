import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";

export interface Certificate {
  id: string;
  user_id: string;
  title: string;
  issuer: string;
  issue_date: string | null;
  certificate_url: string | null;
  certificate_code?: string | null;
  file_sha256?: string | null;
  trust_score?: number;
  verified_at?: string | null;
  verification_status: "pending" | "verified" | "inconclusive" | "failed" | "invalid" | "revoked";
  verification_message: string | null;
  created_at: string;
  updated_at: string;
}

const extractErrorMessage = (err: unknown, fallback: string): string => {
  if (err instanceof Error) return err.message;
  if (typeof err === "object" && err !== null && "message" in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === "string" && msg.trim()) return msg;
  }
  return fallback;
};

function extractStorageObjectPath(certificateUrl: string | null, userId: string): string | null {
  if (!certificateUrl) return null;
  if (certificateUrl.startsWith(`${userId}/`) && !certificateUrl.includes("..")) {
    return certificateUrl;
  }
  return null;
}

export const useCertificates = () => {
  const { user } = useAuth();
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchCertificates = useCallback(async () => {
    if (!user) {
      setCertificates([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const { data, error: fetchError } = await supabase
        .from("certificates")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (fetchError) throw fetchError;
      setCertificates((data as Certificate[]) || []);
      setError(null);
    } catch (err) {
      setCertificates([]);
      setError(extractErrorMessage(err, "Failed to fetch certificates"));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void fetchCertificates();
  }, [fetchCertificates]);

  const addCertificate = async (
    title: string,
    issuer: string,
    issueDate?: string,
    certificateUrl?: string
  ): Promise<{ data: Certificate | null; error: string | null }> => {
    if (!user) {
      return { data: null, error: "User not authenticated" };
    }

    try {
      const { data, error: insertError } = await supabase
        .from("certificates")
        .insert({
          user_id: user.id,
          title,
          issuer,
          issue_date: issueDate || null,
          certificate_url: certificateUrl || null,
          verification_status: "pending",
        })
        .select()
        .single();

      if (insertError) throw insertError;

      await fetchCertificates();
      return { data: data as Certificate, error: null };
    } catch (err) {
      return {
        data: null,
        error: extractErrorMessage(err, "Failed to add certificate"),
      };
    }
  };

  const deleteCertificate = async (certificateId: string): Promise<{ error: string | null }> => {
    if (!user) {
      return { error: "User not authenticated" };
    }

    try {
      const target = certificates.find((c) => c.id === certificateId);
      const storagePath = extractStorageObjectPath(target?.certificate_url ?? null, user.id);

      const { error: deleteError } = await supabase
        .from("certificates")
        .delete()
        .eq("id", certificateId)
        .eq("user_id", user.id);

      if (deleteError) throw deleteError;

      if (storagePath) {
        await supabase.storage.from("certificates").remove([storagePath]).catch(() => undefined);
      }

      await fetchCertificates();
      return { error: null };
    } catch (err) {
      return {
        error: extractErrorMessage(err, "Failed to delete certificate"),
      };
    }
  };

  return {
    certificates,
    loading,
    error,
    refetch: fetchCertificates,
    addCertificate,
    deleteCertificate,
  };
};
