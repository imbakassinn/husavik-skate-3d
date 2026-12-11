import { NextResponse } from 'next/server';
import { createFix, getStoreDebugInfo, listFixes } from '@/lib/fixesStore';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const url = new URL(request.url);
    if (url.searchParams.get('debug') === '1') {
      return NextResponse.json(getStoreDebugInfo(), {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      });
    }
    const items = await listFixes();
    return NextResponse.json(items, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Villa við að sækja tillögur' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const payload = await request.json();
    const created = await createFix(payload);
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    const status = err.message === 'Vantar heiti byggingar' ? 400 : 500;
    return NextResponse.json({ error: err.message || 'Villa við að vista tillögu' }, { status });
  }
}
