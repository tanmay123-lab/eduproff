// @ts-nocheck
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { z } from "https://deno.land/x/zod@v3.23.8/mod.ts";
import { buildCorsHeaders } from "../_shared/cors.ts";
import { enforceRateLimit, parseBearerToken, sha256Hex } from "../_shared/security.ts";

const VerifyRequestSchema = z.object({
  certificate_id: z.string().trim().min(1).max(100),
  user_certificate_id: z.string().uuid().optional(),
  ai_supporting_evidence: z
    .object({
      source: z.string().max(40).optional(),
      ocr_confidence: z.number().min(0).max(100).optional(),
      extracted_code_matched: z.boolean().optional(),
    })
    .optional(),
});

const MAX_TRUSTED_FILE_BYTES = 10 * 1024 * 1024;

function hasAllowedMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  // %PDF-
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return true;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return true;
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
  return false;
}

async function sha256BytesHex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

serve(async (req) => {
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
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) {
      return new Response(
        JSON.stringify({ status: "inconclusive", trust_score: 0, message: "Verification service misconfigured." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const token = parseBearerToken(req);
    if (!token) {
      return new Response(
        JSON.stringify({ status: "unauthorized", trust_score: 0, message: "Authentication required." }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const serviceClient = createClient(supabaseUrl, serviceKey);
    const {
      data: { user },
      error: authError,
    } = await serviceClient.auth.getUser(token);

    if (authError || !user || !user.email_confirmed_at) {
      return new Response(
        JSON.stringify({ status: "unauthorized", trust_score: 0, message: "Verified session required." }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Atomic per-user rate limiting (30 checks / 5 minutes)
    const rate = await enforceRateLimit(serviceClient, `verify-certificate:${user.id}`, 5 * 60 * 1000, 30);
    if (!rate.allowed) {
      return new Response(
        JSON.stringify({ status: "rate_limited", trust_score: 0, message: "Too many verification attempts. Please wait." }),
        {
          status: 429,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
            "X-RateLimit-Remaining": "0",
            "X-RateLimit-Reset": String(rate.resetTime),
          },
        }
      );
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return new Response(
        JSON.stringify({ status: "inconclusive", trust_score: 0, message: "Invalid request body" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const parsed = VerifyRequestSchema.safeParse(body);
    if (!parsed.success) {
      return new Response(
        JSON.stringify({ status: "inconclusive", trust_score: 0, message: "Invalid verification parameters" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { certificate_id, user_certificate_id, ai_supporting_evidence } = parsed.data;
    const normalizedCode = certificate_id.trim();

    const { data: userRoles } = await serviceClient
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id);

    const roleSet = new Set((userRoles || []).map((r) => r.role));
    const isRecruiterOrAdmin = roleSet.has("recruiter") || roleSet.has("admin");

    // If claiming into a portfolio, verify ownership, pending state, and compute hash from trusted Storage bytes
    let ownedCert: { id: string; user_id: string; certificate_url: string | null; verification_status: string } | null = null;
    let trustedServerFileHash: string | null = null;

    if (user_certificate_id) {
      const { data: foundCert, error: ownedErr } = await serviceClient
        .from("certificates")
        .select("id, user_id, certificate_url, verification_status")
        .eq("id", user_certificate_id)
        .eq("user_id", user.id)
        .maybeSingle();

      if (ownedErr || !foundCert) {
        return new Response(
          JSON.stringify({ status: "inconclusive", trust_score: 0, message: "Certificate upload record not found." }),
          { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      if (foundCert.verification_status !== "pending") {
        return new Response(
          JSON.stringify({ status: "inconclusive", trust_score: 0, message: "This certificate has already been finalized." }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      if (!foundCert.certificate_url) {
        return new Response(
          JSON.stringify({ status: "inconclusive", trust_score: 0, message: "No uploaded certificate document found in storage." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: fileBlob, error: downloadErr } = await serviceClient.storage
        .from("certificates")
        .download(foundCert.certificate_url);

      if (downloadErr || !fileBlob) {
        return new Response(
          JSON.stringify({ status: "inconclusive", trust_score: 0, message: "Unable to read uploaded document bytes for cryptographic verification." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const bytes = new Uint8Array(await fileBlob.arrayBuffer());
      if (bytes.byteLength === 0 || bytes.byteLength > MAX_TRUSTED_FILE_BYTES || !hasAllowedMagicBytes(bytes)) {
        await serviceClient
          .from("certificates")
          .update({
            certificate_code: normalizedCode,
            verification_status: "invalid",
            trust_score: 0,
            verification_message: "Uploaded file failed server-side magic-byte and size inspection.",
          })
          .eq("id", foundCert.id)
          .eq("user_id", user.id)
          .eq("verification_status", "pending");

        return new Response(
          JSON.stringify({ status: "tampered", trust_score: 0, message: "Uploaded file failed server-side document validation." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      trustedServerFileHash = await sha256BytesHex(bytes);
      ownedCert = foundCert;
    }

    const { data: certRecord, error: dbError } = await serviceClient
      .from("issued_certificates")
      .select("*")
      .eq("certificate_id", normalizedCode)
      .maybeSingle();

    if (dbError) {
      console.error("Database lookup error in verify-certificate");
      return new Response(
        JSON.stringify({ status: "inconclusive", trust_score: 0, message: "Verification system error. Please try again later." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    let result: Record<string, unknown>;
    let dbStatus: "verified" | "inconclusive" | "failed" | "revoked" = "failed";

    if (!certRecord) {
      dbStatus = "failed";
      result = {
        status: "not_found",
        trust_score: 0,
        message: "Certificate ID not found in institutional issuance records.",
      };
    } else if (certRecord.revoked_at) {
      dbStatus = "revoked";
      result = {
        status: "revoked",
        trust_score: 0,
        message: "Certificate was revoked by the issuing institution.",
        course_name: certRecord.course_name,
        issue_date: certRecord.issue_date,
      };
    } else if (certRecord.expires_at && new Date(certRecord.expires_at) < new Date()) {
      dbStatus = "failed";
      result = {
        status: "expired",
        trust_score: 0,
        message: "Certificate has expired.",
        course_name: certRecord.course_name,
        issue_date: certRecord.issue_date,
      };
    } else if (
      ownedCert &&
      certRecord.document_sha256 &&
      (!trustedServerFileHash || certRecord.document_sha256.toLowerCase() !== trustedServerFileHash.toLowerCase())
    ) {
      dbStatus = "failed";
      result = {
        status: "tampered",
        trust_score: 0,
        message: "Server-verified document SHA-256 hash does not match the institution's cryptographic record.",
      };
    } else if (ownedCert) {
      // Candidate claiming a credential: never rely on editable profile full_name alone;
      // require cryptographic recipient_email_hash binding and atomic duplicate-claim guard.
      const { data: existingVerified } = await serviceClient
        .from("certificates")
        .select("id, user_id")
        .ilike("certificate_code", normalizedCode)
        .eq("verification_status", "verified")
        .neq("user_id", user.id)
        .maybeSingle();

      if (existingVerified) {
        dbStatus = "failed";
        result = {
          status: "duplicate_claim",
          trust_score: 0,
          message: "This Certificate ID is already verified under another candidate account.",
        };
      } else if (!certRecord.recipient_email_hash || !user.email) {
        dbStatus = "inconclusive";
        result = {
          status: "inconclusive",
          trust_score: 0,
          message: "Verification inconclusive: issuing institution has not bound a verified recipient email hash to this credential.",
        };
      } else {
        const callerEmailHash = await sha256Hex(user.email.trim().toLowerCase());
        if (callerEmailHash !== certRecord.recipient_email_hash.toLowerCase()) {
          dbStatus = "failed";
          result = {
            status: "identity_mismatch",
            trust_score: 0,
            message: "Issued credential holder email hash does not match your verified account.",
          };
        } else {
          dbStatus = "verified";
          result = {
            status: "verified",
            trust_score: 100,
            message: "Certificate verified against institutional issuance records, cryptographic hash, and verified account identity.",
            student_name: certRecord.student_name,
            course_name: certRecord.course_name,
            issue_date: certRecord.issue_date,
          };
        }
      }
    } else {
      // Direct lookup by authorized recruiter / institution / admin (no portfolio claim)
      dbStatus = "verified";
      result = {
        status: "verified",
        trust_score: 100,
        message: "Certificate Verified Successfully",
        course_name: certRecord.course_name,
        issue_date: certRecord.issue_date,
        ...(isRecruiterOrAdmin || certRecord.institution_id === user.id
          ? { student_name: certRecord.student_name }
          : {}),
      };
    }

    // Atomic conditional update strictly on caller's still-pending certificate row
    if (ownedCert) {
      const aiNote = ai_supporting_evidence
        ? { ...ai_supporting_evidence, supporting_only: true }
        : { supporting_only: true };

      const { error: claimUpdateErr } = await serviceClient
        .from("certificates")
        .update({
          certificate_code: normalizedCode,
          file_sha256: trustedServerFileHash,
          verification_status: dbStatus,
          trust_score: dbStatus === "verified" ? 100 : 0,
          verified_at: dbStatus === "verified" ? new Date().toISOString() : null,
          verification_message: String(result.message || ""),
          ai_evidence: aiNote,
        })
        .eq("id", ownedCert.id)
        .eq("user_id", user.id)
        .eq("verification_status", "pending")
        .select("id")
        .single();

      if (claimUpdateErr) {
        if (claimUpdateErr.code === "23505") {
          return new Response(
            JSON.stringify({
              status: "duplicate_claim",
              trust_score: 0,
              message: "This Certificate ID was concurrently verified by another candidate account.",
            }),
            { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
        return new Response(
          JSON.stringify({
            status: "inconclusive",
            trust_score: 0,
            message: "Concurrent verification conflict; please retry.",
          }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // Only log recruiter verification audits for authenticated users with the 'recruiter' role
    if (roleSet.has("recruiter")) {
      try {
        await serviceClient.from("verification_logs").insert({
          certificate_id: normalizedCode,
          recruiter_id: user.id,
          status: String(result.status),
          trust_score: Number(result.trust_score || 0),
        });
      } catch {
        console.error("Failed to record verification log");
      }
    }

    return new Response(JSON.stringify(result), {
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
        "X-RateLimit-Remaining": String(rate.remaining),
      },
    });
  } catch {
    console.error("Unhandled error in verify-certificate");
    return new Response(
      JSON.stringify({ status: "inconclusive", trust_score: 0, message: "Verification system error." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
