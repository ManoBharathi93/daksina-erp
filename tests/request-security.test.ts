import { describe, expect, it } from 'vitest';
import { isTrustedMutationRequest, secureSessionCookie } from '@/services/request-security';

const base = {
  method: 'POST',
  origin: 'https://erp.example.com',
  secFetchSite: 'same-origin',
  host: 'app:3000',
  forwardedHost: 'erp.example.com',
  forwardedProto: 'https',
  requestProtocol: 'http:',
};

describe('request mutation origin protection', () => {
  it('accepts same-origin mutations behind the HTTPS gateway', () => {
    expect(isTrustedMutationRequest(base)).toBe(true);
  });

  it('rejects cross-site browser requests and mismatched origins', () => {
    expect(isTrustedMutationRequest({ ...base, secFetchSite: 'cross-site' })).toBe(false);
    expect(isTrustedMutationRequest({ ...base, secFetchSite: 'same-site' })).toBe(false);
    expect(isTrustedMutationRequest({ ...base, origin: 'https://evil.example' })).toBe(false);
  });

  it('accepts safe methods and non-browser administration clients', () => {
    expect(isTrustedMutationRequest({ ...base, method: 'GET', origin: 'https://evil.example' })).toBe(true);
    expect(isTrustedMutationRequest({ ...base, origin: null, secFetchSite: null })).toBe(true);
  });

  it.each(['localhost:3000', '127.0.0.1:3000', '192.168.1.25:3001', '[::1]:3000'])(
    'accepts the actual local/LAN origin %s despite a stale canonical URL', host => {
      expect(isTrustedMutationRequest({
        ...base, host, forwardedHost: null, forwardedProto: null,
        origin: 'http://' + host, configuredOrigin: 'http://localhost:3000',
      })).toBe(true);
    },
  );

  it('accepts a changing tunnel address without trusting other tunnel origins', () => {
    const request = {
      ...base, host: 'new-tunnel.trycloudflare.com', forwardedHost: null,
      origin: 'https://new-tunnel.trycloudflare.com', configuredOrigin: 'https://old-tunnel.trycloudflare.com',
    };
    expect(isTrustedMutationRequest(request)).toBe(true);
    expect(isTrustedMutationRequest({ ...request, origin: 'https://unrelated.trycloudflare.com' })).toBe(false);
    expect(isTrustedMutationRequest({ ...request, secFetchSite: 'cross-site' })).toBe(false);
  });

  it('continues to reject another host, scheme or port with a stale canonical URL', () => {
    for (const origin of ['http://erp.example.com', 'https://erp.example.com:8443', 'https://other.example.com']) {
      expect(isTrustedMutationRequest({ ...base, origin, configuredOrigin: 'http://localhost:3000' })).toBe(false);
    }
  });

  it.each(['null', 'https://erp.example.com/extra', 'https://user@erp.example.com', 'https://erp.example.com?x=1', 'ftp://erp.example.com'])(
    'rejects malformed browser origin %s', origin => {
      expect(isTrustedMutationRequest({ ...base, origin })).toBe(false);
    },
  );

  it('marks HTTPS cookies Secure while supporting local HTTP in auto mode', () => {
    expect(secureSessionCookie('auto', true)).toBe(true);
    expect(secureSessionCookie('false', true)).toBe(true);
    expect(secureSessionCookie('auto', false)).toBe(false);
    expect(secureSessionCookie('true', false)).toBe(true);
    expect(secureSessionCookie(undefined, false)).toBe(true);
  });
});
