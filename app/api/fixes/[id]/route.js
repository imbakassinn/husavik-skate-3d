import { NextResponse } from 'next/server';
import { removeFix } from '@/lib/fixesStore';

export const dynamic = 'force-dynamic';

export async function DELETE(_request, { params }) {
  try {
    const { id } = await params;
    const result = await removeFix(id);
    if (!result) {
      return NextResponse.json({ error: 'Tillaga fannst ekki' }, { status: 404 });
    }
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Villa við að eyða tillögu' }, { status: 500 });
  }
}
