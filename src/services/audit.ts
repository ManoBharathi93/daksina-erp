import { db } from '../db';
import { auditLogs } from '../db/schema';
import { eq, desc, and } from 'drizzle-orm';

export interface AuditEventParams {
  actorId?: string | null;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string;
  oldValues?: any;
  newValues?: any;
  reason: string;
  ipAddress?: string | null;
}

export class AuditService {
  /**
   * Records an immutable server-side audit log event
   */
  public static async log(params: AuditEventParams): Promise<void> {
    try {
      const retentionDate = new Date();
      retentionDate.setFullYear(retentionDate.getFullYear() + 10); // Audit logs preserved for 10 years

      await db.insert(auditLogs).values({
        actorId: params.actorId || null,
        actorName: params.actorName,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        oldValues: params.oldValues ? JSON.stringify(params.oldValues) : null,
        newValues: params.newValues ? JSON.stringify(params.newValues) : null,
        reason: params.reason,
        ipAddress: params.ipAddress || null,
        retentionUntil: retentionDate.toISOString().split('T')[0],
      });
    } catch (err) {
      // Never crash critical transaction if audit write fails, but output severe warning
      console.error('[CRITICAL AUDIT ERROR] Failed to record audit log:', err);
    }
  }

  /**
   * Retrieves audit logs for an entity
   */
  public static async getLogsForEntity(entityType: string, entityId: string) {
    return db
      .select()
      .from(auditLogs)
      .where(and(eq(auditLogs.entityType, entityType), eq(auditLogs.entityId, entityId)))
      .orderBy(desc(auditLogs.createdAt))
      .limit(100);
  }

  /**
   * Retrieves system-wide recent audit history
   */
  public static async getRecentLogs(limit: number = 50) {
    return db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(limit);
  }
}
