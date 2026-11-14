import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { PostgresStorageProvider } from './postgres-storage';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  HeadBucketCommand,
  type S3ClientConfig,
  type ServerSideEncryption,
} from '@aws-sdk/client-s3';

export interface StorageMetadata {
  key: string;
  sizeBytes: number;
  mimeType: string;
  sha256: string;
  lastModified: Date;
}

export interface StorageProvider {
  healthCheck(): Promise<void>;
  saveFile(key: string, buffer: Buffer, mimeType: string): Promise<StorageMetadata>;
  readFile(key: string): Promise<{ buffer: Buffer; metadata: StorageMetadata }>;
  deleteFile(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
  getMetadata(key: string): Promise<StorageMetadata>;
  computeSha256(buffer: Buffer): string;
}

/**
 * Local Filesystem Storage Provider
 * Keeps files outside the public web root in a secure private folder.
 * Enforces strict path traversal prevention.
 */
export class LocalStorageProvider implements StorageProvider {
  private baseDir: string;

  constructor(customBaseDir?: string) {
    this.baseDir = path.resolve(
      /* turbopackIgnore: true */
      customBaseDir || process.env.LOCAL_STORAGE_DIR || path.join(process.cwd(), 'data', 'storage')
    );
    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true });
    }
  }

  public computeSha256(buffer: Buffer): string {
    return crypto.createHash('sha256').update(buffer).digest('hex');
  }

  async healthCheck(): Promise<void> {
    await fs.promises.mkdir(this.baseDir, { recursive: true });
    await fs.promises.access(this.baseDir, fs.constants.R_OK | fs.constants.W_OK);
  }

  private resolveSafePath(key: string): string {
    // Prevent directory traversal attacks
    const sanitizedKey = key.replace(/(\.\.[\/\\])+/g, '').replace(/^[\\\/]+/, '');
    const fullPath = path.resolve(this.baseDir, sanitizedKey);
    if (!fullPath.startsWith(this.baseDir)) {
      throw new Error(`Security Violation: Path traversal detected for key "${key}"`);
    }
    return fullPath;
  }

  async saveFile(key: string, buffer: Buffer, mimeType: string): Promise<StorageMetadata> {
    const fullPath = this.resolveSafePath(key);
    const parentDir = path.dirname(fullPath);
    if (!fs.existsSync(parentDir)) {
      fs.mkdirSync(parentDir, { recursive: true });
    }

    await fs.promises.writeFile(fullPath, buffer);
    const sha256 = this.computeSha256(buffer);
    const stats = await fs.promises.stat(fullPath);

    return {
      key,
      sizeBytes: stats.size,
      mimeType,
      sha256,
      lastModified: stats.mtime,
    };
  }

  async readFile(key: string): Promise<{ buffer: Buffer; metadata: StorageMetadata }> {
    const fullPath = this.resolveSafePath(key);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`File not found: ${key}`);
    }

    const buffer = await fs.promises.readFile(fullPath);
    const stats = await fs.promises.stat(fullPath);
    const sha256 = this.computeSha256(buffer);

    return {
      buffer,
      metadata: {
        key,
        sizeBytes: stats.size,
        mimeType: 'application/octet-stream',
        sha256,
        lastModified: stats.mtime,
      },
    };
  }

  async deleteFile(key: string): Promise<void> {
    const fullPath = this.resolveSafePath(key);
    if (fs.existsSync(fullPath)) {
      await fs.promises.unlink(fullPath);
    }
  }

  async exists(key: string): Promise<boolean> {
    const fullPath = this.resolveSafePath(key);
    return fs.existsSync(fullPath);
  }

  async getMetadata(key: string): Promise<StorageMetadata> {
    const fullPath = this.resolveSafePath(key);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`File not found: ${key}`);
    }

    const stats = await fs.promises.stat(fullPath);
    const buffer = await fs.promises.readFile(fullPath);
    const sha256 = this.computeSha256(buffer);

    return {
      key,
      sizeBytes: stats.size,
      mimeType: 'application/octet-stream',
      sha256,
      lastModified: stats.mtime,
    };
  }
}

/**
 * AWS S3 Private Object Storage Provider
 */
export class S3StorageProvider implements StorageProvider {
  private s3: S3Client;
  private bucket: string;

