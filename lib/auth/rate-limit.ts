/**
 * Tiny in-memory login rate limiter (PRD: 5 attempts per username per 15 min).
 * In-memory is acceptable at hobby scale; a cold start simply resets counters,
 * which fails open — fine here. Swap for a Neon table row if that ever matters.
 */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

interface Attempt {
  count: number;
  resetAt: number;
}

const attempts = new Map<string, Attempt>();

export function isRateLimited(key: string): boolean {
  const entry = attempts.get(key);
  if (!entry || Date.now() > entry.resetAt) {
    return false;
  }
  return entry.count >= MAX_ATTEMPTS;
}

export function registerFailure(key: string): void {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || now > entry.resetAt) {
    attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return;
  }
  entry.count += 1;
}

export function resetAttempts(key: string): void {
  attempts.delete(key);
}
