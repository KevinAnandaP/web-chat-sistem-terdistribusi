/**
 * Rate limiter in-memory sederhana (fixed window).
 *
 * Cukup untuk deployment satu proses (Next.js standalone di satu container).
 * Bila nanti dijalankan multi-replica, ganti penyimpanannya dengan Redis.
 */
interface Bucket {
  count: number;
  resetAt: number;
}

declare global {
  var __rateLimitBuckets: Map<string, Bucket> | undefined;
}

function getBuckets(): Map<string, Bucket> {
  if (!global.__rateLimitBuckets) {
    global.__rateLimitBuckets = new Map();
  }
  return global.__rateLimitBuckets;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

/**
 * @param key      Pengenal unik, misalnya `login:${ip}`.
 * @param limit    Jumlah maksimum percobaan dalam satu jendela.
 * @param windowMs Panjang jendela dalam milidetik.
 */
export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const buckets = getBuckets();
  const now = Date.now();
  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: Math.ceil(windowMs / 1000) };
  }

  bucket.count += 1;

  if (bucket.count > limit) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }

  return { allowed: true, retryAfterSeconds: Math.ceil((bucket.resetAt - now) / 1000) };
}

/**
 * Ambil alamat klien dari header proxy, fallback ke koneksi langsung.
 * Hanya percaya X-Forwarded-For bila TRUST_PROXY=true (di belakang reverse proxy).
 */
export function clientKey(request: Request, scope: string): string {
  if (process.env.TRUST_PROXY === "true") {
    const forwarded = request.headers.get("x-forwarded-for");
    if (forwarded) {
      const first = forwarded.split(",")[0]?.trim();
      if (first) return `${scope}:${first}`;
    }
  }
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return `${scope}:${realIp}`;
  return `${scope}:unknown`;
}
