import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trophy,
  Video,
} from 'lucide-react';
import { api, authenticatedFileUrl } from '@/lib/api';
import { useAppStore } from '@/stores/useAppStore';
import { getSocket } from '@/lib/socket';
import type { Conversation, SharedFile, StudyQuiz } from '@/types';

interface StudyPageProps {
  onOpenCreateStudyRoom: () => void;
}

export const StudyPage: React.FC<StudyPageProps> = ({ onOpenCreateStudyRoom }) => {
  const { setActiveConversation, setView, studyFocusMode, toggleStudyFocusMode, setActiveCall, toast } =
    useAppStore();

  const [channels, setChannels] = useState<Conversation[]>([]);
  const [materials, setMaterials] = useState<SharedFile[]>([]);
  const [quizzes, setQuizzes] = useState<StudyQuiz[]>([]);
  const [studyMinutes, setStudyMinutes] = useState(0);
  const [activeTab, setActiveTab] = useState<'channels' | 'materials' | 'quizzes'>('channels');

  // Pomodoro Timer
  const [timerPreset, setTimerPreset] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);

  // Active Quiz runner
  const [takingQuiz, setTakingQuiz] = useState<StudyQuiz | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [quizResult, setQuizResult] = useState<{ score: number; total: number } | null>(null);

  // Create Quiz modal
  const [showNewQuiz, setShowNewQuiz] = useState(false);
  const [newQuizTitle, setNewQuizTitle] = useState('');
  const [newQuizSubject, setNewQuizSubject] = useState('Data Structures');
  const [qPrompt, setQPrompt] = useState('');
  const [qOpts, setQOpts] = useState(['', '', '', '']);
  const [qCorrect, setQCorrect] = useState(0);

  const loadOverview = async () => {
    try {
      const res = await api.get('/study/overview');
      setChannels(res.data.channels || []);
      setMaterials(res.data.materials || []);
      setQuizzes(res.data.quizzes || []);
      setStudyMinutes(res.data.studyMinutes || 0);
    } catch {
      toast('Could not load Study Mode', undefined, 'error');
    }
  };

  useEffect(() => {
    void loadOverview();
  }, []);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          setRunning(false);
          void api.post('/study/timer/log', { minutes: timerPreset }).then((res) => {
            setStudyMinutes(res.data.studyMinutes);
          });
          toast('Focus sprint complete!', `Logged +${timerPreset} study minutes.`, 'success');
          return timerPreset * 60;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, timerPreset]);

  const setPreset = (m: number) => {
    setRunning(false);
    setTimerPreset(m);
    setSecondsLeft(m * 60);
  };

  const formatTimer = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  const submitQuiz = async () => {
    if (!takingQuiz) return;
    try {
      const res = await api.post(`/study/quizzes/${takingQuiz.id}/attempt`, { answers });
      setQuizResult({ score: res.data.score, total: res.data.total });
      toast('Quiz graded!', `You scored ${res.data.score}/${res.data.total}.`, 'success');
      void loadOverview();
    } catch {
      toast('Submission failed', undefined, 'error');
    }
  };

  const handleCreateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/study/quizzes', {
        title: newQuizTitle,
        subject: newQuizSubject,
        questions: [
          {
            prompt: qPrompt,
            options: qOpts.map((o) => o.trim()).filter(Boolean),
            correctIndex: qCorrect,
          },
        ],
      });
      toast('Quiz published!', undefined, 'success');
      setShowNewQuiz(false);
      setNewQuizTitle('');
      setQPrompt('');
      setQOpts(['', '', '', '']);
      void loadOverview();
    } catch (err: any) {
      toast('Could not create quiz', err?.response?.data?.error || 'Check inputs.', 'error');
    }
  };

  const joinStudyVoice = (channel: Conversation) => {
    getSocket()?.emit(
      'call:initiate',
      {
        targetUserIds: channel.members.map((m) => m.userId),
        mode: 'audio',
        conversationId: channel.id,
        isGroup: true,
      },
      (resp: any) => {
        if (resp?.ok) setActiveCall(resp.call);
      }
    );
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header + Focus Mode toggle */}
      <div className="glass-card flex flex-wrap items-center justify-between gap-4 rounded-3xl p-6">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-cyan-500/15 px-3 py-1 text-[11px] font-semibold text-cyan-300">
            <BookOpen className="h-3.5 w-3.5" /> Exam &amp; Study Sanctuary
          </span>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Focused Study Mode</h1>
          <p className="mt-1 text-xs text-muted">
            Subject channels, PYQs, code discussions, quizzes, voice rooms &amp; Pomodoro sprint tracking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={toggleStudyFocusMode}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              studyFocusMode
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                : 'border-vybe bg-white/5 text-muted hover:text-white'
            }`}
          >
            <Eye className="h-4 w-4" />
            {studyFocusMode ? 'Exit Focus View' : 'Distraction-Free'}
          </button>
          <button onClick={onOpenCreateStudyRoom} className="vybe-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold">
            <Plus className="h-4 w-4" /> New Study Group
          </button>
        </div>
      </div>

      {/* Synchronized Focus Timer */}
      <section className="glass-card flex flex-wrap items-center justify-between gap-6 rounded-3xl p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/30 to-cyan-500/20 text-cyan-300 ring-1 ring-white/10">
            <Clock className="h-8 w-8" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-subtle">Pomodoro Sprint Timer</p>
            <p className="font-mono text-4xl font-extrabold tracking-tight">{formatTimer(secondsLeft)}</p>
            <p className="text-xs text-muted">Total logged: <strong className="text-emerald-300">{studyMinutes} mins</strong></p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[15, 25, 50].map((m) => (
            <button
              key={m}
              onClick={() => setPreset(m)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                timerPreset === m ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200' : 'border-vybe text-muted hover:text-white'
              }`}
            >
              {m}m
            </button>
          ))}
          <button
            onClick={() => setRunning(!running)}
            className="vybe-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
          >
            {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {running ? 'Pause' : 'Start'}
          </button>
          <button
            onClick={() => setPreset(timerPreset)}
            className="rounded-xl border border-vybe p-2 text-muted hover:text-white"
            title="Reset"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* Tabs */}
      <div className="flex gap-2">
        {[
          { id: 'channels', label: `Subject Channels (${channels.length})` },
          { id: 'materials', label: `Notes & PYQs (${materials.length})` },
          { id: 'quizzes', label: `Study Quizzes (${quizzes.length})` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id as any)}
            className={`rounded-xl border px-4 py-2 text-xs font-semibold transition ${
              activeTab === t.id ? 'border-violet-400 bg-accent-soft text-white' : 'border-vybe text-muted hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'channels' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {channels.map((ch) => (
            <div key={ch.id} className="glass-card flex flex-col justify-between rounded-2xl p-5">
              <div>
                <div className="flex items-center justify-between">
                  <span
                    className="rounded-lg px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white"
                    style={{ backgroundColor: ch.color }}
                  >
                    {ch.subject || 'Study'}
                  </span>
                  <span className="text-[11px] text-subtle">{ch.members.length} learners</span>
                </div>
                <h3 className="mt-3 text-base font-bold">{ch.name}</h3>
                <p className="mt-1 text-xs leading-relaxed text-muted">{ch.description}</p>
                {ch.announcements?.[0] && (
                  <p className="mt-3 rounded-xl border border-vybe bg-white/[0.03] p-2.5 text-[11px] text-cyan-200/90">
                    <Sparkles className="mr-1 inline h-3 w-3" />
                    {ch.announcements[0].text}
                  </p>
                )}
              </div>
              <div className="mt-4 flex gap-2">
                <button
                  onClick={() => {
                    setActiveConversation(ch.id);
                    setView('chat');
                  }}
                  className="vybe-btn-primary flex-1 rounded-xl py-2 text-xs font-semibold"
                >
                  Open Channel
                </button>
                <button
                  onClick={() => joinStudyVoice(ch)}
                  className="rounded-xl border border-vybe bg-white/5 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/15"
                  title="Start voice discussion"
                >
                  <Video className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'materials' && (
        <div className="glass-card rounded-3xl p-5">
          {materials.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted">
              No study documents tagged yet. Upload PDFs, PYQs, or notes in <strong>Shared Files</strong>!
              <button onClick={() => setView('files')} className="vybe-btn-primary mt-3 block mx-auto rounded-xl px-4 py-2 text-xs font-semibold">
                Go to Shared Files
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {materials.map((m) => (
                <div key={m.id} className="flex items-center justify-between gap-3 rounded-2xl border border-vybe bg-white/[0.03] p-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <FileText className="h-5 w-5 shrink-0 text-cyan-400" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{m.originalName}</p>
                      <p className="text-[11px] text-subtle">{m.subject} · {m.ownerName}</p>
                    </div>
                  </div>
                  <a
                    href={authenticatedFileUrl(m.url, false)}
                    download={m.originalName}
                    className="rounded-xl border border-vybe px-3 py-1.5 text-xs font-semibold hover:bg-white/10"
                  >
                    Download
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'quizzes' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button onClick={() => setShowNewQuiz(true)} className="vybe-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold">
              <Plus className="h-4 w-4" /> Create Study Quiz
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {quizzes.map((q) => (
              <div key={q.id} className="glass-card rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="rounded-md bg-violet-500/20 px-2 py-0.5 text-[10px] font-bold text-violet-300">{q.subject}</span>
                  <span className="flex items-center gap-1 text-xs text-amber-300">
                    <Trophy className="h-3.5 w-3.5" /> Best: {q.myBestScore ?? 0}/{q.questions.length}
                  </span>
                </div>
                <h3 className="text-base font-bold">{q.title}</h3>
                <p className="text-xs text-muted">{q.questions.length} questions · {q.attemptCount || 0} attempts</p>
                <button
                  onClick={() => {
                    setTakingQuiz(q);
                    setAnswers(Array(q.questions.length).fill(-1));
                    setQuizResult(null);
                  }}
                  className="vybe-btn-primary w-full rounded-xl py-2 text-xs font-semibold"
                >
                  Start Practice Quiz
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quiz Runner Modal */}
      {takingQuiz && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <div className="glass-card max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-3xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">{takingQuiz.subject}</p>
                <h3 className="text-lg font-bold">{takingQuiz.title}</h3>
              </div>
              <button onClick={() => setTakingQuiz(null)} className="rounded-lg border border-vybe px-3 py-1 text-xs">Close</button>
            </div>

            {quizResult ? (
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-center space-y-2">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
                <p className="text-2xl font-extrabold">{quizResult.score} / {quizResult.total}</p>
                <p className="text-xs text-muted">Great revision session! Your score has been saved.</p>
                <button onClick={() => setTakingQuiz(null)} className="vybe-btn-primary mt-3 rounded-xl px-5 py-2 text-xs font-semibold">
                  Done
                </button>
              </div>
            ) : (
              <>
                {takingQuiz.questions.map((q, qi) => (
                  <div key={q.id} className="rounded-2xl border border-vybe bg-white/[0.02] p-4 space-y-2.5">
                    <p className="text-sm font-semibold">{qi + 1}. {q.prompt}</p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {q.options.map((opt, oi) => (
                        <button
                          key={oi}
                          onClick={() => setAnswers((prev) => prev.map((v, idx) => (idx === qi ? oi : v)))}
                          className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                            answers[qi] === oi
                              ? 'border-violet-400 bg-violet-500/20 text-white'
                              : 'border-vybe text-muted hover:text-white'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <button onClick={() => void submitQuiz()} className="vybe-btn-primary w-full rounded-xl py-2.5 text-sm font-semibold">
                  Submit Quiz
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Create Quiz Modal */}
      {showNewQuiz && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <form onSubmit={handleCreateQuiz} className="glass-card w-full max-w-lg rounded-3xl p-6 space-y-3">
            <h3 className="text-lg font-bold">Publish Quick Study Quiz</h3>
            <div className="grid grid-cols-2 gap-2">
              <input required value={newQuizTitle} onChange={(e) => setNewQuizTitle(e.target.value)} placeholder="Quiz title" className="vybe-input rounded-xl px-3 py-2 text-xs" />
              <select value={newQuizSubject} onChange={(e) => setNewQuizSubject(e.target.value)} className="vybe-input rounded-xl px-3 py-2 text-xs">
                {['Data Structures', 'DBMS', 'Operating Systems', 'Computer Networks', 'Mathematics', 'Programming'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <input required value={qPrompt} onChange={(e) => setQPrompt(e.target.value)} placeholder="Question prompt" className="vybe-input w-full rounded-xl px-3 py-2 text-xs" />
            <div className="grid grid-cols-2 gap-2">
              {qOpts.map((opt, idx) => (
                <input
                  key={idx}
                  required={idx < 2}
                  value={opt}
                  onChange={(e) => setQOpts((p) => p.map((v, i) => (i === idx ? e.target.value : v)))}
                  placeholder={`Option ${idx + 1}${idx === qCorrect ? ' (Correct)' : ''}`}
                  className="vybe-input rounded-xl px-3 py-2 text-xs"
                />
              ))}
            </div>
            <div className="flex items-center justify-between text-xs text-muted">
              <label>Correct option:</label>
              <select value={qCorrect} onChange={(e) => setQCorrect(Number(e.target.value))} className="vybe-input rounded-lg px-2 py-1 text-xs">
                <option value={0}>Option 1</option>
                <option value={1}>Option 2</option>
                <option value={2}>Option 3</option>
                <option value={3}>Option 4</option>
              </select>
            </div>
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setShowNewQuiz(false)} className="flex-1 rounded-xl border border-vybe py-2 text-xs">Cancel</button>
              <button type="submit" className="vybe-btn-primary flex-1 rounded-xl py-2 text-xs font-semibold">Publish</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
