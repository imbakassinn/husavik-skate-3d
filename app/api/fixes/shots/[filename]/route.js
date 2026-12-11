import { NextResponse } from 'next/server';
import { readScreenshot } from '@/lib/fixesStore';

export const dynamic = 'force-dynamic';

export async function GET(_request, { params }) {
  try {
    const { filename } = await params;
    const file = await readScreenshot(filename);
    if (!file) {
      return NextResponse.json({ error: 'Mynd fannst ekki' }, { status: 404 });
    }
    return new NextResponse(file.buffer, {
      status: 200,
      headers: {
        'Content-Type': file.contentType,
        'Cache-Control': 'public, max-age=86400',
      },
    });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Villa við að sækja mynd' }, { status: 500 });
  }
}
