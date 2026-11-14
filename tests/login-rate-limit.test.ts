import { describe, expect, it } from 'vitest';
import { clientIp, LoginRateLimiter } from '@/services/login-rate-limit';

describe('LoginRateLimiter', () => {
  it('blocks repeated credential failures and resets after the window', () => {
    let now = 1_000;
    const limiter = new LoginRateLimiter(() => now);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect(limiter.check('192.0.2.1', 'admin').allowed).toBe(true);
      limiter.recordFailure('192.0.2.1', 'admin');
    }
    expect(limiter.check('192.0.2.1', 'admin').allowed).toBe(false);
    expect(limiter.check('192.0.2.1', 'another-user').allowed).toBe(true);
    now += 15 * 60 * 1000 + 1;
    expect(limiter.check('192.0.2.1', 'admin').allowed).toBe(true);
  });

  it('accepts only a bounded address-like forwarded value', () => {
    expect(clientIp(new Headers({ 'x-forwarded-for': '203.0.113.2, 10.0.0.1' }))).toBe('203.0.113.2');
    expect(clientIp(new Headers({ 'x-forwarded-for': '<script>' }))).toBe('unknown');
  });

  it('cannot bypass credential throttling by rotating spoofed client addresses', () => {
    const limiter = new LoginRateLimiter(() => 1_000);
    for (let attempt = 0; attempt < 10; attempt += 1) {
      expect(limiter.check(`192.0.2.${attempt}`, 'admin').allowed).toBe(true);
      limiter.recordFailure(`192.0.2.${attempt}`, 'admin');
    }
    expect(limiter.check('198.51.100.99', 'admin').allowed).toBe(false);
  });
});
