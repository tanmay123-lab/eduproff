// @ts-nocheck
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { z } from "https://deno.land/x/zod@v3.23.8/mod.ts";
import { buildCorsHeaders } from "../_shared/cors.ts";
import { enforceRateLimit, extractClientIp, sha256Hex } from "../_shared/security.ts";

const PublicVerifySchema = z.union([
  z.object({
    shareToken: z.string().trim().min(16).max(200),
    certificateId: z.string().trim().max(100).optional(),
  }),
  z.object({
    certificateId: z.string().trim().min(1).max(100),
    shareToken: z.string().trim().max(200).optional(),
  }),
]);

const RATE_LIMIT_CONFIG = {
  maxRequests: 20,
  windowMs: 5 * 60 * 1000,
  keyPrefix: "public-verify",
};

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
      return new Response(JSON.stringify({ error: "Service unavailable" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceKey);

    const ipHash = await sha256Hex(extractClientIp(req));
    const rateLimitResult = await enforceRateLimit(
      supabaseAdmin,
      `${RATE_LIMIT_CONFIG.keyPrefix}:${ipHash}`,
      RATE_LIMIT_CONFIG.windowMs,
      RATE_LIMIT_CONFIG.maxRequests
    );

    if (!rateLimitResult.allowed) {
      return new Response(
        JSON.stringify({ error: "Too many requests. Please try again later." }),
        {
          status: 429,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
            "X-RateLimit-Limit": String(RATE_LIMIT_CONFIG.maxRequests),
            "X-RateLimit-Remaining": "0",
            "X-RateLimit-Reset": String(rateLimitResult.resetTime),
          },
        }
      );
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return new Response(JSON.stringify({ error: "Invalid request body" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const validated = PublicVerifySchema.safeParse(body);
    if (!validated.success) {
      return new Response(JSON.stringify({ error: "Invalid verification parameters" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const headers = {
      ...corsHeaders,
      "Content-Type": "application/json",
      "X-RateLimit-Remaining": String(rateLimitResult.remaining),
    };

    // Path 1: Scoped, expiring, revocable candidate verification share token (atomic RPC)
    if (validated.data.shareToken) {
      const tokenHash = await sha256Hex(validated.data.shareToken);
      const { data: rows, error: rpcErr } = await supabaseAdmin.rpc("consume_verification_share", {
        p_token_hash: tokenHash,
        p_ip_hash: ipHash,
      });

      if (rpcErr) {
        return new Response(JSON.stringify({ error: "Verification failed" }), { status: 500, headers });
      }

      const row = Array.isArray(rows) ? rows[0] : null;
      if (!row || !row.found) {
        return new Response(
          JSON.stringify({ found: false, message: "Verification link is invalid, expired, or revoked." }),
          { headers }
        );
      }

      return new Response(
        JSON.stringify({
          found: true,
          certificate: {
            id: row.certificate_id,
            title: row.title,
            issuer: row.issuer,
            status: row.status,
            issueDate: row.issue_date,
            verifiedAt: row.verified_at,
          },
        }),
        { headers }
      );
    }

    // Path 2: Public lookup strictly against official issued_certificates (no candidate PII returned)
    const certificateId = validated.data.certificateId!;
    const { data: issued, error: issuedError } = await supabaseAdmin
      .from("issued_certificates")
      .select("certificate_id, course_name, issue_date, issued_at, revoked_at, expires_at")
      .eq("certificate_id", certificateId)
      .maybeSingle();

    if (issuedError) {
      return new Response(JSON.stringify({ error: "Failed to verify certificate" }), { status: 500, headers });
    }

    if (!issued) {
      return new Response(JSON.stringify({ found: false, message: "No certificate found with this ID" }), { headers });
    }

    const isRevoked = Boolean(issued.revoked_at);
    const isExpired = Boolean(issued.expires_at && new Date(issued.expires_at) < new Date());
    const status = isRevoked ? "revoked" : isExpired ? "expired" : "verified";

    return new Response(
      JSON.stringify({
        found: true,
        certificate: {
          id: issued.certificate_id,
          title: issued.course_name,
          issuer: "Issuing institution",
          status,
          issueDate: issued.issue_date,
          verifiedAt: issued.issued_at,
        },
      }),
      { headers }
    );
  } catch {
    console.error("Error in public-verify");
    return new Response(JSON.stringify({ error: "Verification failed" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
