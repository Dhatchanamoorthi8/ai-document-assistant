import { NextResponse } from 'next/server';
import { setDocumentText } from '@/lib/documentStore';

export async function POST(req: Request) {
  try {
    const { fileName, fileText } = await req.json();
    
    if (fileText !== undefined) {
      setDocumentText(fileText, fileName || '');
      console.log(`Context synchronized on server for document: "${fileName}" (${fileText.length} chars)`);
    }
    
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error in sync-context API:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to sync context' },
      { status: 500 }
    );
  }
}
