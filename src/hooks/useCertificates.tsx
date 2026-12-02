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
  verification_status: "pending" | "verified" | "failed";
  verification_message: string | null;
  created_at: string;
  updated_at: string;
}

const getLocalStorageKey = (userId: string) => `eduproof_local_certs_${userId}`;

const isLocalFallbackUser = (userId: string) => userId.startsWith("usr_");

const isNetworkOrUnavailableError = (err: unknown): boolean => {
  if (!err) return false;
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === "object" && "message" in err
      ? String((err as { message?: unknown }).message ?? "")
      : String(err);
  const lower = msg.toLowerCase();
  return (
    lower.includes("failed to fetch") ||
    lower.includes("network") ||
    lower.includes("load failed") ||
    lower.includes("fetch") ||
    lower.includes("enotfound")
  );
};

const extractErrorMessage = (err: unknown, fallback: string): string => {
  if (err instanceof Error) return err.message;
  if (typeof err === "object" && err !== null && "message" in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === "string" && msg.trim()) return msg;
  }
  return fallback;
};

const readLocalCertificates = (userId: string): Certificate[] => {
  try {
    const raw = localStorage.getItem(getLocalStorageKey(userId));
    return raw ? (JSON.parse(raw) as Certificate[]) : [];
  } catch {
    return [];
  }
};

const writeLocalCertificates = (userId: string, certs: Certificate[]) => {
  try {
    localStorage.setItem(getLocalStorageKey(userId), JSON.stringify(certs));
  } catch {
    // Storage unavailable
  }
};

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

    const localCerts = readLocalCertificates(user.id);
    if (isLocalFallbackUser(user.id)) {
      setCertificates(localCerts);
      setError(null);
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
      const remoteCerts = (data as Certificate[]) || [];
      setCertificates([...localCerts, ...remoteCerts]);
      setError(null);
    } catch (err) {
      if (isNetworkOrUnavailableError(err)) {
        setCertificates(localCerts);
        setError(null);
      } else {
        setError(extractErrorMessage(err, "Failed to fetch certificates"));
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchCertificates();
  }, [fetchCertificates]);

  const addLocalCertificate = (
    userId: string,
    title: string,
    issuer: string,
    issueDate?: string,
    certificateUrl?: string
  ): Certificate => {
    const now = new Date().toISOString();
    const newCert: Certificate = {
      id: `cert_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      user_id: userId,
      title,
      issuer,
      issue_date: issueDate || null,
      certificate_url: certificateUrl || null,
      verification_status: "pending",
      verification_message: null,
      created_at: now,
      updated_at: now,
    };
    const updated = [newCert, ...readLocalCertificates(userId)];
    writeLocalCertificates(userId, updated);
    setCertificates((prev) => [newCert, ...prev.filter((c) => c.id !== newCert.id)]);
    return newCert;
  };

  const addCertificate = async (
    title: string,
    issuer: string,
    issueDate?: string,
    certificateUrl?: string
  ): Promise<{ data: Certificate | null; error: string | null }> => {
    if (!user) {
      return { data: null, error: "User not authenticated" };
    }

    if (isLocalFallbackUser(user.id)) {
      const localCert = addLocalCertificate(user.id, title, issuer, issueDate, certificateUrl);
      return { data: localCert, error: null };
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

      // Refresh the list
      await fetchCertificates();

      return { data: data as Certificate, error: null };
    } catch (err) {
      if (isNetworkOrUnavailableError(err)) {
        const localCert = addLocalCertificate(user.id, title, issuer, issueDate, certificateUrl);
        return { data: localCert, error: null };
      }
      return {
        data: null,
        error: extractErrorMessage(err, "Failed to add certificate"),
      };
    }
  };

  const updateLocalCertificateStatus = (
    userId: string,
    certificateId: string,
    status: "pending" | "verified" | "failed",
    message?: string
  ) => {
    const now = new Date().toISOString();
    const updated = readLocalCertificates(userId).map((c) =>
      c.id === certificateId
        ? { ...c, verification_status: status, verification_message: message || null, updated_at: now }
        : c
    );
    writeLocalCertificates(userId, updated);
    setCertificates((prev) =>
      prev.map((c) =>
        c.id === certificateId
          ? { ...c, verification_status: status, verification_message: message || null, updated_at: now }
          : c
      )
    );
  };

  const updateCertificateStatus = async (
    certificateId: string,
    status: "pending" | "verified" | "failed",
    message?: string
  ): Promise<{ error: string | null }> => {
    if (user && (isLocalFallbackUser(user.id) || certificateId.startsWith("cert_"))) {
      updateLocalCertificateStatus(user.id, certificateId, status, message);
      return { error: null };
    }

    try {
      const { error: updateError } = await supabase
        .from("certificates")
        .update({
          verification_status: status,
          verification_message: message || null,
        })
        .eq("id", certificateId);

      if (updateError) throw updateError;

      // Refresh the list
      await fetchCertificates();

      return { error: null };
    } catch (err) {
      if (user && isNetworkOrUnavailableError(err)) {
        updateLocalCertificateStatus(user.id, certificateId, status, message);
        return { error: null };
      }
      return {
        error: extractErrorMessage(err, "Failed to update certificate"),
      };
    }
  };

  const deleteLocalCertificate = (userId: string, certificateId: string) => {
    const updated = readLocalCertificates(userId).filter((c) => c.id !== certificateId);
    writeLocalCertificates(userId, updated);
    setCertificates((prev) => prev.filter((c) => c.id !== certificateId));
  };

  const deleteCertificate = async (certificateId: string): Promise<{ error: string | null }> => {
    if (user && (isLocalFallbackUser(user.id) || certificateId.startsWith("cert_"))) {
      deleteLocalCertificate(user.id, certificateId);
      return { error: null };
    }

    try {
      const { error: deleteError } = await supabase
        .from("certificates")
        .delete()
        .eq("id", certificateId);

      if (deleteError) throw deleteError;

      // Refresh the list
      await fetchCertificates();

      return { error: null };
    } catch (err) {
      if (user && isNetworkOrUnavailableError(err)) {
        deleteLocalCertificate(user.id, certificateId);
        return { error: null };
      }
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
    updateCertificateStatus,
    deleteCertificate,
  };
};
