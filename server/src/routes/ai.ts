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

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      env.geminiModel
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
    if (!upstream.ok) {
      const msg = data?.error?.message || `Gemini API returned HTTP ${upstream.status}.`;
      res.status(upstream.status === 400 || upstream.status === 403 ? upstream.status : 502).json({
        error: msg,
        needsKey: upstream.status === 400 || upstream.status === 403,
      });
      return;
    }

    const reply =
      data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('').trim() ||
      'Sorry, I could not generate a response for that.';

    res.json({ reply, model: env.geminiModel });
  } catch (err) {
    next(err);
  }
});

export default router;
