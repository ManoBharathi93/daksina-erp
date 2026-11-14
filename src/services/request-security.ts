const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function normalizeOrigin(value: string): string | null {
  try {
    return new URL(value).origin.toLowerCase();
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
  if (input.secFetchSite?.toLowerCase() === 'cross-site') return false;

  // Non-browser administrative clients do not always send Origin. They still
  // cannot exploit a user's HttpOnly cookie, so permit them unless the browser
  // explicitly identifies the request as cross-site.
  if (!input.origin) return true;
  const actualOrigin = normalizeOrigin(input.origin);
  if (!actualOrigin) return false;

  if (input.configuredOrigin) {
    return actualOrigin === normalizeOrigin(input.configuredOrigin);
  }

  const host = (input.forwardedHost || input.host || '').split(',')[0].trim().toLowerCase();
  if (!host) return false;
  const protocol = (input.forwardedProto || input.requestProtocol || 'http').split(',')[0].trim().replace(':', '').toLowerCase();
  return actualOrigin === `${protocol}://${host}`;
}
