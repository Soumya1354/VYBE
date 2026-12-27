import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight, BookOpen, Gamepad2, Lock, ShieldCheck, Video } from 'lucide-react';
import { useAuthStore } from '@/stores/useAuthStore';
import { useAppStore } from '@/stores/useAppStore';
import { VybeScene } from '@/components/three/VybeScene';

export const AuthPage: React.FC = () => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const { login, register, loading } = useAuthStore();
  const { toast, performanceMode2D, togglePerformanceMode2D } = useAppStore();
  const isUnwiredProd = import.meta.env.PROD && !import.meta.env.VITE_API_URL;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      if (mode === 'login') {
        await login(identifier, password);
        toast('Access granted', 'Connected to VYBE spatial network.', 'success');
      } else {
        await register({ username, displayName, email, password });
        toast('Identity created', 'ECDH P-256 keys stored locally on device.', 'success');
      }
    } catch (err: any) {
      const status = err?.response?.status;
      if (err?.response?.data?.error) {
        setError(err.response.data.error);
      } else if (!err?.response || status === 404 || status === 405 || status === 502) {
        setError(
          'Live backend server is not connected to this Vercel URL yet (HTTP ' +
            (status || 'OFFLINE') +
            '). Deploy VYBE/server to Render or Railway and set VITE_API_URL & VITE_SOCKET_URL in Vercel.'
        );
      } else {
        setError('Authentication failed. Check your credentials.');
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
    <div className="vybe-ambient-bg relative flex min-h-screen w-full flex-col justify-between p-4 lg:p-8">
      {/* Top minimal editorial rail */}
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between pb-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 rotate-3 items-center justify-center rounded-xl bg-[#C6F135] font-display text-lg font-bold text-[#09090B] shadow-glow">
            V
          </div>
          <div>
            <p className="font-display text-xl font-bold leading-none tracking-tight">VYBE</p>
            <p className="vybe-label mt-0.5">Spatial Comm OS // 2026</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden items-center gap-2 rounded-full border border-vybe bg-white/[0.03] px-3 py-1.5 font-mono text-[10px] uppercase tracking-widest text-muted sm:inline-flex">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#C6F135]" />
            E2EE // WebRTC // 3D
          </span>
          <button
            onClick={togglePerformanceMode2D}
            className="rounded-full border border-vybe bg-white/[0.04] px-3.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted transition hover:border-[#C6F135]/50 hover:text-white"
          >
            {performanceMode2D ? '3D Off' : '3D Live'}
          </button>
        </div>
      </header>

      {/* Main asymmetric editorial hero */}
      <main className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 items-center gap-6 lg:grid-cols-12">
        {/* Left: Bold typography + HUD Astrolabe */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="space-y-6 lg:col-span-7"
        >
          <div className="space-y-3">
            <p className="vybe-label text-[#C6F135]">[01] Beyond flat chat apps</p>
            <h1 className="font-display text-5xl font-bold leading-[0.95] tracking-tight sm:text-6xl xl:text-7xl">
              TALK. STUDY.
              <br />
              <span className="text-[#C6F135]">PLAY</span>{' '}
              <span className="text-[#FF5D3A]">SPATIAL.</span>
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-muted sm:text-base">
              A tactile 3D communication instrument built for exam prep and real-time social play — encrypted DMs,
              WebRTC video rooms, drag-and-drop file previews, and 10 live multiplayer games.
            </p>
          </div>

          {/* Framed 3D Astrolabe */}
          <div className="glass-card vybe-hud-frame relative h-64 overflow-hidden rounded-3xl sm:h-72">
            <VybeScene compact performanceMode2D={performanceMode2D} title="ASTROLABE // CORE" accentColor="#C6F135" />
          </div>

          {/* Crisp spec strip */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {[
              { icon: Lock, idx: 'A1', label: 'E2EE DMs', sub: 'AES-256-GCM' },
              { icon: Video, idx: 'B2', label: 'WebRTC', sub: 'Audio + Screen' },
              { icon: BookOpen, idx: 'C3', label: 'Study OS', sub: '6 CS Channels' },
              { icon: Gamepad2, idx: 'D4', label: '10 Games', sub: 'Live Socket.IO' },
            ].map((item) => (
              <div key={item.idx} className="glass-card rounded-2xl p-3">
                <div className="mb-1.5 flex items-center justify-between">
                  <item.icon className="h-3.5 w-3.5 text-[#C6F135]" />
                  <span className="font-mono text-[9px] text-subtle">{item.idx}</span>
                </div>
                <p className="text-xs font-bold">{item.label}</p>
                <p className="font-mono text-[10px] text-subtle">{item.sub}</p>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Right: Tactile Carbon Auth Instrument */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.08 }}
          className="glass-card vybe-hud-frame rounded-3xl p-6 sm:p-8 lg:col-span-5"
        >
          <div className="mb-5 flex items-center justify-between">
            <span className="vybe-label">Terminal // Auth</span>
            <span
              className={`rounded-full px-2.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                isUnwiredProd
                  ? 'bg-[#FF5D3A]/15 text-[#FF5D3A]'
                  : 'bg-[#C6F135]/15 text-[#C6F135]'
              }`}
            >
              {isUnwiredProd ? 'API Unlinked' : 'Ready'}
            </span>
          </div>

          {isUnwiredProd && (
            <div className="mb-4 rounded-xl border border-[#FF5D3A]/35 bg-[#FF5D3A]/10 px-3.5 py-2.5 text-[11px] leading-relaxed text-[#FFB4A2]">
              <strong className="font-mono uppercase text-[#FF5D3A]">Backend Not Linked:</strong> Deploy{' '}
              <code className="text-white">VYBE/server</code> to Render or Railway, then set{' '}
              <code className="text-white">VITE_API_URL</code> &amp; <code className="text-white">VITE_SOCKET_URL</code>{' '}
              in Vercel Environment Variables to enable login, live chat, calls &amp; games.
            </div>
          )}

          <div className="mb-6 grid grid-cols-2 gap-1 rounded-2xl border border-vybe bg-black/40 p-1">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); }}
              className={`rounded-xl py-2.5 font-mono text-xs font-bold uppercase tracking-wider transition ${
                mode === 'login' ? 'vybe-btn-primary' : 'text-muted hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError(''); }}
              className={`rounded-xl py-2.5 font-mono text-xs font-bold uppercase tracking-wider transition ${
                mode === 'register' ? 'vybe-btn-primary' : 'text-muted hover:text-white'
              }`}
            >
              Register
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'login' ? (
              <div>
                <label className="vybe-label mb-1.5 block">Email or Handle</label>
                <input
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="aarav or you@university.edu"
                  className="vybe-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="vybe-label mb-1.5 block">Display Name</label>
                    <input
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Soumya Rout"
                      className="vybe-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="vybe-label mb-1.5 block">Username</label>
                    <input
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="soumya_dev"
                      className="vybe-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="vybe-label mb-1.5 block">Email</label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@university.edu"
                    className="vybe-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
              </>
            )}

            <div>
              <label className="vybe-label mb-1.5 block">Password</label>
              <input
                required
                type="password"
                minLength={mode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter password'}
                className="vybe-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-[#FF5D3A]/40 bg-[#FF5D3A]/10 px-3.5 py-2.5 text-xs text-[#FF8A70]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="vybe-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-3 font-mono text-xs uppercase tracking-widest disabled:opacity-60"
            >
              {loading ? 'Authenticating…' : mode === 'login' ? 'Enter Spatial OS' : 'Initialize Account'}
              <ArrowUpRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-6 border-t border-vybe pt-4">
            <div className="mb-2.5 flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-subtle">
              <ShieldCheck className="h-3.5 w-3.5 text-[#C6F135]" />
              Quick Demo Peers (2 tabs = live call/game!)
            </div>
            <div className="grid grid-cols-3 gap-2">
              {['aarav', 'maya', 'rohan'].map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => quickFillDemo(u)}
                  className="rounded-xl border border-vybe bg-white/[0.03] py-2 font-mono text-[11px] font-semibold text-muted transition hover:border-[#C6F135] hover:text-[#C6F135]"
                >
                  @{u}
                </button>
              ))}
            </div>
          </div>
        </motion.div>
      </main>
    </div>
  );
};
