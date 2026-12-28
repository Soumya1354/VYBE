import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { env } from '../config/env.js';

const router = Router();

const chatSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'model']),
        text: z.string().min(1).max(16000),
      })
    )
    .min(1)
    .max(40),
  apiKey: z.string().min(10).max(200).optional(),
});

router.get('/status', requireAuth, (_req, res) => {
  res.json({
    configured: Boolean(env.geminiApiKey),
    provider: 'gemini',
    model: env.geminiModel,
  });
});

router.post('/chat', requireAuth, async (req, res, next) => {
  try {
    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid chat message payload.' });
      return;
    }

    const key = parsed.data.apiKey?.trim() || env.geminiApiKey;
    if (!key) {
      res.status(503).json({
        error: 'Gemini API key is not configured yet.',
        needsKey: true,
      });
      return;
    }

    const modelsToTry = Array.from(
      new Set([
        env.geminiModel,
        'gemini-3.8-flash',
        'gemini-3.5-flash',
        'gemini-2.5-flash',
        'gemini-flash-latest',
      ])
    );

    let lastMsg = 'Gemini API request failed.';
    let lastStatus = 502;
    for (const model of modelsToTry) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(key)}`;

      const upstream = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: {
            parts: [
              {
                text: 'You are VYBE AI, a helpful, concise, friendly assistant similar to Gemini inside the VYBE chat app. Answer questions clearly, use short paragraphs, bullet points, or code blocks when helpful.',
              },
            ],
          },
          contents: parsed.data.messages.map((m) => ({
            role: m.role,
            parts: [{ text: m.text }],
          })),
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 2048,
          },
        }),
      });

      const data: any = await upstream.json().catch(() => ({}));
      if (upstream.ok) {
        const reply =
          data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('').trim() ||
          'Sorry, I could not generate a response for that.';
        res.json({ reply, model });
        return;
      }

      lastMsg = data?.error?.message || `Gemini API returned HTTP ${upstream.status}.`;
      lastStatus = upstream.status;
      const shouldFallback =
        upstream.status === 404 ||
        upstream.status === 429 ||
        upstream.status === 503 ||
        /no longer available|not found|high demand|overloaded|unavailable/i.test(lastMsg);
      if (!shouldFallback) break;
    }

    res.status(lastStatus === 400 || lastStatus === 403 ? lastStatus : 502).json({
      error: lastMsg,
      needsKey: lastStatus === 400 || lastStatus === 403,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
