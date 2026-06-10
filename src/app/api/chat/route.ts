import { getIndex } from '@/lib/pinecone';
import { hf, EMBEDDING_MODEL, CHAT_MODEL } from '@/lib/huggingface';
import { getDocumentText } from '@/lib/documentStore';

/**
 * Extract text from a message that may use the new AI SDK format (parts)
 * or the legacy format (content string).
 */
function getMessageText(msg: any): string {
  if (typeof msg.content === 'string') return msg.content;
  if (Array.isArray(msg.parts)) {
    return msg.parts
      .filter((p: any) => p.type === 'text')
      .map((p: any) => p.text)
      .join('');
  }
  return '';
}

/**
 * Normalize HuggingFace featureExtraction response into a flat number[] vector.
 */
function flattenToVector(data: any): number[] {
  if (!Array.isArray(data) || data.length === 0) return [];
  if (typeof data[0] === 'number') return data as number[];
  if (Array.isArray(data[0]) && typeof data[0][0] === 'number') {
    const tokens = data as number[][];
    const dim = tokens[0].length;
    const avg = new Array(dim).fill(0);
    for (const token of tokens) {
      for (let j = 0; j < dim; j++) avg[j] += token[j];
    }
    for (let j = 0; j < dim; j++) avg[j] /= tokens.length;
    return avg;
  }
  if (Array.isArray(data[0]) && Array.isArray(data[0][0])) {
    return flattenToVector(data[0]);
  }
  return [];
}

/** Send an SSE event */
function sseEvent(data: any): string {
  return `data: ${JSON.stringify(data)}\n\n`;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { messages } = body;

    // Get the latest user message text
    const lastMessage = messages[messages.length - 1];
    const userQuery = getMessageText(lastMessage);

    if (!userQuery) {
      return new Response(JSON.stringify({ error: 'Empty message' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // --- RETRIEVAL: Try Pinecone first, fall back to in-memory document text ---
    let contextText = '';

    try {
      // 1. Generate an embedding for the user's query
      const queryEmbeddingResponse = await hf.featureExtraction({
        model: EMBEDDING_MODEL,
        inputs: userQuery,
      });

      const queryVector = flattenToVector(queryEmbeddingResponse);
      console.log(`Query vector dimension: ${queryVector.length}`);

      // 2. Search Pinecone for the most relevant document chunks
      const index = await getIndex();
      const queryResponse = await index.query({
        vector: queryVector,
        topK: 5,
        includeMetadata: true,
      });

      // Debug: log what Pinecone returns
      console.log(`Pinecone returned ${queryResponse.matches?.length ?? 0} matches`);
      queryResponse.matches?.forEach((m, i) => {
        const textSnippet = (m.metadata?.text as string || '').substring(0, 80);
        console.log(`  Match ${i}: score=${m.score?.toFixed(4)}, text="${textSnippet}..."`);
      });

      // 3. Extract the text context from the matching chunks
      const contexts = (queryResponse.matches || [])
        .filter(match => match.score && match.score > 0.1)
        .map(match => match.metadata?.text)
        .filter(Boolean) as string[];

      console.log(`Contexts found: ${contexts.length}, total chars: ${contexts.join('').length}`);

      if (contexts.length > 0) {
        contextText = contexts.join('\n\n---\n\n');
      }
    } catch (pineconeError) {
      console.error('Pinecone retrieval error (falling back to stored text):', pineconeError);
    }

    // Fallback: if Pinecone returned nothing, use the in-memory document text
    if (!contextText) {
      const stored = getDocumentText();
      if (stored.text) {
        console.log(`Using stored document text as fallback from "${stored.source}". Length: ${stored.text.length}`);
        // Truncate to ~6000 chars to stay within model token limits
        contextText = stored.text.substring(0, 6000);
      }
    }

    console.log(`Final context length: ${contextText.length} chars`);

    // 4. Build chat messages for the conversational API
    const systemPrompt = contextText
      ? `You are a helpful AI Document Assistant. Answer the user's questions using the context below, which was extracted from their uploaded document. Use the context as your primary source of information.

Provide detailed, well-structured answers using standard Markdown formatting:
- Use bullet points, bold text, headers, blockquotes, and inline code/code blocks as appropriate.
- For data comparison, specifications, and structured results, ALWAYS use standard Markdown tables (with pipes and hyphens, e.g., | Column |).
- IMPORTANT: NEVER wrap tables inside code blocks (do not wrap them in triple backticks \`\`\`). Output them directly in the text so they render as rich HTML tables on the client.

Context from the uploaded document:
---
${contextText}
---`
      : `You are a helpful, knowledgeable AI Assistant. The user has not uploaded a document for this conversation, so answer their questions directly using your general knowledge. Use clean, detailed markdown formatting (including tables, lists, and headers where appropriate).`;

    const chatMessages: Array<{ role: string; content: string }> = [
      { role: 'system', content: systemPrompt },
    ];
    for (const msg of messages) {
      const text = getMessageText(msg);
      if (text && (msg.role === 'user' || msg.role === 'assistant')) {
        chatMessages.push({ role: msg.role, content: text });
      }
    }

    // 5. Generate the streaming response via chat completion
    const response = hf.chatCompletionStream({
      model: CHAT_MODEL,
      messages: chatMessages,
      max_tokens: 1024,
      temperature: 0.3,
    });

    // 6. Stream using the AI SDK UI Message Stream protocol (SSE)
    const textPartId = crypto.randomUUID();
    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      async start(controller) {
        try {
          // Signal start of message
          controller.enqueue(encoder.encode(sseEvent({ type: 'start' })));
          controller.enqueue(encoder.encode(sseEvent({ type: 'start-step' })));

          // Signal text part start
          controller.enqueue(encoder.encode(sseEvent({
            type: 'text-start',
            id: textPartId,
          })));

          for await (const chunk of response) {
            const text = chunk.choices?.[0]?.delta?.content;
            if (text) {
              controller.enqueue(encoder.encode(sseEvent({
                type: 'text-delta',
                id: textPartId,
                delta: text,
              })));
            }
          }

          // Signal text part end
          controller.enqueue(encoder.encode(sseEvent({
            type: 'text-end',
            id: textPartId,
          })));

          // Signal step and message finish
          controller.enqueue(encoder.encode(sseEvent({ type: 'finish-step' })));
          controller.enqueue(encoder.encode(sseEvent({
            type: 'finish',
            finishReason: 'stop',
          })));

          // SSE done sentinel
          controller.enqueue(encoder.encode('data: [DONE]\n\n'));
          controller.close();
        } catch (err: any) {
          // Send error through the stream
          controller.enqueue(encoder.encode(sseEvent({
            type: 'error',
            errorText: err.message || 'Stream failed',
          })));
          controller.enqueue(encoder.encode('data: [DONE]\n\n'));
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        'content-type': 'text/event-stream',
        'cache-control': 'no-cache',
        'connection': 'keep-alive',
        'x-vercel-ai-ui-message-stream': 'v1',
        'x-accel-buffering': 'no',
      },
    });

  } catch (error: any) {
    console.error('Error in chat API:', error);
    return new Response(JSON.stringify({ error: error.message || 'Failed to process chat' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
