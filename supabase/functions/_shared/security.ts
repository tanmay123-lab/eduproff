// @ts-nocheck

export function parseBearerToken(req: Request): string | null {
  const authHeader = req.headers.get("Authorization") || req.headers.get("authorization");
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

export function extractClientIp(req: Request): string {
  const cfIp = req.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "unknown";
}

export async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetTime: number;
}

/**
 * Atomically enforces rate limits via PostgreSQL `increment_rate_limit` RPC.
 * Fails closed if the rate limiter RPC errors.
 */
export async function enforceRateLimit(
  supabaseAdmin: any,
  key: string,
  windowMs: number,
  maxRequests: number
): Promise<RateLimitResult> {
  try {
    const { data, error } = await supabaseAdmin.rpc("increment_rate_limit", {
      p_key: key,
      p_window_ms: windowMs,
      p_max_requests: maxRequests,
    });

    if (error || !Array.isArray(data) || data.length === 0) {
      console.error("Rate limit RPC failed closed");
      return {
        allowed: false,
        remaining: 0,
        resetTime: Date.now() + windowMs,
      };
    }

    const row = data[0];
    return {
      allowed: Boolean(row.allowed),
      remaining: typeof row.remaining === "number" ? row.remaining : 0,
      resetTime: typeof row.reset_time === "number" ? row.reset_time : Date.now() + windowMs,
    };
  } catch {
    console.error("Rate limit check threw exception; failing closed");
    return {
      allowed: false,
      remaining: 0,
      resetTime: Date.now() + windowMs,
    };
  }
}
