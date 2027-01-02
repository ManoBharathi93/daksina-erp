export class AuthInputError extends Error {}

export async function readAuthBody(request: Request): Promise<Record<string, unknown>> {
  if (Number(request.headers.get('content-length')) > 4096) throw new AuthInputError('Request is too large.');
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new AuthInputError('Send a JSON request.');
  }
  const reader = request.body?.getReader();
  if (!reader) throw new AuthInputError('Request body is required.');
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 4096) {
        await reader.cancel();
        throw new AuthInputError('Request is too large.');
      }
      chunks.push(value);
    }
    const body: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new AuthInputError('Invalid request.');
    return body as Record<string, unknown>;
  } catch (error) {
    if (error instanceof AuthInputError) throw error;
    throw new AuthInputError('Invalid JSON request.');
  } finally { reader.releaseLock(); }
}
