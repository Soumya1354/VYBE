import { Router } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../db/store.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';

const router = Router();

router.get('/overview', requireAuth, (req: AuthRequest, res) => {
  const uid = req.userId!;
  const channels = db.data.conversations.filter((c) => c.type === 'study');
  const materials = db.data.files.filter((f) => Boolean(f.subject) || channels.some((c) => c.id === f.conversationId));
  const quizzes = db.data.studyQuizzes.map((q) => ({
    ...q,
    myBestScore: q.attempts
      .filter((a) => a.userId === uid)
      .reduce((best, cur) => Math.max(best, cur.score), 0),
    attemptCount: q.attempts.filter((a) => a.userId === uid).length,
  }));
  const me = db.data.users.find((u) => u.id === uid);
  res.json({
    channels,
    materials: materials.map((m) => ({
      ...m,
      url: `/api/files/${m.id}/download`,
      ownerName: db.data.users.find((u) => u.id === m.ownerId)?.displayName || 'Unknown',
    })),
    quizzes,
    studyMinutes: me?.stats.studyMinutes || 0,
  });
});

const quizSchema = z.object({
  subject: z.string().trim().min(2).max(60),
  title: z.string().trim().min(2).max(100),
  conversationId: z.string().optional(),
  questions: z
    .array(
      z.object({
        prompt: z.string().trim().min(4).max(400),
        options: z.array(z.string().trim().min(1).max(160)).min(2).max(6),
        correctIndex: z.number().int().min(0),
        explanation: z.string().max(300).optional(),
      })
    )
    .min(1)
    .max(25),
});

router.post('/quizzes', requireAuth, (req: AuthRequest, res, next) => {
  try {
    const parsed = quizSchema.parse(req.body);
    const quiz = {
      id: uuidv4(),
      subject: parsed.subject,
      title: parsed.title,
      conversationId: parsed.conversationId,
      createdBy: req.userId!,
      questions: parsed.questions.map((q) => ({ ...q, id: uuidv4() })),
      attempts: [],
      createdAt: new Date().toISOString(),
    };
    db.data.studyQuizzes.unshift(quiz);
    db.save();
    res.status(201).json({ quiz });
  } catch (err) {
    next(err);
  }
});

router.post('/quizzes/:id/attempt', requireAuth, (req: AuthRequest, res) => {
  const quiz = db.data.studyQuizzes.find((q) => q.id === req.params.id);
  if (!quiz) {
    res.status(404).json({ error: 'Quiz not found.' });
    return;
  }
  const answers: number[] = Array.isArray(req.body?.answers) ? req.body.answers : [];
  let score = 0;
  const breakdown = quiz.questions.map((q, idx) => {
    const correct = answers[idx] === q.correctIndex;
    if (correct) score += 1;
    return { questionId: q.id, chosen: answers[idx], correctIndex: q.correctIndex, correct, explanation: q.explanation };
  });
  quiz.attempts.push({
    userId: req.userId!,
    score,
    total: quiz.questions.length,
    completedAt: new Date().toISOString(),
  });
  db.save();
  res.json({ score, total: quiz.questions.length, breakdown });
});

router.post('/timer/log', requireAuth, (req: AuthRequest, res) => {
  const minutes = Math.min(Math.max(Math.round(Number(req.body?.minutes || 0)), 1), 240);
  const me = db.data.users.find((u) => u.id === req.userId);
  if (!me) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  me.stats.studyMinutes += minutes;
  db.save();
  res.json({ studyMinutes: me.stats.studyMinutes });
});

export default router;
