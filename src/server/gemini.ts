// src/server/gemini.ts
import { GoogleGenAI } from '@google/genai';

export function hasGeminiKey(): boolean {
  const key = process.env['GEMINI_API_KEY'];
  return Boolean(key && key.trim() && key !== 'MY_GEMINI_API_KEY');
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey || !apiKey.trim() || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export interface SiteImageAnalysisResult {
  detectedObjects: string[];
  activities: string[];
  safetyConcerns: string[];
  observations: string[];
  summary: string;
  recommendations: string[];
  analysisMode: 'gemini' | 'demo';
}

export async function analyzeConstructionImageWithGemini(
  base64Data: string,
  mimeType: string,
  contextNote?: string,
): Promise<SiteImageAnalysisResult> {
  const ai = getGeminiClient();

  const promptText = [
    'You are a senior civil construction safety and site inspection engineer.',
    'Carefully inspect the uploaded construction site photograph.',
    'ONLY report objects, activities, and potential safety concerns that are genuinely visible in the image. Never fabricate or assume unseen defects.',
    'If a safety concern cannot be confirmed from the image, state what should be verified on site instead.',
    contextNote ? `Site context note from user: ${contextNote}` : '',
    'Return a clear JSON object matching the schema.',
  ]
    .filter(Boolean)
    .join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: [
      {
        type: 'image',
        mime_type: mimeType,
        data: base64Data,
      },
      {
        type: 'text',
        text: promptText,
      },
    ],
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          detectedObjects: {
            type: 'array',
            items: { type: 'string' },
            description: 'Visible construction objects, equipment, PPE, or structural elements.',
          },
          activities: {
            type: 'array',
            items: { type: 'string' },
            description: 'Visible construction activities underway in the photo.',
          },
          safetyConcerns: {
            type: 'array',
            items: { type: 'string' },
            description: 'Potential visible safety concerns or items requiring site verification.',
          },
          observations: {
            type: 'array',
            items: { type: 'string' },
            description: 'Factual engineering observations on workmanship, organization, and progress.',
          },
          summary: {
            type: 'string',
            description: 'Concise 2-3 sentence overall site assessment.',
          },
          recommendations: {
            type: 'array',
            items: { type: 'string' },
            description: 'Practical corrective or follow-up actions for the site manager.',
          },
        },
        required: [
          'detectedObjects',
          'activities',
          'safetyConcerns',
          'observations',
          'summary',
          'recommendations',
        ],
      },
    },
  });

  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw new Error('AI image analysis returned an empty response.');
  }

  const parsed = JSON.parse(raw) as Omit<SiteImageAnalysisResult, 'analysisMode'>;
  return {
    detectedObjects: Array.isArray(parsed.detectedObjects) ? parsed.detectedObjects : [],
    activities: Array.isArray(parsed.activities) ? parsed.activities : [],
    safetyConcerns: Array.isArray(parsed.safetyConcerns) ? parsed.safetyConcerns : [],
    observations: Array.isArray(parsed.observations) ? parsed.observations : [],
    summary: typeof parsed.summary === 'string' ? parsed.summary : 'Inspection complete.',
    recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations : [],
    analysisMode: 'gemini',
  };
}

export async function generateTextEmbedding(text: string): Promise<number[] | undefined> {
  if (!hasGeminiKey()) return undefined;
  try {
    const ai = getGeminiClient();
    const res = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: text.slice(0, 2000),
    });
    const values = res.embeddings?.[0]?.values;
    return Array.isArray(values) ? values : undefined;
  } catch (error) {
    console.error('Embedding generation failed (falling back to lexical ranking):', error);
    return undefined;
  }
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  if (magA === 0 || magB === 0) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

export function chunkDocumentText(text: string, chunkSize = 850, overlap = 120): string[] {
  const cleaned = text.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!cleaned) return [];
  const chunks: string[] = [];
  let start = 0;
  while (start < cleaned.length && chunks.length < 40) {
    const end = Math.min(start + chunkSize, cleaned.length);
    const slice = cleaned.slice(start, end).trim();
    if (slice.length > 0) chunks.push(slice);
    if (end >= cleaned.length) break;
    start = end - overlap;
  }
  return chunks;
}

