import { NextResponse } from 'next/server';
import { AuthService } from '@/services/auth';

export async function POST() {
  await AuthService.destroySession();
  return NextResponse.json({ success: true, message: 'Logged out successfully.' });
}
