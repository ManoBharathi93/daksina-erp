import { NextResponse } from 'next/server';
import { db } from '@/db';
import { sql } from 'drizzle-orm';
import { getStorageProvider } from '@/services/storage';

export async function GET() {
  try {
    // 1. Check PostgreSQL database connectivity
    await db.execute(sql`SELECT 1`);

    // 2. Check Storage provider status
    const storage = getStorageProvider();
    await storage.healthCheck();

    return NextResponse.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      database: 'connected',
      storage: 'ready',
      version: '1.0.0',
    });
  } catch {
    return NextResponse.json(
      {
        status: 'unhealthy',
        error: 'System health check failed',
      },
      { status: 503 }
    );
  }
}
