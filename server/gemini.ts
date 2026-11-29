import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { db } from './db';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface TranslationResult {
  translatedText: string;
  detectedLanguage: string;
  cached?: boolean;
}

export async function translateWithGemini(
  text: string,
  targetLanguage: string,
  messageId?: string
): Promise<TranslationResult> {
  const cleanText = text.trim();
  if (!cleanText) {
    return { translatedText: text, detectedLanguage: 'unknown' };
  }

  if (messageId) {
    const cached = db
      .prepare(
        `SELECT translatedText, detectedLanguage FROM message_translations WHERE messageId = ? AND targetLang = ?`
      )
      .get(messageId, targetLanguage) as
      | { translatedText: string; detectedLanguage: string | null }
      | undefined;
    if (cached) {
      return {
        translatedText: cached.translatedText,
        detectedLanguage: cached.detectedLanguage || 'auto',
        cached: true,
      };
    }
  }

  const ai = getGeminiClient();
  if (!ai) {
    throw new Error(
      'GEMINI_API_KEY is not configured in Settings > Secrets. Add your Gemini API key to enable worldwide AI translation.'
    );
  }

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Translate the following message into ${targetLanguage}. Preserve tone, emojis, and formatting accurately.\n\nMessage:\n${cleanText}`,
    config: {
      systemInstruction:
        'You are a precise real-time multilingual translator for AURIX Chat. Return only JSON matching the schema.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          translatedText: {
            type: Type.STRING,
            description: 'The natural translation in the requested target language.',
          },
          detectedLanguage: {
            type: Type.STRING,
            description: 'The detected source language name in English.',
          },
        },
        required: ['translatedText', 'detectedLanguage'],
      },
    },
  });

  const raw = (response.text ?? '{}').trim();
  const parsed = JSON.parse(raw) as {
    translatedText?: string;
    detectedLanguage?: string;
  };

  const translatedText = parsed.translatedText || cleanText;
  const detectedLanguage = parsed.detectedLanguage || 'Detected';

  if (messageId) {
    db.prepare(
      `INSERT OR REPLACE INTO message_translations (messageId, targetLang, translatedText, detectedLanguage, createdAt) VALUES (?, ?, ?, ?, ?)`
    ).run(messageId, targetLanguage, translatedText, detectedLanguage, new Date().toISOString());
  }

  return { translatedText, detectedLanguage };
}

export interface QuickRepliesResult {
  sentiment: string;
  replies: string[];
}

export async function generateQuickRepliesWithGemini(params: {
  conversationTitle: string;
  conversationType: string;
  recentMessages: Array<{ senderName: string; isSelf: boolean; content: string; type: string }>;
  preferredLanguage?: string;
}): Promise<QuickRepliesResult> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error(
      'GEMINI_API_KEY is not configured in Settings > Secrets. Add your Gemini API key to enable AI Quick Replies.'
    );
  }

  const transcript = params.recentMessages
    .slice(-8)
    .map((m) => `${m.isSelf ? 'Me' : m.senderName} (${m.type}): ${m.content || `[${m.type}]`}`)
    .join('\n');

  const langHint = params.preferredLanguage
    ? `Write the quick replies naturally in language code "${params.preferredLanguage}" unless the conversation is clearly in another language—in that case match the latest incoming message language.`
    : 'Match the language of the latest incoming message.';

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Conversation: "${params.conversationTitle}" (${params.conversationType})\n${langHint}\n\nRecent messages:\n${transcript}\n\nAnalyze the sentiment and context of the latest message and suggest 3 concise, natural, one-tap quick replies that I ("Me") can send right now.`,
    config: {
      systemInstruction:
        'You generate smart, context-aware, emotionally attuned one-tap chat quick replies for AURIX Chat. Keep each reply under 8 words, natural, conversational, and distinct in angle (e.g., direct answer, warm follow-up, or next step). Return only JSON matching the schema.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          sentiment: {
            type: Type.STRING,
            description:
              'Short 1-2 word sentiment label for the incoming message (e.g., Warm, Excited, Curious, Helpful, Urgent, Friendly, Neutral).',
          },
          replies: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Exactly 3 concise, relevant one-tap quick replies.',
          },
        },
        required: ['sentiment', 'replies'],
      },
    },
  });

  const raw = (response.text ?? '{}').trim();
  const parsed = JSON.parse(raw) as { sentiment?: string; replies?: unknown };
  const replies = Array.isArray(parsed.replies)
    ? parsed.replies
        .map((r) => String(r || '').trim())
        .filter((r) => r.length > 0)
        .slice(0, 3)
    : [];

  if (replies.length === 0) {
    throw new Error('Could not generate quick replies for this message.');
  }

  return {
    sentiment: String(parsed.sentiment || 'Friendly').trim().slice(0, 24),
    replies,
  };
}

