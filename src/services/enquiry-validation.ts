import { z } from 'zod';

export const enquiryStatuses = ['new', 'contacted', 'quoted', 'won', 'closed'] as const;
export const enquiryInput = z.object({
  submissionKey: z.uuid(),
  name: z.string().trim().min(2).max(100),
  company: z.string().trim().min(2).max(120),
  email: z.email().max(254).transform(value => value.toLowerCase()),
  service: z.enum(['Boilers & power plants', 'Structural fabrication', 'Process piping & utilities', 'Maintenance & shutdowns', 'Other engineering requirement']),
  message: z.string().trim().min(10).max(1500),
  website: z.string().max(0).optional(),
});
export const enquiryUpdate = z.object({ status: z.enum(enquiryStatuses), note: z.string().trim().max(2000).default('') });

export async function readEnquiryBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('Empty request');
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 12000) { await reader.cancel(); throw new Error('Request too large'); }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
