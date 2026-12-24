// Basic abuse protection for the chatbot API routes.
//
// NOTE: state lives in memory of one serverless instance, so limits are best-effort
// (they reset on cold starts and are not shared across instances). The real hard stop
// is the monthly spend cap on the Gemini project.

const ALLOWED_HOSTS = new Set([
  "ivan-nychyporuk.me",
  "www.ivan-nychyporuk.me",
  "personal-website-one-eta-31.vercel.app",
  "localhost",
  "127.0.0.1",
]);

export function isAllowedOrigin(req: Request): boolean {
  const source = req.headers.get("origin") ?? req.headers.get("referer");
  if (!source) return false;
  try {
    return ALLOWED_HOSTS.has(new URL(source).hostname);
  } catch {
    return false;
  }
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

interface Limits {
  perMinute: number;
  perHour: number;
  perDayGlobal: number;
}

const hits = new Map<string, number[]>();
const globalDay = new Map<string, { day: string; count: number }>();

/** Returns true if the request is allowed (and records it). */
export function allow(bucket: string, ip: string, limits: Limits): boolean {
  const now = Date.now();

  const today = new Date(now).toISOString().slice(0, 10);
  const g = globalDay.get(bucket);
  if (!g || g.day !== today) globalDay.set(bucket, { day: today, count: 0 });
  const gg = globalDay.get(bucket)!;
  if (gg.count >= limits.perDayGlobal) return false;

  const key = `${bucket}:${ip}`;
  const recent = (hits.get(key) ?? []).filter((t) => now - t < 3_600_000);
  const lastMinute = recent.filter((t) => now - t < 60_000).length;
  if (lastMinute >= limits.perMinute || recent.length >= limits.perHour) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  gg.count += 1;

  // keep the map from growing forever
  if (hits.size > 5000) {
    for (const [k, v] of hits) {
      if (!v.some((t) => now - t < 3_600_000)) hits.delete(k);
    }
  }
  return true;
}
