/**
 * Simple in-memory store for document text.
 * When a document is uploaded, its text is stored here.
 * The chat route reads from here to guarantee context is available.
 * 
 * Note: This works for single-user / dev use. For production multi-user,
 * you'd use a session store, Redis, or similar.
 */

let storedDocumentText = '';
let storedDocumentSource = '';

export function setDocumentText(text: string, source: string) {
  storedDocumentText = text;
  storedDocumentSource = source;
  console.log(`[DocumentStore] Stored ${text.length} chars from "${source}"`);
}

export function getDocumentText(): { text: string; source: string } {
  return { text: storedDocumentText, source: storedDocumentSource };
}

export function clearDocumentText() {
  storedDocumentText = '';
  storedDocumentSource = '';
}
