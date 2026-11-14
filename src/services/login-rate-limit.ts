interface AttemptWindow {
  attempts: number;
  resetsAt: number;
}

const WINDOW_MS = 15 * 60 * 1000;
const MAX_IDENTIFIER_ATTEMPTS = 5;
const MAX_GLOBAL_IDENTIFIER_ATTEMPTS = 10;
const MAX_IP_ATTEMPTS = 30;

export class LoginRateLimiter {
  private readonly attempts = new Map<string, AttemptWindow>();

  constructor(private readonly now: () => number = Date.now) {}

  private window(key: string): AttemptWindow | undefined {
    const current = this.attempts.get(key);
    if (current && current.resetsAt > this.now()) return current;
    if (current) this.attempts.delete(key);
    return undefined;
  }

  check(ipAddress: string, identifier: string): { allowed: boolean; retryAfterSeconds: number } {
    const ip = this.window(`ip:${ipAddress}`);
    const credential = this.window(`credential:${ipAddress}:${identifier.toLowerCase()}`);
    const globalCredential = this.window(`credential-global:${identifier.toLowerCase()}`);
    const blocked = (ip?.attempts ?? 0) >= MAX_IP_ATTEMPTS
      ? ip
      : (credential?.attempts ?? 0) >= MAX_IDENTIFIER_ATTEMPTS
        ? credential
        : (globalCredential?.attempts ?? 0) >= MAX_GLOBAL_IDENTIFIER_ATTEMPTS
          ? globalCredential
          : undefined;
    return {
      allowed: !blocked,
      retryAfterSeconds: blocked ? Math.max(1, Math.ceil((blocked.resetsAt - this.now()) / 1000)) : 0,
    };
  }

  recordFailure(ipAddress: string, identifier: string): void {
    this.increment(`ip:${ipAddress}`);
    this.increment(`credential:${ipAddress}:${identifier.toLowerCase()}`);
    this.increment(`credential-global:${identifier.toLowerCase()}`);
    if (this.attempts.size > 10_000) this.removeExpired();
  }

  clearCredential(ipAddress: string, identifier: string): void {
    this.attempts.delete(`credential:${ipAddress}:${identifier.toLowerCase()}`);
    this.attempts.delete(`credential-global:${identifier.toLowerCase()}`);
  }

  private increment(key: string): void {
    const current = this.window(key);
    this.attempts.set(key, current
      ? { ...current, attempts: current.attempts + 1 }
      : { attempts: 1, resetsAt: this.now() + WINDOW_MS });
  }

  private removeExpired(): void {
    for (const [key, value] of this.attempts) {
      if (value.resetsAt <= this.now()) this.attempts.delete(key);
    }
  }
}

export const loginRateLimiter = new LoginRateLimiter();

export function clientIp(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const candidate = forwarded || headers.get('x-real-ip')?.trim() || 'local';
  return /^[0-9a-f:.\-]{1,64}$/i.test(candidate) ? candidate : 'unknown';
}