  constructor() {
    this.bucket = process.env.AWS_S3_BUCKET || 'daksina-private-storage';
    const config: S3ClientConfig = {
      region: process.env.AWS_REGION || 'ap-south-1',
    };
    if (process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY) {
      config.credentials = {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
        sessionToken: process.env.AWS_SESSION_TOKEN || undefined,
      };
    }
    if (process.env.AWS_S3_ENDPOINT) {
      config.endpoint = process.env.AWS_S3_ENDPOINT;
      config.forcePathStyle = process.env.AWS_S3_FORCE_PATH_STYLE === 'true';
    }
    this.s3 = new S3Client(config);
  }

  public computeSha256(buffer: Buffer): string {
    return crypto.createHash('sha256').update(buffer).digest('hex');
  }

  async healthCheck(): Promise<void> {
    await this.s3.send(new HeadBucketCommand({ Bucket: this.bucket }));
  }

  async saveFile(key: string, buffer: Buffer, mimeType: string): Promise<StorageMetadata> {
    const sha256 = this.computeSha256(buffer);
    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: buffer,
        ContentType: mimeType,
        Metadata: { sha256 },
        ServerSideEncryption: (process.env.AWS_S3_SERVER_SIDE_ENCRYPTION || 'AES256') as ServerSideEncryption,
        SSEKMSKeyId: process.env.AWS_S3_KMS_KEY_ID || undefined,
      })
    );

    return {
      key,
      sizeBytes: buffer.length,
      mimeType,
      sha256,
      lastModified: new Date(),
    };
  }

  async readFile(key: string): Promise<{ buffer: Buffer; metadata: StorageMetadata }> {
    const res = await this.s3.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      })
    );

    const streamToBuffer = async (stream: any): Promise<Buffer> => {
      const chunks: any[] = [];
      for await (const chunk of stream) {
        chunks.push(chunk);
      }
      return Buffer.concat(chunks);
    };

    const buffer = await streamToBuffer(res.Body);
    const sha256 = this.computeSha256(buffer);

    return {
      buffer,
      metadata: {
        key,
        sizeBytes: buffer.length,
        mimeType: res.ContentType || 'application/octet-stream',
        sha256,
        lastModified: res.LastModified || new Date(),
      },
    };
  }

  async deleteFile(key: string): Promise<void> {
    await this.s3.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      })
    );
  }

  async exists(key: string): Promise<boolean> {
    try {
      await this.s3.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return true;
    } catch {
      return false;
    }
  }

  async getMetadata(key: string): Promise<StorageMetadata> {
    const res = await this.s3.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
    return {
      key,
      sizeBytes: res.ContentLength || 0,
      mimeType: res.ContentType || 'application/octet-stream',
      sha256: res.Metadata?.sha256 || '',
      lastModified: res.LastModified || new Date(),
    };
  }
}

// Global Factory to obtain active storage provider
let activeProvider: StorageProvider | null = null;

export function getStorageProvider(): StorageProvider {
  if (!activeProvider) {
    const providerType = process.env.STORAGE_PROVIDER || 'local';
    if (providerType === 's3') {
      activeProvider = new S3StorageProvider();
    } else if (providerType === 'postgres') {
      activeProvider = new PostgresStorageProvider();
    } else if (providerType === 'local') {
      activeProvider = new LocalStorageProvider();
    } else {
      throw new Error('Unsupported storage provider.');
    }
  }
  return activeProvider;
}

// Strict Upload Security Validation
export interface FileValidationResult {
  valid: boolean;
  error?: string;
  detectedMime?: string;
}

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

export function validateUploadedFile(
  buffer: Buffer,
  declaredMimeType: string,
  fileName: string
): FileValidationResult {
  if (buffer.length > MAX_FILE_SIZE) {
    return { valid: false, error: 'File size exceeds maximum allowed limit of 10MB.' };
  }

  if (buffer.length < 4) {
    return { valid: false, error: 'File is empty or corrupted.' };
  }

  // Magic bytes inspection
  let detectedMime = '';
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    detectedMime = 'image/jpeg';
  }
  // PNG: 89 50 4E 47
  else if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    detectedMime = 'image/png';
  }
  // PDF: %PDF (25 50 44 46)
  else if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46
  ) {
    detectedMime = 'application/pdf';
  }
  // WebP: RIFF ... WEBP
  else if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    detectedMime = 'image/webp';
  } else {
    return {
      valid: false,
      error: 'Invalid file signature. Only genuine JPG, PNG, WEBP, and PDF documents are permitted.',
    };
  }

  if (!ALLOWED_MIME_TYPES.has(detectedMime)) {
    return { valid: false, error: `Disallowed file type: ${detectedMime}` };
  }

  return { valid: true, detectedMime };
}
