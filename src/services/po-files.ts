import crypto from 'crypto';
import { getStorageProvider, validateUploadedFile } from './storage';

export async function storePoPdf(value: FormDataEntryValue | null, folder: string) {
  if (!(value instanceof File) || !value.size) return null;
  const buffer = Buffer.from(await value.arrayBuffer());
  const checked = validateUploadedFile(buffer, value.type, value.name);
  if (!checked.valid || checked.detectedMime !== 'application/pdf') throw new Error('Attach a valid PDF up to 10 MB.');
  const key = `customer-pos/${folder}/${crypto.randomUUID()}`;
  await getStorageProvider().saveFile(key, buffer, 'application/pdf');
  return { key, fileName: value.name };
}
