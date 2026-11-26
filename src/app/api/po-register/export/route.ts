import { NextRequest, NextResponse } from 'next/server';
import { AuthService } from '@/services/auth';
import { csvCell, getPoRegister, poRoles } from '@/services/po-register';

export async function GET(req: NextRequest) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!poRoles.has(session.role)) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  const month = req.nextUrl.searchParams.get('month') || '';
  try {
    const register = await getPoRegister(session, month, req.nextUrl.searchParams.get('customer') || '', req.nextUrl.searchParams.get('search') || '');
    const rows = [
      ['PO date', 'PO number', 'Customer', 'Project', 'Site', 'Work description', 'Original basic value', 'Additional value', 'Revised basic value', 'GST %', 'GST amount', 'Total incl GST', 'Status', 'Original PDF attached'],
      ...register.entries.map(e => [e.poDate, e.poNumber, e.customerName, e.projectName, e.siteLocation, e.workDescription, e.amounts.basic, e.amounts.additions, e.amounts.revised, e.gstPercent, e.amounts.gst, e.amounts.total, e.status, e.documentKey ? 'Yes' : 'No']),
    ];
    const csv = '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
    return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="customer-po-register-${month}.csv"`, 'Cache-Control': 'private, no-store' } });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not export register.' }, { status: 400 }); }
}
