// @ts-nocheck
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { z } from "https://deno.land/x/zod@v3.23.8/mod.ts";
import { buildCorsHeaders } from "../_shared/cors.ts";
import { enforceRateLimit, parseBearerToken } from "../_shared/security.ts";

const AdminActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("list_overview"),
  }),
  z.object({
    action: z.literal("delete_user"),
    target_user_id: z.string().uuid("Invalid target user ID"),
  }),
  z.object({
    action: z.literal("update_user_role"),
    target_user_id: z.string().uuid("Invalid target user ID"),
    role: z.enum(["candidate", "recruiter", "institution", "admin"]),
  }),
  z.object({
    action: z.literal("mark_certificate"),
    certificate_id: z.string().uuid("Invalid certificate ID"),
    status: z.enum(["pending", "verified", "inconclusive", "failed", "invalid", "revoked"]),
    message: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal("revoke_issued_certificate"),
    certificate_id: z.string().trim().min(1).max(100),
    reason: z.string().trim().max(300).optional(),
  }),
  z.object({
    action: z.literal("review_role_request"),
    request_id: z.string().uuid("Invalid role request ID"),
    decision: z.enum(["approved", "rejected"]),
    review_notes: z.string().trim().max(500).optional(),
  }),
]);

serve(async (req: Request) => {
  const corsHeaders = buildCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !supabaseServiceKey) {
      return new Response(JSON.stringify({ error: "Server configuration error" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const token = parseBearerToken(req);
    if (!token) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    const {
      data: { user },
      error: authError,
    } = await supabaseAdmin.auth.getUser(token);

    if (authError || !user || !user.email_confirmed_at) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: roleRecord, error: roleError } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle();

    if (roleError || !roleRecord) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const rate = await enforceRateLimit(supabaseAdmin, `admin-action:${user.id}`, 60_000, 60);
    if (!rate.allowed) {
      return new Response(JSON.stringify({ error: "Too many requests" }), {
        status: 429,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Reset": String(rate.resetTime),
        },
      });
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const parseResult = AdminActionSchema.safeParse(body);
    if (!parseResult.success) {
      return new Response(JSON.stringify({ error: "Validation failed" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const payload = parseResult.data;

    if (payload.action === "list_overview") {
      const [profilesRes, rolesRes, certsRes, issuedRes, verifyLogsRes, auditRes, reqRes] =
        await Promise.all([
          supabaseAdmin.from("profiles").select("user_id, full_name, created_at"),
          supabaseAdmin.from("user_roles").select("user_id, role"),
          supabaseAdmin
            .from("certificates")
            .select("id, user_id, title, issuer, issue_date, certificate_url, verification_status, verification_message, created_at")
            .order("created_at", { ascending: false })
            .limit(200),
          supabaseAdmin
            .from("issued_certificates")
            .select("certificate_id, student_name, course_name, institution_id, issue_date, issued_at, revoked_at")
            .order("issued_at", { ascending: false })
            .limit(200),
          supabaseAdmin
            .from("verification_logs")
            .select("id, certificate_id, recruiter_id, status, trust_score, created_at")
            .order("created_at", { ascending: false })
            .limit(200),
          supabaseAdmin
            .from("admin_audit_logs")
            .select("id, admin_id, action, target_id, target_type, details, created_at")
            .order("created_at", { ascending: false })
            .limit(200),
          supabaseAdmin
            .from("role_requests")
            .select("id, user_id, requested_role, organization_name, status, created_at, review_notes")
            .order("created_at", { ascending: false })
            .limit(200),
        ]);

      const roleMap = new Map<string, string>();
      for (const r of rolesRes.data || []) {
        if (!roleMap.has(r.user_id)) roleMap.set(r.user_id, r.role);
      }

      const users = (profilesRes.data || []).map((p) => ({
        user_id: p.user_id,
        email: null,
        full_name: p.full_name || `User #${p.user_id.slice(0, 6).toUpperCase()}`,
        role: roleMap.get(p.user_id) || "candidate",
        created_at: p.created_at,
        last_sign_in_at: null,
      }));

      return new Response(
        JSON.stringify({
          success: true,
          data: {
            users,
            certificates: certsRes.data || [],
            issued_certificates: issuedRes.data || [],
            verification_logs: verifyLogsRes.data || [],
            admin_audit_logs: auditRes.data || [],
            role_requests: reqRes.data || [],
          },
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (payload.action === "delete_user") {
      if (payload.target_user_id === user.id) {
        return new Response(JSON.stringify({ error: "Administrators cannot delete their own account" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: files } = await supabaseAdmin.storage
        .from("certificates")
        .list(payload.target_user_id, { limit: 1000 });
      if (files && files.length > 0) {
        const paths = files.map((f) => `${payload.target_user_id}/${f.name}`);
        await supabaseAdmin.storage.from("certificates").remove(paths);
      }

      const { error: certsErr } = await supabaseAdmin
        .from("certificates")
        .delete()
        .eq("user_id", payload.target_user_id);
      if (certsErr) {
        return new Response(JSON.stringify({ error: "Failed to clean up user data" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      await supabaseAdmin.from("user_roles").delete().eq("user_id", payload.target_user_id);
      await supabaseAdmin.from("profiles").delete().eq("user_id", payload.target_user_id);

      const { error: deleteAuthError } = await supabaseAdmin.auth.admin.deleteUser(payload.target_user_id);
      if (deleteAuthError) {
        return new Response(JSON.stringify({ error: "Failed to remove user account" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      await supabaseAdmin.from("admin_audit_logs").insert({
        admin_id: user.id,
        action: "delete_user",
        target_id: payload.target_user_id,
        target_type: "user",
        details: { timestamp: new Date().toISOString() },
      });

      return new Response(
        JSON.stringify({ success: true, message: "User deleted completely from auth, storage, and database" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (payload.action === "update_user_role") {
      if (payload.target_user_id === user.id) {
        return new Response(JSON.stringify({ error: "Administrators cannot modify their own role" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      await supabaseAdmin.from("user_roles").delete().eq("user_id", payload.target_user_id);
      const { error: insertRoleErr } = await supabaseAdmin
        .from("user_roles")
        .insert({ user_id: payload.target_user_id, role: payload.role });

      if (insertRoleErr) {
        return new Response(JSON.stringify({ error: "Failed to update user role" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      await supabaseAdmin.from("admin_audit_logs").insert({
        admin_id: user.id,
        action: "update_user_role",
        target_id: payload.target_user_id,
        target_type: "user",
        details: { new_role: payload.role },
      });

      return new Response(JSON.stringify({ success: true, role: payload.role }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (payload.action === "mark_certificate") {
      const updatePatch: Record<string, unknown> = {
        verification_status: payload.status,
        verification_message: payload.message || `Status set to ${payload.status} by administrator`,
      };
      if (payload.status === "verified") {
        updatePatch.trust_score = 100;
        updatePatch.verified_at = new Date().toISOString();
      } else {
        updatePatch.trust_score = 0;
        updatePatch.verified_at = null;
      }

      const { data: cert, error: updateCertError } = await supabaseAdmin
        .from("certificates")
        .update(updatePatch)
        .eq("id", payload.certificate_id)
        .select("id, verification_status, trust_score, verification_message")
        .single();

      if (updateCertError) {
        return new Response(JSON.stringify({ error: "Failed to update certificate" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      await supabaseAdmin.from("admin_audit_logs").insert({
        admin_id: user.id,
        action: "mark_certificate",
        target_id: payload.certificate_id,
        target_type: "certificate",
        details: { status: payload.status },
      });

      return new Response(JSON.stringify({ success: true, data: cert }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (payload.action === "revoke_issued_certificate") {
      const { error: revokeErr } = await supabaseAdmin
        .from("issued_certificates")
        .update({
          revoked_at: new Date().toISOString(),
          revocation_reason: payload.reason || "Revoked by platform administrator",
        })
        .eq("certificate_id", payload.certificate_id);

      if (revokeErr) {
        return new Response(JSON.stringify({ error: "Failed to revoke issued certificate" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      await supabaseAdmin.from("admin_audit_logs").insert({
        admin_id: user.id,
        action: "revoke_issued_certificate",
        target_id: payload.certificate_id,
        target_type: "issued_certificate",
        details: { reason: payload.reason || "Revoked by platform administrator" },
      });

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (payload.action === "review_role_request") {
      const { data: reqRow, error: reqFetchErr } = await supabaseAdmin
        .from("role_requests")
        .select("id, user_id, requested_role, organization_name, status")
        .eq("id", payload.request_id)
        .maybeSingle();

      if (reqFetchErr || !reqRow) {
        return new Response(JSON.stringify({ error: "Role request not found" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (reqRow.status !== "pending") {
        return new Response(JSON.stringify({ error: "Role request has already been reviewed" }), {
          status: 409,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (reqRow.user_id === user.id) {
        return new Response(JSON.stringify({ error: "Administrators cannot approve their own role requests" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (payload.decision === "approved") {
        const { error: upsertRoleErr } = await supabaseAdmin
          .from("user_roles")
          .upsert(
            { user_id: reqRow.user_id, role: reqRow.requested_role },
            { onConflict: "user_id,role" }
          );

        if (upsertRoleErr) {
          return new Response(JSON.stringify({ error: "Failed to assign approved role" }), {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }

      const { error: updateReqErr } = await supabaseAdmin
        .from("role_requests")
        .update({
          status: payload.decision,
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString(),
          review_notes: payload.review_notes || null,
        })
        .eq("id", reqRow.id)
        .eq("status", "pending");

      if (updateReqErr) {
        return new Response(JSON.stringify({ error: "Failed to record review decision" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      await supabaseAdmin.from("admin_audit_logs").insert({
        admin_id: user.id,
        action: payload.decision === "approved" ? "approve_role_request" : "reject_role_request",
        target_id: reqRow.user_id,
        target_type: "role_request",
        details: {
          request_id: reqRow.id,
          requested_role: reqRow.requested_role,
          organization_name: reqRow.organization_name,
        },
      });

      return new Response(
        JSON.stringify({
          success: true,
          decision: payload.decision,
          role: payload.decision === "approved" ? reqRow.requested_role : "candidate",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(JSON.stringify({ error: "Unsupported action" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch {
    console.error("Admin action execution error");
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
