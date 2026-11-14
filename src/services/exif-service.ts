import exifr from 'exifr';
import sharp from 'sharp';

export interface ExifExtractionResult {
  exifCaptureTime: Date | null;
  captureTimezoneStatus: 'verified' | 'detected_utc_offset' | 'missing' | 'unsupported';
  metadataStatus: 'present' | 'missing' | 'invalid';
  timestampDifferenceSeconds: number | null;
  isFlaggedForReview: boolean;
  flagReason: string | null;
}

export class ExifService {
  /**
   * Honest EXIF metadata parser for attendance verification.
   * Compares capture timestamp with server UTC timestamp.
   * Does NOT claim tamper-proof proof of presence.
   */
  public static async analyzeAttendancePhoto(
    imageBuffer: Buffer,
    serverReceivedAt: Date = new Date(),
    diffThresholdMinutes: number = 15
  ): Promise<ExifExtractionResult> {
    try {
      // Parse EXIF tags (DateTimeOriginal, CreateDate, ModifyDate, OffsetTime)
      const parsed = await exifr.parse(imageBuffer, [
        'DateTimeOriginal',
        'CreateDate',
        'ModifyDate',
        'OffsetTime',
        'OffsetTimeOriginal',
      ]);

      if (!parsed) {
        return {
          exifCaptureTime: null,
          captureTimezoneStatus: 'missing',
          metadataStatus: 'missing',
          timestampDifferenceSeconds: null,
          isFlaggedForReview: true,
          flagReason: 'Missing EXIF metadata: Photo lacks camera capture timestamp.',
        };
      }

      const captureDateRaw = parsed.DateTimeOriginal || parsed.CreateDate || parsed.ModifyDate;

      if (!captureDateRaw || !(captureDateRaw instanceof Date) || isNaN(captureDateRaw.getTime())) {
        return {
          exifCaptureTime: null,
          captureTimezoneStatus: 'missing',
          metadataStatus: 'missing',
          timestampDifferenceSeconds: null,
          isFlaggedForReview: true,
          flagReason: 'Missing or unreadable capture timestamp in EXIF headers.',
        };
      }

      const exifCaptureTime = captureDateRaw;
      const offset = parsed.OffsetTimeOriginal || parsed.OffsetTime;
      const captureTimezoneStatus = offset ? 'detected_utc_offset' : 'verified';

      // Discrepancy in seconds between server received time and camera capture time
      const diffSeconds = Math.abs(
        Math.round((serverReceivedAt.getTime() - exifCaptureTime.getTime()) / 1000)
      );

      const thresholdSeconds = diffThresholdMinutes * 60;
      let isFlagged = false;
      let flagReason: string | null = null;

      if (diffSeconds > thresholdSeconds) {
        isFlagged = true;
        const diffMinutes = Math.round(diffSeconds / 60);
        flagReason = `Time discrepancy detected: Photo was taken ${diffMinutes} minutes before/after server submission (Threshold: ${diffThresholdMinutes}m).`;
      }

      return {
        exifCaptureTime,
        captureTimezoneStatus,
        metadataStatus: 'present',
        timestampDifferenceSeconds: diffSeconds,
        isFlaggedForReview: isFlagged,
        flagReason,
      };
    } catch (err: any) {
      return {
        exifCaptureTime: null,
        captureTimezoneStatus: 'unsupported',
        metadataStatus: 'invalid',
        timestampDifferenceSeconds: null,
        isFlaggedForReview: true,
        flagReason: `Could not parse EXIF metadata: ${err?.message || 'Corrupted header'}`,
      };
    }
  }

  /**
   * Strips sensitive GPS and extraneous metadata from image to produce safe display copy.
   */
  public static async createSafeDisplayCopy(imageBuffer: Buffer): Promise<Buffer> {
    return sharp(imageBuffer)
      .resize(800, 800, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toBuffer();
  }
}
