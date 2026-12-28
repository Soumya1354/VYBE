import React, { useEffect, useRef, useState } from 'react';
import { Lock, MessageCircle, Phone, ShieldCheck } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/useAuthStore';
import { useAppStore } from '@/stores/useAppStore';
import { Snowfall } from '@/components/auth/Snowfall';
import { CuteGuide3D } from '@/components/auth/CuteGuide3D';

declare global {
  interface Window {
    google?: any;
  }
}

export const AuthPage: React.FC = () => {
  const alreadyRegistered =
    typeof window !== 'undefined' && localStorage.getItem('vybe_has_registered') === 'true';

  const [mode, setMode] = useState<'login' | 'register' | 'phone'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Phone OTP state
  const [phone, setPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [previewOtp, setPreviewOtp] = useState<string | null>(null);
  const [isNewPhone, setIsNewPhone] = useState(true);
  const [otpBusy, setOtpBusy] = useState(false);

  // Google provider state
  const [googleClientId, setGoogleClientId] = useState(
    import.meta.env.VITE_GOOGLE_CLIENT_ID || ''
  );
  const [showGoogleNote, setShowGoogleNote] = useState(false);
  const googleBtnRef = useRef<HTMLDivElement | null>(null);

  const [error, setError] = useState('');
  const { login, register, loginWithGoogle, verifyOtp, loading } = useAuthStore();
  const { toast } = useAppStore();

  useEffect(() => {
    api
      .get('/auth/providers')
      .then((res) => {
        if (res.data?.googleClientId && !googleClientId) {
          setGoogleClientId(res.data.googleClientId);
        }
      })
      .catch(() => {
        // Offline or older backend version
      });
  }, []);

  // Initialize official Google Identity Services button when a real Client ID is configured
  useEffect(() => {
    if (!googleClientId || !googleBtnRef.current) return;
    const initBtn = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async (resp: any) => {
          if (!resp?.credential) return;
          setError('');
          try {
            const isNew = await loginWithGoogle(resp.credential);
            toast(isNew ? 'Registered with Google!' : 'Signed in with Google!', undefined, 'success');
          } catch (err: any) {
            setError(err?.response?.data?.error || 'Google sign-in failed.');
          }
        },
      });
      googleBtnRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'filled_black',
        size: 'large',
        width: 300,
        shape: 'pill',
        text: 'continue_with',
      });
    };

    if (window.google?.accounts?.id) {
      initBtn();
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = initBtn;
    document.head.appendChild(script);
  }, [googleClientId, loginWithGoogle, toast]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      if (mode === 'login') {
        await login(identifier.trim(), password);
        toast('Welcome back!', 'Signed in to VYBE.', 'success');
      } else if (mode === 'register') {
        await register({
          username: username.trim(),
          displayName: displayName.trim(),
          email: email.trim(),
          password,
        });
        toast('Account created!', 'One-time registration complete.', 'success');
      }
    } catch (err: any) {
      const status = err?.response?.status;
      if (err?.response?.data?.error) {
        setError(err.response.data.error);
      } else if (!err?.response || status === 404 || status === 405 || status === 502) {
        setError('Could not reach the server. Please wait a moment and try again.');
      } else {
        setError('Authentication failed. Check your details.');
      }
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setOtpBusy(true);
    try {
      const res = await api.post('/auth/otp/send', { phone: phone.trim() });
      setOtpSent(true);
      setIsNewPhone(!res.data.existingUser);
      setPreviewOtp(res.data.deliveryMode === 'dev-preview' ? res.data.previewOtp : null);
      toast(
        res.data.deliveryMode === 'sms' ? 'OTP sent via SMS!' : 'Preview OTP generated',
        res.data.deliveryMode === 'sms'
          ? 'Check your phone messages.'
          : 'SMS gateway is not configured yet — preview code shown below.',
        'info'
      );
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Could not send OTP. Ensure backend is updated.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const isNew = await verifyOtp({
        phone: phone.trim(),
        code: otpCode.trim(),
        displayName: displayName.trim() || undefined,
        email: email.trim() || undefined,
      });
      toast(isNew ? 'Phone verified & registered!' : 'Welcome back!', undefined, 'success');
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Invalid or expired OTP code.');
    }
  };

  const girlMessage =
    mode === 'login'
      ? alreadyRegistered
        ? 'Welcome back! Please log in to enter VYBE ❄️'
        : 'Hi! Please log in or register once to join VYBE ❄️'
      : mode === 'phone'
        ? otpSent
          ? 'Enter your 6-digit OTP code to verify 📱'
          : 'Type your phone number and I’ll verify you! ✨'
        : 'Just a one-time signup and you’re in! 🎉';

  return (
    <div
      className="relative flex min-h-[100dvh] w-full flex-col items-center justify-center overflow-hidden p-4 py-8"
      style={{
        background:
          'radial-gradient(ellipse 80% 60% at 50% 0%, #1d3557 0%, #0b141a 55%, #070d12 100%)',
      }}
    >
      {/* Animated Winter Snowfall */}
      <Snowfall />

      <div className="relative z-10 grid w-full max-w-4xl grid-cols-1 items-center gap-6 md:grid-cols-12">
        {/* Left: 3D Cute Girl Guide */}
        <div className="flex flex-col items-center md:col-span-5">
          <CuteGuide3D message={girlMessage} />
          <div className="mt-1 flex items-center gap-2 text-white">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#00a884]">
              <MessageCircle className="h-4 w-4 fill-current" />
            </span>
            <span className="text-xl font-bold tracking-tight">VYBE</span>
          </div>
          <p className="mt-1 text-center text-xs text-sky-100/70">
            3D Chats · Gemini AI · Spotify · Games · Calls
          </p>
        </div>

        {/* Right: Clean Auth Card */}
        <div className="mx-auto w-full max-w-sm rounded-3xl border border-white/15 bg-[#111b21]/90 p-5 shadow-2xl backdrop-blur-xl sm:p-6 md:col-span-7">
          {/* Mode Tabs */}
          <div className="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-[#202c33] p-1">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); }}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                mode === 'login' ? 'bg-[#00a884] text-white' : 'text-[#aebac1] hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError(''); }}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                mode === 'register' ? 'bg-[#00a884] text-white' : 'text-[#aebac1] hover:text-white'
              }`}
            >
              Register
            </button>
            <button
              type="button"
              onClick={() => { setMode('phone'); setError(''); }}
              className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 text-xs font-semibold transition ${
                mode === 'phone' ? 'bg-[#00a884] text-white' : 'text-[#aebac1] hover:text-white'
              }`}
            >
              <Phone className="h-3 w-3" /> OTP
            </button>
          </div>

          {mode === 'phone' ? (
            !otpSent ? (
              <form onSubmit={handleSendOtp} className="space-y-3">
                <p className="text-xs text-[#aebac1]">
                  One-time registration or instant sign-in with your phone number.
                </p>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#aebac1]">
                    Phone number (with country code)
                  </label>
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="vybe-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                {error && (
                  <p className="rounded-xl bg-[#f15c6d]/15 px-3 py-2 text-xs text-[#ff9aa6]">{error}</p>
                )}
                <button
                  type="submit"
                  disabled={otpBusy}
                  className="vybe-btn-primary w-full rounded-xl py-2.5 text-sm disabled:opacity-60"
                >
                  {otpBusy ? 'Sending OTP…' : 'Send 6-Digit OTP'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-3">
                {previewOtp && (
                  <div className="rounded-xl border border-amber-400/35 bg-amber-400/10 px-3 py-2 text-center text-xs text-amber-100">
                    <span className="block text-[10px] uppercase tracking-wider text-amber-300">
                      Dev Preview OTP (SMS not configured)
                    </span>
                    <strong className="font-mono text-lg tracking-widest">{previewOtp}</strong>
                  </div>
                )}

                {isNewPhone && (
                  <div className="grid grid-cols-1 gap-2.5">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#aebac1]">Your Name</label>
                      <input
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="e.g. Soumya Rout"
                        className="vybe-input w-full rounded-xl px-3.5 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#aebac1]">
                        Email (optional)
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="vybe-input w-full rounded-xl px-3.5 py-2 text-sm"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#aebac1]">
                    Enter 6-digit OTP sent to {phone}
                  </label>
                  <input
                    required
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="123456"
                    className="vybe-input w-full rounded-xl px-3.5 py-2.5 text-center font-mono text-lg tracking-[0.35em]"
                  />
                </div>

                {error && (
                  <p className="rounded-xl bg-[#f15c6d]/15 px-3 py-2 text-xs text-[#ff9aa6]">{error}</p>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => { setOtpSent(false); setOtpCode(''); setPreviewOtp(null); setError(''); }}
                    className="rounded-xl border border-white/15 px-3.5 py-2.5 text-xs text-[#aebac1]"
                  >
                    Change
                  </button>
                  <button
                    type="submit"
                    disabled={loading || otpCode.length !== 6}
                    className="vybe-btn-primary flex-1 rounded-xl py-2.5 text-sm disabled:opacity-60"
                  >
                    {loading ? 'Verifying…' : 'Verify & Enter'}
                  </button>
                </div>
              </form>
            )
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === 'login' ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#aebac1]">
                    Username or email
                  </label>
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
                  <p className="rounded-xl bg-[#00a884]/12 px-3 py-1.5 text-[11px] text-[#7be4ca]">
                    <ShieldCheck className="mr-1 inline h-3.5 w-3.5" />
                    One-time registration — next time just sign in!
                  </p>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#aebac1]">Name</label>
                      <input
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Soumya Rout"
                        className="vybe-input w-full rounded-xl px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#aebac1]">Username</label>
                      <input
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="soumya"
                        className="vybe-input w-full rounded-xl px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#aebac1]">Email</label>
                    <input
                      required
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="vybe-input w-full rounded-xl px-3 py-2 text-sm"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-[#aebac1]">Password</label>
                <input
                  required
                  type="password"
                  minLength={mode === 'register' ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'At least 8 characters' : 'Enter password'}
                  className="vybe-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              {error && (
                <p className="rounded-xl bg-[#f15c6d]/15 px-3 py-2 text-xs text-[#ff9aa6]">{error}</p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="vybe-btn-primary w-full rounded-xl py-2.5 text-sm disabled:opacity-60"
              >
                {loading ? 'Please wait…' : mode === 'login' ? 'Sign In' : 'Create Account'}
              </button>
            </form>
          )}

          {/* Divider + Continue with Google */}
          <div className="my-4 flex items-center gap-3">
            <div className="h-px flex-1 bg-white/10" />
            <span className="text-[11px] text-[#8696a0]">OR</span>
            <div className="h-px flex-1 bg-white/10" />
          </div>

          {googleClientId ? (
            <div ref={googleBtnRef} className="flex justify-center" />
          ) : (
            <div>
              <button
                type="button"
                onClick={() => setShowGoogleNote((v) => !v)}
                className="flex w-full items-center justify-center gap-2.5 rounded-full border border-white/15 bg-white/5 py-2.5 text-xs font-semibold text-white transition hover:bg-white/10"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M23.7 12.3c0-.8-.1-1.6-.2-2.4H12v4.5h6.6a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.6-5.2 3.6-8.8z"/>
                  <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.2 0-5.8-2.1-6.8-5H1.2v3.1A12 12 0 0 0 12 24z"/>
                  <path fill="#FBBC05" d="M5.2 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.2a12 12 0 0 0 0 10.8l4-3.1z"/>
                  <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A11.5 11.5 0 0 0 12 0 12 12 0 0 0 1.2 6.6l4 3.1c1-2.9 3.6-4.9 6.8-4.9z"/>
                </svg>
                Continue with Google
              </button>
              {showGoogleNote && (
                <p className="mt-2 rounded-xl border border-sky-400/25 bg-sky-400/10 p-2.5 text-[11px] leading-relaxed text-sky-100">
                  To activate live Google Sign-In, add <code className="text-white">GOOGLE_CLIENT_ID</code> on Render and <code className="text-white">VITE_GOOGLE_CLIENT_ID</code> on Vercel from Google Cloud Console.
                </p>
              )}
            </div>
          )}

          {/* Quick Demo Peers */}
          <div className="mt-4 border-t border-white/10 pt-3">
            <p className="mb-1.5 text-center text-[10.5px] text-[#8696a0]">Quick demo sign-in:</p>
            <div className="grid grid-cols-3 gap-1.5">
              {['aarav', 'maya', 'rohan'].map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setIdentifier(u);
                    setPassword('VybeDemo!2026');
                    setError('');
                  }}
                  className="rounded-lg bg-[#202c33] py-1.5 text-[11px] font-medium text-[#aebac1] hover:text-white"
                >
                  @{u}
                </button>
              ))}
            </div>
          </div>

          <p className="mt-3 flex items-center justify-center gap-1 text-[10.5px] text-[#8696a0]">
            <Lock className="h-3 w-3" /> Private 1-to-1 chats support E2EE
          </p>
        </div>
      </div>
    </div>
  );
};
