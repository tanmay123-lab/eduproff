import { supabase } from "@/integrations/supabase/client";
import type { AppRole } from "@/hooks/useAuth";

export interface AdminUserRecord {
  user_id: string;
  email: string | null;
  full_name: string;
  role: AppRole;
  created_at: string;
  last_sign_in_at: string | null;
}

export interface AdminCertificateRecord {
  id: string;
  user_id: string;
  student_name: string;
  title: string;
  issuer: string;
  issue_date: string | null;
  certificate_url: string | null;
  verification_status: string;
  verification_message: string | null;
  created_at: string;
}

export interface AdminIssuedCertificateRecord {
  certificate_id: string;
  student_name: string;
  course_name: string;
  institution_id: string;
  issue_date: string;
  issued_at: string;
  revoked_at?: string | null;
}

export interface AdminVerificationLogRecord {
  id: string;
  certificate_id: string;
  recruiter_id: string;
  status: string;
  trust_score: number;
  created_at: string;
}

export interface AdminAuditLogRecord {
  id: string;
  admin_id: string;
  action: string;
  target_id: string | null;
  target_type: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

export interface AdminRoleRequestRecord {
  id: string;
  user_id: string;
  requested_role: "recruiter" | "institution";
  organization_name: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  review_notes?: string | null;
}

export interface AdminDashboardSnapshot {
  mode: "live";
  users: AdminUserRecord[];
  certificates: AdminCertificateRecord[];
  issuedCertificates: AdminIssuedCertificateRecord[];
  verificationLogs: AdminVerificationLogRecord[];
  auditLogs: AdminAuditLogRecord[];
  roleRequests: AdminRoleRequestRecord[];
}

const EMPTY_LIVE_SNAPSHOT: AdminDashboardSnapshot = {
  mode: "live",
  users: [],
  certificates: [],
  issuedCertificates: [],
  verificationLogs: [],
  auditLogs: [],
  roleRequests: [],
};

/**
 * Fetches administrative overview exclusively from the authenticated `admin-action` Edge Function.
 * Fails closed to an empty snapshot if unauthorized or backend is unreachable.
 */
export async function fetchAdminDashboardSnapshot(): Promise<AdminDashboardSnapshot> {
  try {
    const { data: fnRes, error: fnError } = await supabase.functions.invoke("admin-action", {
      body: { action: "list_overview" },
    });

    if (fnError || !fnRes?.success || !fnRes?.data) {
      return EMPTY_LIVE_SNAPSHOT;
    }

    const payload = fnRes.data as {
      users?: AdminUserRecord[];
      certificates?: Array<Omit<AdminCertificateRecord, "student_name">>;
      issued_certificates?: AdminIssuedCertificateRecord[];
      verification_logs?: AdminVerificationLogRecord[];
      admin_audit_logs?: AdminAuditLogRecord[];
      role_requests?: AdminRoleRequestRecord[];
    };

    const users = payload.users || [];
    const userMap = new Map(users.map((u) => [u.user_id, u.full_name]));
    const certificates: AdminCertificateRecord[] = (payload.certificates || []).map((c) => ({
      ...c,
      student_name: userMap.get(c.user_id) || `Student #${c.user_id.slice(0, 6).toUpperCase()}`,
    }));

    return {
      mode: "live",
      users,
      certificates,
      issuedCertificates: payload.issued_certificates || [],
      verificationLogs: payload.verification_logs || [],
      auditLogs: payload.admin_audit_logs || [],
      roleRequests: payload.role_requests || [],
    };
  } catch {
    return EMPTY_LIVE_SNAPSHOT;
  }
}

export async function adminUpdateCertificateStatus(params: {
  certificateId: string;
  status: "pending" | "verified" | "failed" | "invalid" | "revoked";
  message?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await supabase.functions.invoke("admin-action", {
    body: {
      action: "mark_certificate",
      certificate_id: params.certificateId,
      status: params.status,
      message: params.message,
    },
  });
  if (!error && data?.success) {
    return { ok: true };
  }
  return {
    ok: false,
    error: (data as { error?: string } | null)?.error || error?.message || "Failed to update certificate",
  };
}

export async function adminUpdateUserRole(params: {
  targetUserId: string;
  role: AppRole;
}): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await supabase.functions.invoke("admin-action", {
    body: {
      action: "update_user_role",
      target_user_id: params.targetUserId,
      role: params.role,
    },
  });
  if (!error && data?.success) {
    return { ok: true };
  }
  return {
    ok: false,
    error: (data as { error?: string } | null)?.error || error?.message || "Failed to update user role",
  };
}

export async function adminDeleteUser(params: {
  targetUserId: string;
  adminId?: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (params.adminId && params.targetUserId === params.adminId) {
    return { ok: false, error: "You cannot delete your own active administrator account." };
  }

  const { data, error } = await supabase.functions.invoke("admin-action", {
    body: {
      action: "delete_user",
      target_user_id: params.targetUserId,
    },
  });
  if (!error && data?.success) {
    return { ok: true };
  }
  return {
    ok: false,
    error: (data as { error?: string } | null)?.error || error?.message || "Failed to delete user",
  };
}

export async function adminRevokeIssuedCertificate(params: {
  certificateId: string;
  reason?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await supabase.functions.invoke("admin-action", {
    body: {
      action: "revoke_issued_certificate",
      certificate_id: params.certificateId,
      reason: params.reason,
    },
  });
  if (!error && data?.success) {
    return { ok: true };
  }
  return {
    ok: false,
    error: (data as { error?: string } | null)?.error || error?.message || "Failed to revoke certificate",
  };
}

export async function adminReviewRoleRequest(params: {
  requestId: string;
  decision: "approved" | "rejected";
  reviewNotes?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await supabase.functions.invoke("admin-action", {
    body: {
      action: "review_role_request",
      request_id: params.requestId,
      decision: params.decision,
      review_notes: params.reviewNotes,
    },
  });
  if (!error && data?.success) {
    return { ok: true };
  }
  return {
    ok: false,
    error: (data as { error?: string } | null)?.error || error?.message || "Failed to review role request",
  };
}
