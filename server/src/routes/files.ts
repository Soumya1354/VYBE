import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { db } from '../db/store.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { sanitizeFilename, uploadLimiter } from '../middleware/security.js';
import { sha256 } from '../utils/crypto.js';
import type { FileCategory, FileRecord } from '../types/index.js';

const router = Router();

const BLOCKED_EXTENSIONS = new Set(['.exe', '.bat', '.cmd', '.msi', '.scr', '.dll', '.vbs', '.ps1', '.com', '.pif']);

function detectCategory(ext: string, mime: string): FileCategory {
  if (mime.startsWith('image/') || ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.avif'].includes(ext)) return 'image';
  if (mime.startsWith('video/') || ['.mp4', '.webm', '.mov', '.mkv'].includes(ext)) return 'video';
  if (mime.startsWith('audio/') || ['.mp3', '.wav', '.ogg', '.webm', '.m4a', '.aac'].includes(ext)) return 'audio';
  if (ext === '.pdf' || mime === 'application/pdf') return 'pdf';
  if (['.doc', '.docx', '.odt', '.rtf'].includes(ext)) return 'document';
  if (['.xls', '.xlsx', '.csv', '.ods'].includes(ext)) return 'spreadsheet';
  if (['.ppt', '.pptx', '.odp'].includes(ext)) return 'presentation';
  if (['.zip', '.rar', '.7z', '.tar', '.gz'].includes(ext)) return 'archive';
  if (
    ['.js', '.ts', '.tsx', '.jsx', '.py', '.java', '.c', '.cpp', '.h', '.cs', '.go', '.rs', '.sql', '.html', '.css', '.json', '.xml', '.yml', '.yaml', '.sh'].includes(ext)
  ) {
    return 'code';
  }
  if (['.txt', '.md', '.log'].includes(ext) || mime.startsWith('text/')) return 'text';
  return 'other';
}

function heuristicScanBuffer(buf: Buffer, ext: string): 'heuristic-ok' | 'flagged' {
  // Reject Windows PE / ELF executable payloads disguised as other extensions
  if (buf.length >= 2 && buf[0] === 0x4d && buf[1] === 0x5a && !['.bin'].includes(ext)) {
    return 'flagged';
  }
  if (buf.length >= 4 && buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) {
    return 'flagged';
  }
  return 'heuristic-ok';
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, env.uploadDir),
  filename: (_req, file, cb) => {
    const safeExt = path.extname(sanitizeFilename(file.originalname)).toLowerCase().slice(0, 12);
    cb(null, `${uuidv4()}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: env.maxUploadSizeMb * 1024 * 1024,
    files: 10,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (BLOCKED_EXTENSIONS.has(ext)) {
      cb(new Error(`Executable file type (${ext}) is blocked for security.`));
      return;
    }
    cb(null, true);
  },
});

router.post('/upload', requireAuth, uploadLimiter, upload.array('files', 10), (req: AuthRequest, res) => {
  const uploadedFiles = (req.files as Express.Multer.File[]) || [];
  if (uploadedFiles.length === 0) {
    res.status(400).json({ error: 'No files provided.' });
    return;
  }

  const conversationId = req.body?.conversationId ? String(req.body.conversationId) : undefined;
  const subject = req.body?.subject ? String(req.body.subject).slice(0, 60) : undefined;
  const tagsRaw = req.body?.tags ? String(req.body.tags) : '';
  const tags = tagsRaw
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 8);

  const records: FileRecord[] = [];
  const rejected: string[] = [];

  for (const file of uploadedFiles) {
    const fullPath = path.join(env.uploadDir, file.filename);
    const buffer = fs.readFileSync(fullPath);
    const safeName = sanitizeFilename(file.originalname);
    const ext = path.extname(safeName).toLowerCase();
    const scanStatus = heuristicScanBuffer(buffer, ext);

    if (scanStatus === 'flagged') {
      fs.unlinkSync(fullPath);
      rejected.push(safeName);
      continue;
    }

    const record: FileRecord = {
      id: uuidv4(),
      ownerId: req.userId!,
      conversationId,
      subject,
      originalName: safeName,
      storedName: file.filename,
      mimeType: file.mimetype || 'application/octet-stream',
      extension: ext,
      category: detectCategory(ext, file.mimetype || ''),
      size: file.size,
      sha256: sha256(buffer),
      scanStatus,
      storageProvider: 'local',
      tags,
      isPinnedStudyMaterial: req.body?.isPinnedStudyMaterial === 'true',
      downloads: 0,
      createdAt: new Date().toISOString(),
    };
    db.data.files.unshift(record);
    records.push(record);
  }

  const owner = db.data.users.find((u) => u.id === req.userId);
  if (owner) owner.stats.filesShared += records.length;
  db.save();

  res.status(201).json({
    files: records.map((r) => ({
      ...r,
      url: `/api/files/${r.id}/download`,
    })),
    rejected,
  });
});

router.get('/', requireAuth, (req: AuthRequest, res) => {
  const uid = req.userId!;
  const q = String(req.query.q || '').trim().toLowerCase();
  const category = String(req.query.category || '');
  const conversationId = String(req.query.conversationId || '');
  const subject = String(req.query.subject || '');

  const myConvIds = new Set(
    db.data.conversations.filter((c) => c.members.some((m) => m.userId === uid)).map((c) => c.id)
  );

  const files = db.data.files
    .filter((f) => {
      if (f.ownerId !== uid && (!f.conversationId || !myConvIds.has(f.conversationId))) return false;
      if (conversationId && f.conversationId !== conversationId) return false;
      if (category && f.category !== category) return false;
      if (subject && f.subject !== subject) return false;
      if (q && !f.originalName.toLowerCase().includes(q) && !(f.subject || '').toLowerCase().includes(q) && !f.tags.some((t) => t.toLowerCase().includes(q))) {
        return false;
      }
      return true;
    })
    .map((f) => {
      const owner = db.data.users.find((u) => u.id === f.ownerId);
      return {
        ...f,
        url: `/api/files/${f.id}/download`,
        ownerName: owner?.displayName || 'Unknown',
      };
    });

  res.json({ files });
});

router.get('/:id/download', requireAuth, (req: AuthRequest, res) => {
  const record = db.data.files.find((f) => f.id === req.params.id);
  if (!record) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  const uid = req.userId!;
  const allowed =
    record.ownerId === uid ||
    Boolean(
      record.conversationId &&
        db.data.conversations.find((c) => c.id === record.conversationId && c.members.some((m) => m.userId === uid))
    );
  if (!allowed) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  const safePath = path.resolve(env.uploadDir, path.basename(record.storedName));
  if (!safePath.startsWith(env.uploadDir) || !fs.existsSync(safePath)) {
    res.status(404).json({ error: 'Stored file missing on disk.' });
    return;
  }

  if (req.query.inline !== '1') {
    record.downloads += 1;
    db.save();
  }

  res.setHeader('Content-Type', record.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const disposition = req.query.inline === '1' ? 'inline' : 'attachment';
  res.setHeader('Content-Disposition', `${disposition}; filename="${encodeURIComponent(record.originalName)}"`);
  fs.createReadStream(safePath).pipe(res);
});

router.patch('/:id/pin', requireAuth, (req: AuthRequest, res) => {
  const record = db.data.files.find((f) => f.id === req.params.id);
  if (!record) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  record.isPinnedStudyMaterial = !record.isPinnedStudyMaterial;
  db.save();
  res.json({ file: record });
});

router.delete('/:id', requireAuth, (req: AuthRequest, res) => {
  const idx = db.data.files.findIndex((f) => f.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  const record = db.data.files[idx];
  if (record.ownerId !== req.userId) {
    res.status(403).json({ error: 'Only the uploader can delete this file.' });
    return;
  }
  const safePath = path.resolve(env.uploadDir, path.basename(record.storedName));
  if (safePath.startsWith(env.uploadDir) && fs.existsSync(safePath)) {
    fs.unlinkSync(safePath);
  }
  db.data.files.splice(idx, 1);
  db.save();
  res.json({ ok: true });
});

export default router;
