export const config = {
  runtime: 'edge',
};

import { clientRateLimitKey } from './lib/rateLimit.js';
import { checkRateLimitAsync } from './lib/rateLimitDistributed.js';

const MAX_PROMPT_CHARS = 30_000;
const MAX_IMAGE_CHARS = 4_000_000;

interface GeminiRequestBody {
  message?: string;
  systemInstruction?: string;
  responseMimeType?: string;
  responseSchema?: object;
  temperature?: number;
  maxOutputTokens?: number;
  imageBase64?: string;
  imageMimeType?: string;
  tools?: unknown[];
  toolConfig?: unknown;
}

async function verifyFirebaseIdToken(idToken: string): Promise<string | null> {
  const apiKey = process.env.VITE_FIREBASE_API_KEY || process.env.FIREBASE_WEB_API_KEY;
  if (!apiKey) return null;

  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    },
  );

  if (!res.ok) return null;
  const data = (await res.json()) as { users?: { localId?: string }[] };
  return data.users?.[0]?.localId ?? null;
}

function rateLimitKey(request: Request, uid: string | null): string {
  if (uid) return `uid:${uid}`;
  return clientRateLimitKey(request);
}

export default async function handler(request: Request) {
  if (request.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  // Browsers send Origin on every POST, so this stops other sites spending the app's quota.
  const origin = request.headers.get('origin');
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== request.headers.get('host')) {
    return new Response(JSON.stringify({ error: 'Requests must come from the app.' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const authHeader = request.headers.get('authorization') || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const uid = idToken ? await verifyFirebaseIdToken(idToken) : null;

  const requireAuth = process.env.GEMINI_REQUIRE_AUTH === 'true';
  if (requireAuth && !uid) {
    return new Response(JSON.stringify({ error: 'Sign in required for AI requests.' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const maxRequests = uid ? 40 : 12;
  const rate = await checkRateLimitAsync(rateLimitKey(request, uid), maxRequests, 60_000);
  if (!rate.allowed) {
    return new Response(
      JSON.stringify({ error: `Rate limit exceeded. Retry in ${rate.retryAfterSec}s.` }),
      { status: 429, headers: { 'Content-Type': 'application/json' } },
    );
  }

  try {
    const body = (await request.json()) as GeminiRequestBody;
    const {
      message = '',
      systemInstruction,
      responseMimeType,
      responseSchema,
      temperature,
      maxOutputTokens,
      imageBase64,
      imageMimeType = 'image/jpeg',
      tools,
      toolConfig,
    } = body;

    if (!message.trim() && !imageBase64) {
      return new Response(JSON.stringify({ error: 'message or imageBase64 required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (message.length > MAX_PROMPT_CHARS || (imageBase64?.length ?? 0) > MAX_IMAGE_CHARS) {
      return new Response(JSON.stringify({ error: 'That request is too large.' }), {
        status: 413,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const API_KEY = process.env.GEMINI_API_KEY;
    if (!API_KEY) {
      throw new Error('AI is not set up on this site.');
    }

    const generationConfig: Record<string, unknown> = {
      temperature: temperature ?? 0.7,
      maxOutputTokens: maxOutputTokens ?? 2048,
    };
    if (responseMimeType) generationConfig.responseMimeType = responseMimeType;
    if (responseSchema) generationConfig.responseSchema = responseSchema;

    const parts: { text?: string; inlineData?: { mimeType: string; data: string } }[] = [];
    if (imageBase64) {
      parts.push({ inlineData: { mimeType: imageMimeType, data: imageBase64 } });
    }
    if (message.trim()) {
      parts.push({ text: message });
    }

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || 'gemini-flash-latest'}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': API_KEY },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          systemInstruction: systemInstruction
            ? { parts: [{ text: systemInstruction }] }
            : undefined,
          generationConfig,
          // Gemini refuses search and maps tools together with a JSON answer; the app needs the JSON.
          ...(tools?.length && !responseSchema ? { tools, toolConfig } : {}),
        }),
      },
    );

    if (!geminiRes.ok) {
      const errorText = await geminiRes.text();
      console.error('Gemini API error', geminiRes.status, errorText.slice(0, 500));
      throw new Error('The AI service is not available right now.');
    }

    const data = await geminiRes.json();
    const replyText =
      data.candidates?.[0]?.content?.parts?.[0]?.text ||
      "I'm sorry, I couldn't generate a response.";

    return new Response(JSON.stringify({ response: replyText }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error: unknown) {
    console.error('Edge Function Error:', error);
    return new Response(JSON.stringify({ error: 'The AI service is not available right now.' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
