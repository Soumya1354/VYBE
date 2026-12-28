import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Check,
  Copy,
  KeyRound,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { format } from 'date-fns';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/useAuthStore';
import { useAppStore } from '@/stores/useAppStore';

interface AiMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  createdAt: string;
  isError?: boolean;
}

const STARTER_PROMPTS = [
  'Explain quantum computing simply',
  'Write a clean Python calculator',
  'Give me 5 study tips for exams',
  'Create a quick workout plan',
];

const GEMINI_KEY_STORAGE = 'vybe_gemini_api_key';

function renderFormattedText(text: string, onCopy: (code: string) => void) {
  const parts = text.split(/(```[\s\S]*?```)/g);
  return parts.map((part, i) => {
    if (part.startsWith('```') && part.endsWith('```')) {
      const inner = part.slice(3, -3);
      const nl = inner.indexOf('\n');
      const lang = nl > -1 ? inner.slice(0, nl).trim() : '';
      const code = nl > -1 ? inner.slice(nl + 1).trimEnd() : inner.trim();
      return (
        <div key={i} className="my-2 overflow-hidden rounded-lg bg-black/45 text-xs">
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-1 text-[10px] uppercase tracking-wider text-[#aebac1]">
            <span>{lang || 'code'}</span>
            <button
              type="button"
              onClick={() => onCopy(code)}
              className="inline-flex items-center gap-1 hover:text-white"
            >
              <Copy className="h-3 w-3" /> Copy
            </button>
          </div>
          <pre className="overflow-x-auto p-3 font-mono leading-relaxed text-emerald-200">
            <code>{code}</code>
          </pre>
        </div>
      );
    }

    // Inline bold & code inside regular paragraphs
    const tokens = part.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return (
      <span key={i} className="whitespace-pre-wrap break-words">
        {tokens.map((tok, j) => {
          if (tok.startsWith('**') && tok.endsWith('**')) {
            return <strong key={j}>{tok.slice(2, -2)}</strong>;
          }
          if (tok.startsWith('`') && tok.endsWith('`')) {
            return (
              <code
                key={j}
                className="rounded bg-black/25 px-1.5 py-0.5 font-mono text-[12.5px]"
              >
                {tok.slice(1, -1)}
              </code>
            );
          }
          return <React.Fragment key={j}>{tok}</React.Fragment>;
        })}
      </span>
    );
  });
}

export const AiChatPage: React.FC = () => {
  const { user } = useAuthStore();
  const { toast } = useAppStore();

  const storageKey = `vybe_ai_history_${user?.id || 'guest'}`;

  const [messages, setMessages] = useState<AiMessage[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [serverConfigured, setServerConfigured] = useState<boolean | null>(null);
  const [userApiKey, setUserApiKey] = useState(() => localStorage.getItem(GEMINI_KEY_STORAGE) || '');
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [keyDraft, setKeyDraft] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [is3D, setIs3D] = useState(() => localStorage.getItem('vybe_chat_3d') !== 'false');
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(messages.slice(-60)));
    } catch {
      // Ignore storage quota issues
    }
  }, [messages, storageKey]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, loading]);

  useEffect(() => {
    api
      .get('/ai/status')
      .then((res) => setServerConfigured(Boolean(res.data?.configured)))
      .catch(() => setServerConfigured(false));
  }, []);

  const hasReadyKey = Boolean(userApiKey.trim()) || serverConfigured === true;

  const toggle3D = () => {
    setIs3D((prev) => {
      const next = !prev;
      localStorage.setItem('vybe_chat_3d', String(next));
      return next;
    });
  };

  const handleCopy = (val: string, id?: string) => {
    void navigator.clipboard.writeText(val);
    if (id) {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    }
    toast('Copied', undefined, 'success');
  };

  const callGeminiDirect = async (history: AiMessage[], key: string): Promise<string> => {
    const models = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-2.5-flash', 'gemini-flash-latest'];
    let lastError = 'Could not reach Gemini.';
    for (const model of models) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(key)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: {
            parts: [
              {
                text: 'You are VYBE AI, a helpful, concise, friendly assistant similar to Gemini inside the VYBE chat app. Answer clearly with short paragraphs, bullets, or code blocks when helpful.',
              },
            ],
          },
          contents: history.slice(-20).map((m) => ({
            role: m.role,
            parts: [{ text: m.text }],
          })),
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 2048,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        return (
          data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('').trim() ||
          'No response received from Gemini.'
        );
      }
      lastError = data?.error?.message || `Gemini returned HTTP ${res.status}`;
      const shouldFallback =
        res.status === 404 ||
        res.status === 429 ||
        res.status === 503 ||
        /no longer available|not found|high demand|overloaded|unavailable/i.test(lastError);
      if (!shouldFallback) break;
    }
    throw new Error(lastError);
  };

  const sendPrompt = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || loading) return;

    const userMsg: AiMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
      createdAt: new Date().toISOString(),
    };
    const nextHistory = [...messages.filter((m) => !m.isError), userMsg];
    setMessages((prev) => [...prev, userMsg]);
    setInput('');

    if (!userApiKey.trim() && serverConfigured === false) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'model',
          text: 'To get live Gemini answers, tap the **Key** icon above and paste your free Google AI Studio API key (from aistudio.google.com/apikey), or set `GEMINI_API_KEY` on your Render backend.',
          createdAt: new Date().toISOString(),
          isError: true,
        },
      ]);
      setKeyDraft(userApiKey);
      setShowKeyModal(true);
      return;
    }

    setLoading(true);
    try {
      let reply = '';
      if (userApiKey.trim()) {
        // Direct browser call works immediately with user's key
        reply = await callGeminiDirect(nextHistory, userApiKey.trim());
      } else {
        // Always attempt server route when status is still loading or configured
        const res = await api.post('/ai/chat', {
          messages: nextHistory.slice(-20).map((m) => ({ role: m.role, text: m.text })),
        });
        reply = res.data.reply;
        setServerConfigured(true);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'model',
          text: reply,
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch (err: any) {
      if (err?.response?.data?.needsKey) {
        setServerConfigured(false);
        setKeyDraft(userApiKey);
        setShowKeyModal(true);
      }
      const msg =
        err?.response?.data?.error ||
        err?.message ||
        'Could not reach Gemini right now. Check your API key or try again.';
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'model',
          text: msg,
          createdAt: new Date().toISOString(),
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleSaveKey = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = keyDraft.trim();
    if (trimmed) {
      localStorage.setItem(GEMINI_KEY_STORAGE, trimmed);
      setUserApiKey(trimmed);
      toast('Gemini key saved', 'Stored only on this device.', 'success');
    } else {
      localStorage.removeItem(GEMINI_KEY_STORAGE);
      setUserApiKey('');
      toast('Key removed', undefined, 'info');
    }
    setShowKeyModal(false);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!is3D || window.innerWidth < 768) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: -py * 2.2, y: px * 2.4 });
  };

  return (
    <div
      className={`flex h-full w-full flex-col overflow-hidden ${
        is3D ? 'vybe-chat-3d-bg' : 'vybe-chat-wallpaper'
      }`}
    >
      {/* Clean Header */}
      <header className="vybe-header-3d relative z-20 flex h-16 shrink-0 items-center justify-between gap-2 bg-header px-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className="vybe-avatar-3d flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
            style={{
              background:
                'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.35), transparent 55%), linear-gradient(135deg, #4285f4, #00a884)',
            }}
          >
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-[15px] font-semibold leading-tight text-[var(--vybe-text)]">
              VYBE AI
            </h1>
            <p className="truncate text-xs text-[var(--vybe-accent)]">
              {loading
                ? 'thinking…'
                : hasReadyKey
                  ? 'Gemini ready'
                  : serverConfigured === null
                    ? 'Connecting…'
                    : 'Add Gemini key to activate'}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            onClick={toggle3D}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
              is3D
                ? 'bg-accent-soft text-[var(--vybe-accent)] ring-1 ring-[var(--vybe-accent)]/40'
                : 'bg-[var(--vybe-input)] text-subtle'
            }`}
            title="Toggle 3D chat depth"
          >
            <Box className="h-3.5 w-3.5" /> 3D
          </button>
          <button
            onClick={() => {
              setKeyDraft(userApiKey);
              setShowKeyModal(true);
            }}
            className={`rounded-full p-2 transition hover:bg-[var(--vybe-hover)] ${
              hasReadyKey ? 'text-[var(--vybe-accent)]' : 'text-amber-400'
            }`}
            title="Gemini API key"
          >
            <KeyRound className="h-4.5 w-4.5" />
          </button>
          {messages.length > 0 && (
            <button
              onClick={() => setMessages([])}
              className="rounded-full p-2 text-muted transition hover:bg-[var(--vybe-hover)] hover:text-[#f15c6d]"
              title="Clear chat"
            >
              <Trash2 className="h-4.5 w-4.5" />
            </button>
          )}
        </div>
      </header>

      {/* Setup Banner if no API key yet */}
      {!hasReadyKey && serverConfigured === false && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-vybe bg-panel/95 px-4 py-2.5 text-xs">
          <span className="text-muted">
            Connect a free <strong className="text-[var(--vybe-text)]">Gemini API key</strong> to answer any question live.
          </span>
          <button
            onClick={() => {
              setKeyDraft(userApiKey);
              setShowKeyModal(true);
            }}
            className="vybe-btn-primary rounded-full px-3.5 py-1.5 text-xs"
          >
            Add Key
          </button>
        </div>
      )}

      {/* 3D Message Stage */}
      <div
        className={`flex-1 overflow-y-auto px-3 py-4 sm:px-6 lg:px-14 ${
          is3D ? 'vybe-3d-viewport' : ''
        }`}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setTilt({ x: 0, y: 0 })}
      >
        <div
          className={`mx-auto flex max-w-3xl flex-col gap-3 ${is3D ? 'vybe-3d-plane' : ''}`}
          style={
            is3D
              ? { transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)` }
              : undefined
          }
        >
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <div
                className="vybe-avatar-3d mb-4 flex h-16 w-16 items-center justify-center rounded-full text-white"
                style={{
                  background:
                    'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.4), transparent 55%), linear-gradient(135deg, #4285f4, #00a884)',
                }}
              >
                <Sparkles className="h-8 w-8" />
              </div>
              <h2 className="text-xl font-semibold text-[var(--vybe-text)]">
                Ask VYBE AI anything
              </h2>
              <p className="mt-1 max-w-sm text-sm text-subtle">
                Homework help, coding, writing, ideas, or quick facts — right inside your 3D chat.
              </p>
              <div className="mt-6 grid w-full max-w-md grid-cols-1 gap-2 sm:grid-cols-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    onClick={() => void sendPrompt(prompt)}
                    className={`rounded-xl px-3.5 py-2.5 text-left text-xs font-medium text-[var(--vybe-text)] transition ${
                      is3D ? 'vybe-bubble-3d-ai' : 'border border-vybe bg-panel hover:bg-[var(--vybe-hover)]'
                    }`}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => {
              const mine = m.role === 'user';
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`relative max-w-[90%] rounded-2xl px-3.5 py-2.5 text-[14.5px] leading-relaxed sm:max-w-[78%] ${
                      mine
                        ? `rounded-tr-sm bg-[var(--vybe-bubble-out)] text-[var(--vybe-bubble-out-text)] ${
                            is3D ? 'vybe-bubble-3d-out' : 'shadow-sm'
                          }`
                        : m.isError
                          ? `rounded-tl-sm border border-[#f15c6d]/40 bg-[#f15c6d]/12 text-[var(--vybe-text)]`
                          : `rounded-tl-sm text-[var(--vybe-text)] ${
                              is3D ? 'vybe-bubble-3d-ai' : 'bg-[var(--vybe-bubble-in)] shadow-sm'
                            }`
                    }`}
                  >
                    {!mine && !m.isError && (
                      <div className="mb-1 flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#53bdeb]">
                          <Sparkles className="h-3 w-3" /> VYBE AI
                        </span>
                        <button
                          onClick={() => handleCopy(m.text, m.id)}
                          className="text-subtle hover:text-[var(--vybe-text)]"
                          title="Copy answer"
                        >
                          {copiedId === m.id ? (
                            <Check className="h-3.5 w-3.5 text-[var(--vybe-accent)]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    )}
                    <div>{renderFormattedText(m.text, (code) => handleCopy(code))}</div>
                    <p
                      className="mt-1 text-right text-[10.5px]"
                      style={{
                        color: mine ? 'var(--vybe-bubble-out-meta)' : 'var(--vybe-text-subtle)',
                      }}
                    >
                      {format(new Date(m.createdAt), 'HH:mm')}
                    </p>
                  </div>
                </div>
              );
            })
          )}

          {loading && (
            <div className="flex items-start">
              <div
                className={`flex items-center gap-2 rounded-2xl rounded-tl-sm px-4 py-3 text-sm text-subtle ${
                  is3D ? 'vybe-bubble-3d-ai' : 'bg-[var(--vybe-bubble-in)]'
                }`}
              >
                <span className="h-2 w-2 animate-bounce rounded-full bg-[var(--vybe-accent)]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-[#53bdeb] [animation-delay:120ms]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-[var(--vybe-accent)] [animation-delay:240ms]" />
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendPrompt(input);
        }}
        className="vybe-composer-3d pb-safe flex shrink-0 items-center gap-2 bg-header px-3 py-2.5"
      >
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask VYBE AI anything…"
          className="vybe-input min-w-0 flex-1 rounded-full px-4 py-2.5 text-[15px]"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="vybe-btn-primary vybe-avatar-3d flex h-10 w-10 shrink-0 items-center justify-center rounded-full disabled:opacity-45"
          title="Send"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>

      {/* Gemini API Key Modal */}
      {showKeyModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setShowKeyModal(false)}
        >
          <form
            onSubmit={handleSaveKey}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-4 rounded-2xl border border-vybe bg-panel p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Gemini API Key</h3>
              <button
                type="button"
                onClick={() => setShowKeyModal(false)}
                className="p-1 text-muted"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-subtle">
              Get a free key from{' '}
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-[var(--vybe-accent)] underline"
              >
                Google AI Studio
              </a>
              . Your key is stored only in this browser and never shared with other users.
            </p>
            <input
              type="password"
              value={keyDraft}
              onChange={(e) => setKeyDraft(e.target.value)}
              placeholder="AIza..."
              className="vybe-input w-full rounded-xl px-3.5 py-2.5 font-mono text-xs"
            />
            <div className="flex gap-2">
              {userApiKey && (
                <button
                  type="button"
                  onClick={() => {
                    localStorage.removeItem(GEMINI_KEY_STORAGE);
                    setUserApiKey('');
                    setKeyDraft('');
                    setShowKeyModal(false);
                    toast('Key removed', undefined, 'info');
                  }}
                  className="rounded-xl border border-vybe px-4 py-2 text-xs font-medium text-muted"
                >
                  Remove
                </button>
              )}
              <button type="submit" className="vybe-btn-primary flex-1 rounded-xl py-2 text-sm">
                Save Key
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
