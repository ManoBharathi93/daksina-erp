import { describe, expect, it } from 'vitest';
import { isTrustedMutationRequest } from '@/services/request-security';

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
    expect(isTrustedMutationRequest({ ...base, origin: 'https://evil.example' })).toBe(false);
  });

  it('accepts safe methods and non-browser administration clients', () => {
    expect(isTrustedMutationRequest({ ...base, method: 'GET', origin: 'https://evil.example' })).toBe(true);
    expect(isTrustedMutationRequest({ ...base, origin: null, secFetchSite: null })).toBe(true);
  });
});
