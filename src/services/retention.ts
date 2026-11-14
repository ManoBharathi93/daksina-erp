import { db } from '../db';
import { retentionPolicies } from '../db/schema';
import { eq } from 'drizzle-orm';

export interface RetentionPolicyCheck {
  canDelete: boolean;
  reason?: string;
}

export class RetentionService {
  /**
   * Computes the retention expiration date for a new record based on record type
   * Default: Current Date + configured retention years (minimum 5 years)
   */
  public static calculateRetentionDate(years: number = 5): string {
    const d = new Date();
    d.setFullYear(d.getFullYear() + Math.max(years, 5));
    return d.toISOString().split('T')[0];
  }

  /**
   * Evaluates whether a record can be purged under retention compliance rules
   */
  public static canPurgeRecord(
    retentionUntilDateStr?: string | null,
    isLegalHold: boolean = false
  ): RetentionPolicyCheck {
    if (isLegalHold) {
      return {
        canDelete: false,
        reason: 'Record is subject to an active Legal Hold. Deletion is strictly prohibited.',
      };
    }

    if (!retentionUntilDateStr) {
      return {
        canDelete: false,
        reason: 'Record lacks explicit retention date. Under 5-year retention rules, unclassified records cannot be deleted.',
      };
    }

    const retentionUntil = new Date(retentionUntilDateStr);
    const now = new Date();

    if (now < retentionUntil) {
      const remainingDays = Math.ceil((retentionUntil.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      return {
        canDelete: false,
        reason: `Statutory 5-year retention active until ${retentionUntilDateStr} (${remainingDays} days remaining). Record cannot be purged.`,
      };
    }

    return { canDelete: true };
  }
}