export async function summarizeConstructionDocument(
  fileName: string,
  extractedText: string,
  pdfBase64?: string,
): Promise<{
  summary: string;
  keyDetails: Record<string, string>;
  analysisMode: 'gemini' | 'demo';
}> {
  if (!hasGeminiKey()) {
    const wordCount = extractedText.split(/\s+/).filter(Boolean).length;
    return {
      summary: `Demo mode summary (GEMINI_API_KEY not configured): Extracted ${wordCount} words from "${fileName}". Configure GEMINI_API_KEY in Settings > Secrets to enable full AI document synthesis.`,
      keyDetails: {
        Document: fileName,
        WordCount: String(wordCount),
        Mode: 'Demo fallback',
      },
      analysisMode: 'demo',
    };
  }

  const ai = getGeminiClient();
  const contentBlocks: Array<
    { type: 'text'; text: string } | { type: 'document'; mime_type: string; data: string }
  > = [];

  if (pdfBase64 && extractedText.trim().length < 200) {
    contentBlocks.push({
      type: 'document',
      mime_type: 'application/pdf',
      data: pdfBase64,
    });
  }

  contentBlocks.push({
    type: 'text',
    text: `Analyze this construction document ("${fileName}"). Extract key project facts and write a crisp executive summary.\n\nExtracted text:\n${extractedText.slice(0, 12000)}`,
  });

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: contentBlocks,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          projectName: { type: 'string' },
          documentDate: { type: 'string' },
          totalAmount: { type: 'string' },
          vendorOrContractor: { type: 'string' },
          keyRisksOrActionItems: { type: 'string' },
        },
        required: [
          'summary',
          'projectName',
          'documentDate',
          'totalAmount',
          'vendorOrContractor',
          'keyRisksOrActionItems',
        ],
      },
    },
  });

  const raw = interaction.output_text?.trim();
  if (!raw) throw new Error('Document summarization returned an empty response.');
  const parsed = JSON.parse(raw) as Record<string, string>;
  return {
    summary: parsed.summary || 'Summary generated.',
    keyDetails: {
      'Project / Site': parsed.projectName || 'Not specified',
      'Document Date': parsed.documentDate || 'Not specified',
      'Value / Amount': parsed.totalAmount || 'Not specified',
      'Contractor / Party': parsed.vendorOrContractor || 'Not specified',
      'Key Action Items': parsed.keyRisksOrActionItems || 'Review complete',
    },
    analysisMode: 'gemini',
  };
}

export async function answerDocumentQuestion(
  fileName: string,
  chunks: Array<{ index: number; text: string; embedding?: number[] }>,
  question: string,
): Promise<{ answer: string; matchedChunks: number[]; mode: 'gemini' | 'demo' }> {
  const qLower = question.toLowerCase();
  const qTerms = qLower.split(/\W+/).filter((t) => t.length > 2);

  let scored = chunks.map((chunk) => {
    const tLower = chunk.text.toLowerCase();
    const hits = qTerms.reduce((acc, term) => acc + (tLower.includes(term) ? 1 : 0), 0);
    return { chunk, score: hits };
  });

  if (hasGeminiKey() && chunks.some((c) => Array.isArray(c.embedding) && c.embedding.length > 0)) {
    const qEmb = await generateTextEmbedding(question);
    if (qEmb) {
      scored = chunks.map((chunk) => {
        const vecScore = chunk.embedding ? cosineSimilarity(qEmb, chunk.embedding) : 0;
        const tLower = chunk.text.toLowerCase();
        const lexHits = qTerms.reduce((acc, term) => acc + (tLower.includes(term) ? 0.08 : 0), 0);
        return { chunk, score: vecScore + lexHits };
      });
    }
  }

  const top = scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((s) => s.chunk);

  const contextText = top.map((c) => `[Chunk ${c.index + 1}]\n${c.text}`).join('\n\n');

  if (!hasGeminiKey()) {
    return {
      answer: `Demo mode answer (no Gemini API key configured): Most relevant excerpt from "${fileName}" — ${top[0]?.text.slice(0, 400) || 'No text chunks available.'}`,
      matchedChunks: top.map((c) => c.index + 1),
      mode: 'demo',
    };
  }

  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'You are a construction document analyst. Answer strictly using the provided document excerpts. If the answer is not found in the excerpts, say so clearly and concisely.',
    input: `Document: ${fileName}\n\nRelevant excerpts:\n${contextText}\n\nQuestion: ${question}`,
    store: false,
  });

  return {
    answer: interaction.output_text?.trim() || 'No answer could be generated from the excerpts.',
    matchedChunks: top.map((c) => c.index + 1),
    mode: 'gemini',
  };
}

export async function runConstructionChatbot(
  question: string,
  workspaceContext: string,
  history: Array<{ role: string; content: string }>,
): Promise<{ reply: string; mode: 'gemini' | 'demo' }> {
  if (!hasGeminiKey()) {
    return {
      mode: 'demo',
      reply: [
        'Demo Mode Response (GEMINI_API_KEY not configured on server):',
        '',
        `Regarding "${question}":`,
        workspaceContext,
        '',
        'To enable live Gemini AI reasoning, add GEMINI_API_KEY in Settings > Secrets.',
      ].join('\n'),
    };
  }

  const ai = getGeminiClient();
  const historySummary = history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
    .join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'You are "Construction AI Assistant", an expert civil engineering and project management advisor inside an enterprise Indian construction management platform (currency INR / ₹, Lakh, Crore). Use the live workspace context provided to give accurate, grounded, actionable answers. Keep responses concise, structured with short bullets when helpful, and clearly label any assumptions.',
    input: [
      `LIVE WORKSPACE DATA:\n${workspaceContext}`,
      historySummary ? `RECENT CONVERSATION:\n${historySummary}` : '',
      `CURRENT USER QUESTION:\n${question}`,
    ]
      .filter(Boolean)
      .join('\n\n'),
    store: false,
  });

  return {
    mode: 'gemini',
    reply: interaction.output_text?.trim() || 'I could not generate a response. Please try rephrasing your question.',
  };
}
