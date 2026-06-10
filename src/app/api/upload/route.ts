import { NextResponse } from 'next/server';
import { getIndex } from '@/lib/pinecone';
import { hf, EMBEDDING_MODEL } from '@/lib/huggingface';
import { setDocumentText } from '@/lib/documentStore';

// Import from the actual parser module to avoid pdf-parse's test runner
// which tries to open 'test/data/05-versions-space.pdf'
import pdfParse from 'pdf-parse/lib/pdf-parse.js';
const mammoth = await import('mammoth');
const XLSX = await import('xlsx');

export async function POST(req: Request) {
  try {

    const formData = await req.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    const extension = file.name.split('.').pop()?.toLowerCase();
    let text = '';

    const TEXT_EXTENSIONS = [
      'txt', 'md', 'csv', 'sql', 'json', 'js', 'ts', 'tsx', 'jsx', 
      'py', 'cpp', 'c', 'h', 'hpp', 'java', 'html', 'css', 'sh', 
      'bash', 'go', 'rs', 'xml', 'yaml', 'yml', 'ini', 'log'
    ];

    if (extension === 'pdf') {
      try {
        // Convert file to buffer for pdf-parse
        const bytes = await file.arrayBuffer();
        const buffer = Buffer.from(bytes);
        
        // 1. Extract text from PDF
        const pdfData = await pdfParse(buffer);
        text = pdfData.text || '';

        if (!text.trim()) {
          return NextResponse.json(
            { error: 'Could not extract any text from the PDF. The file may be scanned, image-based, or password-protected.' },
            { status: 400 }
          );
        }
      } catch (pdfError: any) {
        console.error('PDF parsing error caught:', pdfError);
        return NextResponse.json(
          { error: 'Failed to process the PDF file. It may be corrupted, invalid, or formatted incorrectly.' },
          { status: 400 }
        );
      }
    } else if (extension === 'docx') {
      try {
        
        const bytes = await file.arrayBuffer();
        const buffer = Buffer.from(bytes);
        const docxResult = await mammoth.default.extractRawText({ buffer });
        text = docxResult.value || '';

        if (!text.trim()) {
          return NextResponse.json(
            { error: 'Could not extract text from the Word document. The file may be empty or corrupted.' },
            { status: 400 }
          );
        }
      } catch (err: any) {
        console.error('Word extraction error:', err);
        return NextResponse.json(
          { error: 'Failed to process Word document. Please run "npm install mammoth" in the project directory.' },
          { status: 500 }
        );
      }
    } else if (extension === 'xlsx' || extension === 'xls') {
      try {
        
        const bytes = await file.arrayBuffer();
        const workbook = XLSX.read(bytes, { type: 'array' });
        let sheetTexts: string[] = [];
        
        for (const sheetName of workbook.SheetNames) {
          const worksheet = workbook.Sheets[sheetName];
          const csv = XLSX.utils.sheet_to_csv(worksheet);
          sheetTexts.push(`Sheet: ${sheetName}\n---\n${csv}`);
        }
        
        text = sheetTexts.join('\n\n');

        if (!text.trim()) {
          return NextResponse.json(
            { error: 'Could not extract data from the Excel spreadsheet.' },
            { status: 400 }
          );
        }
      } catch (err: any) {
        console.error('Excel extraction error:', err);
        return NextResponse.json(
          { error: 'Failed to process Excel spreadsheet. Please run "npm install xlsx" in the project directory.' },
          { status: 500 }
        );
      }
    } else if (extension && TEXT_EXTENSIONS.includes(extension)) {
      // 1. Read text directly from text-based and code files
      text = await file.text();

      if (!text.trim()) {
        return NextResponse.json(
          { error: 'The uploaded file is empty.' },
          { status: 400 }
        );
      }
    } else {
      return NextResponse.json(
        { error: 'Unsupported file format. Please upload a PDF, Word (.docx), Excel (.xlsx, .xls), or text/code file (.txt, .md, .csv, .sql, .js, .py, etc.).' },
        { status: 400 }
      );
    }

    console.log(`Extracted ${text.length} characters from ${file.name}`);

    // Store the text in memory so the chat route can access it
    setDocumentText(text, file.name);

    // 2. Chunk the text recursively by character boundaries with a sliding overlap
    const chunks = splitIntoChunks(text, 1000, 150).slice(0, 150); // Limit to 150 chunks max to avoid HF rate limits/timeouts

    if (chunks.length === 0) {
      return NextResponse.json(
        { error: 'The document text was too short to process. Please upload a longer document.' },
        { status: 400 }
      );
    }

    // 3. Generate embeddings using Hugging Face (one at a time for reliable shape)
    console.log(`Generating embeddings for ${chunks.length} chunks...`);

    const vectors: number[][] = [];
    for (const chunk of chunks) {
      const response = await hf.featureExtraction({
        model: EMBEDDING_MODEL,
        inputs: chunk,
      });

      // featureExtraction can return number[], number[][], or number[][][]
      // For sentence-transformers with a single input, it's typically number[]
      // Normalize to a flat number[] vector
      const vector = flattenToVector(response);
      if (vector.length > 0) {
        vectors.push(vector);
      }
    }

    console.log(`Generated ${vectors.length} vectors of dimension ${vectors[0]?.length}`);

    if (vectors.length === 0) {
      return NextResponse.json(
        { error: 'Failed to generate embeddings for the document.' },
        { status: 500 }
      );
    }

    // 4. Upsert into Pinecone
    const index = await getIndex();
    
    // Create unique IDs for the chunks based on filename
    const filename = file.name.replace(/\.[^/.]+$/, "");
    
    const pineconeVectors = vectors.map((embedding, i) => ({
      id: `${filename}-chunk-${i}`,
      values: embedding,
      metadata: {
        text: chunks[i],
        source: file.name,
      }
    }));

    // Upsert in batches to avoid payload size limits
    const batchSize = 50;
    for (let i = 0; i < pineconeVectors.length; i += batchSize) {
      const batch = pineconeVectors.slice(i, i + batchSize);
      if (batch.length > 0) {
        // Pinecone SDK v7 expects { records: [...] }, not a bare array
        await index.upsert({ records: batch });
      }
    }

    return NextResponse.json({ 
      success: true, 
      message: `Successfully processed and stored ${chunks.length} chunks from ${file.name}`,
      documentText: text,
      summary: text.substring(0, 500),
    });

  } catch (error: any) {
    console.error('Error processing document:', error);
    return NextResponse.json({ error: error.message || 'Failed to process document' }, { status: 500 });
  }
}

