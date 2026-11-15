import { describe, expect, it } from 'vitest';
import { enquiryInput, enquiryUpdate, readEnquiryBody } from '@/services/enquiry-validation';
import { serviceOptions } from '@/services/service-options';

const valid = { submissionKey: '18609b18-dbe2-49b5-8d44-a1a58f8e8049', name: 'Visitor Name', company: 'Test Company', email: 'Visitor@example.com', service: 'Fabrication workshop & structural works', message: 'Please discuss a fabrication project.' };
describe('public enquiry validation', () => {
  it('normalizes emails and rejects malformed or excessive submissions', () => {
    expect(enquiryInput.parse(valid).email).toBe('visitor@example.com');
    for (const patch of [{ email: 'invalid' }, { message: 'short' }, { message: 'x'.repeat(1501) }, { website: 'spam' }, { submissionKey: 'bad' }, { service: 'unknown' }]) expect(enquiryInput.safeParse({ ...valid, ...patch }).success).toBe(false);
  });
  it('accepts each service shown on the capabilities page', () => {
    for (const service of Object.values(serviceOptions)) {
      expect(enquiryInput.safeParse({ ...valid, service }).success).toBe(true);
    }
  });
  it('rejects unsupported follow-up statuses and oversized notes', () => {
    expect(enquiryUpdate.safeParse({ status: 'won', note: 'Confirmed' }).success).toBe(true);
    expect(enquiryUpdate.safeParse({ status: 'deleted' }).success).toBe(false);
    expect(enquiryUpdate.safeParse({ status: 'new', note: 'x'.repeat(2001) }).success).toBe(false);
  });
  it('bounds the actual request body even without Content-Length', async () => {
    await expect(readEnquiryBody(new Request('http://localhost', { method: 'POST', body: 'x'.repeat(12001) }))).rejects.toThrow('Request too large');
    expect(await readEnquiryBody(new Request('http://localhost', { method: 'POST', body: JSON.stringify(valid) }))).toEqual(valid);
  });
});
