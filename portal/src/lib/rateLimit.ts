/**
 * Rate limiter en memoria con ventana deslizante (sliding window) por clave (ej. IP).
 * Protege endpoints críticos contra fuerza bruta y abuso sin dependencias externas.
 */

type Bucket = {
  timestamps: number[];
};

const buckets = new Map<string, Bucket>();

function prune(timestamps: number[], windowMs: number, now: number): number[] {
  const cutoff = now - windowMs;
  return timestamps.filter((t) => t > cutoff);
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now()
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const existing = buckets.get(key);
  const recent = existing ? prune(existing.timestamps, windowMs, now) : [];

  if (recent.length >= limit) {
    const oldest = recent[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, { timestamps: recent });
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  recent.push(now);
  buckets.set(key, { timestamps: recent });
  return { allowed: true, remaining: Math.max(0, limit - recent.length), retryAfterSeconds: 0 };
}

export function peekRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now()
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const existing = buckets.get(key);
  const recent = existing ? prune(existing.timestamps, windowMs, now) : [];
  if (recent.length >= limit) {
    const oldest = recent[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, { timestamps: recent });
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }
  return { allowed: true, remaining: Math.max(0, limit - recent.length), retryAfterSeconds: 0 };
}

export function recordRateLimitHit(key: string, windowMs: number, now: number = Date.now()): void {
  const existing = buckets.get(key);
  const recent = existing ? prune(existing.timestamps, windowMs, now) : [];
  recent.push(now);
  buckets.set(key, { timestamps: recent });
}

export function resetRateLimit(key: string): void {
  buckets.delete(key);
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  return realIp || 'unknown';
}