/**
 * Split text into semantic chunks of target length with a sliding window overlap,
 * attempting to break at natural separators (newlines, periods, spaces).
 */
function splitIntoChunks(text: string, maxChunkLength = 1000, overlap = 150): string[] {
  if (text.length <= maxChunkLength) {
    return [text];
  }

  const chunks: string[] = [];
  let index = 0;

  while (index < text.length) {
    let endIndex = index + maxChunkLength;

    if (endIndex >= text.length) {
      chunks.push(text.substring(index).trim());
      break;
    }

    // Attempt to find natural break points near the end of target length
    let separatorIndex = -1;
    const windowStart = endIndex - 150; // look back window

    const lastNewline = text.lastIndexOf('\n', endIndex);
    if (lastNewline > windowStart) {
      separatorIndex = lastNewline;
    } else {
      const lastPeriod = text.lastIndexOf('. ', endIndex);
      if (lastPeriod > windowStart) {
        separatorIndex = lastPeriod + 1; // keep the period
      } else {
        const lastSpace = text.lastIndexOf(' ', endIndex);
        if (lastSpace > windowStart) {
          separatorIndex = lastSpace;
        }
      }
    }

    if (separatorIndex !== -1) {
      endIndex = separatorIndex;
    }

    const chunk = text.substring(index, endIndex).trim();
    if (chunk.length > 10) {
      chunks.push(chunk);
    }

    index = endIndex - overlap;
    
    // Safety exit if indices stop moving forward
    if (index >= endIndex) {
      index = endIndex;
    }
  }

  return chunks.filter(Boolean);
}

/**
 * Normalize the HuggingFace featureExtraction response into a flat number[] vector.
 * The API can return:
 *   - number[]       → single sentence embedding (ideal)
 *   - number[][]     → token-level embeddings → average them
 *   - number[][][]   → batched token-level → take first item and average
 */
function flattenToVector(data: any): number[] {
  if (!Array.isArray(data) || data.length === 0) return [];

  // number[] — already a flat vector
  if (typeof data[0] === 'number') {
    return data as number[];
  }

  // number[][] — token-level embeddings, average across tokens
  if (Array.isArray(data[0]) && typeof data[0][0] === 'number') {
    const tokens = data as number[][];
    const dim = tokens[0].length;
    const avg = new Array(dim).fill(0);
    for (const token of tokens) {
      for (let j = 0; j < dim; j++) {
        avg[j] += token[j];
      }
    }
    for (let j = 0; j < dim; j++) {
      avg[j] /= tokens.length;
    }
    return avg;
  }

  // number[][][] — batched, take first and recurse
  if (Array.isArray(data[0]) && Array.isArray(data[0][0])) {
    return flattenToVector(data[0]);
  }

  return [];
}
