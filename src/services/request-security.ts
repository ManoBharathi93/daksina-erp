const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function normalizeOrigin(value: string): string | null {
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password
      || url.pathname !== '/' || url.search || url.hash) return null;
    return url.origin.toLowerCase();
  } catch {
    return null;
  }
}

export function isTrustedMutationRequest(input: {
  method: string;
  origin: string | null;
  secFetchSite: string | null;
  host: string | null;
  forwardedHost: string | null;
  forwardedProto: string | null;
  requestProtocol: string;
  configuredOrigin?: string;
}): boolean {
  if (!UNSAFE_METHODS.has(input.method.toUpperCase())) return true;
  if (['cross-site', 'same-site'].includes(input.secFetchSite?.toLowerCase() || '')) return false;

  // Non-browser administrative clients do not always send Origin. They still
  // cannot exploit a user's HttpOnly cookie, so permit them unless the browser
  // explicitly identifies the request as cross-site.
  if (!input.origin) return true;
  const actualOrigin = normalizeOrigin(input.origin);
  if (!actualOrigin) return false;

  // The configured URL is canonical, not the only address serving this app.
  // Local, LAN and changing tunnel URLs must still match the request's origin.
  if (input.configuredOrigin && actualOrigin === normalizeOrigin(input.configuredOrigin)) return true;

  const host = (input.forwardedHost || input.host || '').split(',')[0].trim().toLowerCase();
  if (!host) return false;
  const protocol = (input.forwardedProto || input.requestProtocol || 'http').split(',')[0].trim().replace(':', '').toLowerCase();
  if (protocol !== 'http' && protocol !== 'https') return false;
  return actualOrigin === normalizeOrigin(`${protocol}://${host}`);
}

export function secureSessionCookie(setting: string | undefined, httpsRequest: boolean): boolean {
  // HTTPS always gets Secure cookies, including PCs also serving local HTTP.
  return httpsRequest || (setting !== 'auto' && setting !== 'false');
}
