import React, { useState } from 'react';
import { Lock, MessageCircle } from 'lucide-react';
import { useAuthStore } from '@/stores/useAuthStore';
import { useAppStore } from '@/stores/useAppStore';

export const AuthPage: React.FC = () => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const { login, register, loading } = useAuthStore();
  const { toast } = useAppStore();
  const isUnwiredProd = import.meta.env.PROD && !import.meta.env.VITE_API_URL;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      if (mode === 'login') {
        await login(identifier.trim(), password);
        toast('Signed in', 'Welcome back to VYBE.', 'success');
      } else {
        await register({
          username: username.trim(),
          displayName: displayName.trim(),
          email: email.trim(),
          password,
        });
        toast('Account created', 'You are ready to chat and call.', 'success');
      }
    } catch (err: any) {
      const status = err?.response?.status;
      if (err?.response?.data?.error) {
        setError(err.response.data.error);
      } else if (!err?.response || status === 404 || status === 405 || status === 502) {
        setError('Could not reach the server. Please wait a moment and try again.');
      } else {
        setError('Sign in failed. Please check your username and password.');
      }
    }
  };

  const quickFillDemo = (uname: string) => {
    setMode('login');
    setIdentifier(uname);
    setPassword('VybeDemo!2026');
    setError('');
  };

  return (
    <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[var(--vybe-bg)] p-4">
      <div className="w-full max-w-sm">
        {/* Simple Brand Header */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--vybe-accent)] text-white shadow-sm">
            <MessageCircle className="h-7 w-7 fill-current" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--vybe-text)]">VYBE</h1>
          <p className="mt-1 text-sm text-subtle">Simple messaging, voice &amp; video calls</p>
        </div>

        {/* Clean Card */}
        <div className="rounded-2xl border border-vybe bg-panel p-6 shadow-lg">
          {isUnwiredProd && (
            <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              Backend URL is not configured on this deployment yet.
            </div>
          )}

          {/* Simple Tabs */}
          <div className="mb-5 grid grid-cols-2 rounded-xl bg-[var(--vybe-input)] p-1">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); }}
              className={`rounded-lg py-2 text-sm font-medium transition ${
                mode === 'login'
                  ? 'bg-[var(--vybe-accent)] text-white shadow-sm'
                  : 'text-muted hover:text-[var(--vybe-text)]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError(''); }}
              className={`rounded-lg py-2 text-sm font-medium transition ${
                mode === 'register'
                  ? 'bg-[var(--vybe-accent)] text-white shadow-sm'
                  : 'text-muted hover:text-[var(--vybe-text)]'
              }`}
            >
              New Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'login' ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Username or email</label>
                <input
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Enter username or email"
                  className="vybe-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
            ) : (
              <>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Your name</label>
                  <input
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Soumya Rout"
                    className="vybe-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Username</label>
                  <input
                    required
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. soumya"
                    className="vybe-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Email</label>
                  <input
                    required
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="vybe-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
              </>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Password</label>
              <input
                required
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                minLength={mode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'At least 8 characters' : 'Enter password'}
                className="vybe-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>

            {error && (
              <p className="rounded-xl bg-[#f15c6d]/15 px-3 py-2 text-xs text-[#ff8b97]">{error}</p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="vybe-btn-primary mt-1 w-full rounded-xl py-2.5 text-sm disabled:opacity-60"
            >
              {loading ? 'Please wait…' : mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          {/* Subtle quick demo helper */}
          <div className="mt-5 border-t border-vybe pt-4">
            <p className="mb-2 text-center text-[11px] text-subtle">Try a demo account:</p>
            <div className="grid grid-cols-3 gap-2">
              {['aarav', 'maya', 'rohan'].map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => quickFillDemo(u)}
                  className="rounded-lg bg-[var(--vybe-input)] py-1.5 text-xs font-medium text-muted transition hover:text-[var(--vybe-text)]"
                >
                  @{u}
                </button>
              ))}
            </div>
          </div>
        </div>

        <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-subtle">
          <Lock className="h-3 w-3" /> Private 1-to-1 chats support end-to-end encryption
        </p>
      </div>
    </div>
  );
};
