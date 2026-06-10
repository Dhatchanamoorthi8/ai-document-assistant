import { hf, CHAT_MODEL } from '@/lib/huggingface';
import { getDocumentText } from '@/lib/documentStore';

export async function GET() {
  try {
    const stored = getDocumentText();

    if (!stored.text) {
      return Response.json({
        suggestions: [
          { icon: '📋', text: 'Summarize this document in 3 bullet points' },
          { icon: '🔍', text: 'What are the key points in this document?' },
          { icon: '🎯', text: 'What is the main objective or conclusion?' },
          { icon: '📊', text: 'Extract important data points or statistics' },
        ],
      });
    }

    // Use the first ~1500 chars of the document for context
    const snippet = stored.text.substring(0, 1500);

    const response = await hf.chatCompletion({
      model: CHAT_MODEL,
      messages: [
        {
          role: 'system',
          content: `You generate 4 short suggested questions a user would want to ask about their uploaded document. Return ONLY a JSON array of 4 objects, each with "icon" (a single emoji) and "text" (the question, max 12 words). No markdown, no explanation — just the raw JSON array.`,
        },
        {
          role: 'user',
          content: `Here is a snippet from the uploaded document "${stored.source}":\n\n${snippet}\n\nGenerate 4 relevant questions about THIS specific document.`,
        },
      ],
      max_tokens: 300,
      temperature: 0.4,
    });

    const raw = response.choices?.[0]?.message?.content || '';

    // Try to parse the JSON array from the response
    try {
      // Extract JSON array from the response (handle possible markdown wrapping)
      const jsonMatch = raw.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        const suggestions = JSON.parse(jsonMatch[0]);
        if (Array.isArray(suggestions) && suggestions.length >= 2) {
          return Response.json({
            suggestions: suggestions.slice(0, 4).map((s: any) => ({
              icon: s.icon || '❓',
              text: String(s.text || '').substring(0, 80),
            })),
          });
        }
      }
    } catch {
      console.log('Failed to parse AI suggestions, using defaults. Raw:', raw);
    }

    // Fallback if AI response can't be parsed
    return Response.json({
      suggestions: [
        { icon: '📋', text: 'Summarize this document in 3 bullet points' },
        { icon: '🔍', text: 'What are the key details in this document?' },
        { icon: '🎯', text: 'What is the main purpose of this document?' },
        { icon: '📊', text: 'Extract the most important data from this document' },
      ],
    });
  } catch (error: any) {
    console.error('Error generating suggestions:', error);
    return Response.json({
      suggestions: [
        { icon: '📋', text: 'Summarize this document' },
        { icon: '🔍', text: 'What are the key details?' },
        { icon: '🎯', text: 'What is the main purpose?' },
        { icon: '📊', text: 'Extract important data points' },
      ],
    });
  }
}
