import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  Code2,
  Download,
  FileAudio,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Image as ImageIcon,
  Pin,
  Search,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { api, authenticatedFileUrl, formatBytes } from '@/lib/api';
import { useAppStore } from '@/stores/useAppStore';
import { useAuthStore } from '@/stores/useAuthStore';
import type { FileCategory, SharedFile } from '@/types';

const CATEGORIES: { id: string; label: string }[] = [
  { id: '', label: 'All Files' },
  { id: 'pdf', label: 'PDFs' },
  { id: 'image', label: 'Images' },
  { id: 'video', label: 'Videos' },
  { id: 'audio', label: 'Audio' },
  { id: 'document', label: 'Docs' },
  { id: 'code', label: 'Code' },
  { id: 'archive', label: 'ZIP / Archives' },
];

const SUBJECTS = ['', 'Data Structures', 'DBMS', 'Operating Systems', 'Computer Networks', 'Mathematics', 'Programming'];

function categoryIcon(cat: FileCategory) {
  switch (cat) {
    case 'image': return ImageIcon;
    case 'video': return FileVideo;
    case 'audio': return FileAudio;
    case 'spreadsheet': return FileSpreadsheet;
    case 'code': return Code2;
    case 'archive': return Archive;
    default: return FileText;
  }
}

export const FilesPage: React.FC = () => {
  const { user } = useAuthStore();
  const { toast } = useAppStore();
  const [files, setFiles] = useState<SharedFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [subject, setSubject] = useState('');
  const [uploadSubject, setUploadSubject] = useState('Data Structures');
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState<SharedFile | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const loadFiles = async () => {
    setLoading(true);
    try {
      const res = await api.get('/files', {
        params: {
          q: search || undefined,
          category: category || undefined,
          subject: subject || undefined,
        },
      });
      setFiles(res.data.files || []);
    } catch {
      toast('Could not load files', undefined, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadFiles();
  }, [category, subject]);

  const handleUpload = async (fileList: FileList | File[]) => {
    if (!fileList.length) return;
    const form = new FormData();
    Array.from(fileList).forEach((f) => form.append('files', f));
    if (uploadSubject) form.append('subject', uploadSubject);
    setUploadProgress(1);
    try {
      const res = await api.post('/files/upload', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) setUploadProgress(Math.round((evt.loaded / evt.total) * 100));
        },
      });
      if (res.data.rejected?.length) {
        toast('Security blocked file(s)', res.data.rejected.join(', '), 'warning');
      } else {
        toast('Upload complete', `${res.data.files.length} file(s) validated & stored.`, 'success');
      }
      await loadFiles();
    } catch (err: any) {
      toast('Upload error', err?.response?.data?.error || 'Could not upload.', 'error');
    } finally {
      setUploadProgress(null);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/files/${id}`);
      setFiles((prev) => prev.filter((f) => f.id !== id));
      toast('File removed', undefined, 'info');
    } catch (err: any) {
      toast('Delete failed', err?.response?.data?.error || 'Only uploader can delete.', 'error');
    }
  };

  const handlePin = async (id: string) => {
    const res = await api.patch(`/files/${id}/pin`);
    setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, isPinnedStudyMaterial: res.data.file.isPinnedStudyMaterial } : f)));
  };

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Shared Files &amp; Media Vault</h1>
          <p className="text-xs text-muted">
            Supports PDFs, Office docs, images, videos, audio, ZIPs, source code &amp; notes with SHA-256 checks.
          </p>
        </div>
        <select
          value={uploadSubject}
          onChange={(e) => setUploadSubject(e.target.value)}
          className="vybe-input rounded-xl px-3 py-2 text-xs"
        >
          {SUBJECTS.filter(Boolean).map((s) => (
            <option key={s} value={s}>Tag: {s}</option>
          ))}
        </select>
      </div>

      {/* Drag & drop upload zone */}
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (e.dataTransfer.files?.length) void handleUpload(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        className={`glass-card flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed p-8 text-center transition ${
          dragging ? 'border-cyan-400 bg-cyan-500/10' : 'border-vybe hover:border-violet-400/50'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => e.target.files && void handleUpload(e.target.files)}
        />
        <UploadCloud className="mb-2 h-8 w-8 text-accent" />
        <p className="text-sm font-semibold">Drag &amp; drop multiple files here, or click to browse</p>
        <p className="mt-1 text-xs text-muted">
          Max 25 MB per file · Executables automatically blocked · Tagged to <strong>{uploadSubject}</strong>
        </p>
        {uploadProgress !== null && (
          <div className="mt-4 w-full max-w-sm">
            <div className="h-2 overflow-hidden rounded-full bg-white/10">
              <div className="h-full bg-gradient-to-r from-violet-500 to-cyan-400" style={{ width: `${uploadProgress}%` }} />
            </div>
            <p className="mt-1 text-xs text-cyan-300">{uploadProgress}% uploaded…</p>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-subtle" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void loadFiles()}
            placeholder="Search by filename, tag, or subject…"
            className="vybe-input w-full rounded-xl py-2 pl-9 pr-3 text-xs"
          />
        </div>
        <select value={subject} onChange={(e) => setSubject(e.target.value)} className="vybe-input rounded-xl px-3 py-2 text-xs">
          <option value="">All Subjects</option>
          {SUBJECTS.filter(Boolean).map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <button onClick={() => void loadFiles()} className="vybe-btn-primary rounded-xl px-4 py-2 text-xs font-semibold">
          Search
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            onClick={() => setCategory(c.id)}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
              category === c.id ? 'border-violet-400 bg-accent-soft text-white' : 'border-vybe text-muted hover:text-white'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* File Grid */}
      {loading ? (
        <div className="py-12 text-center text-sm text-muted">Loading files…</div>
      ) : files.length === 0 ? (
        <div className="glass-card rounded-3xl p-12 text-center text-sm text-muted">
          No shared files match your filters yet. Upload notes, PYQs, images, or code above.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {files.map((f) => {
            const Icon = categoryIcon(f.category);
            return (
              <div key={f.id} className="glass-card flex flex-col overflow-hidden rounded-2xl p-4">
                {f.category === 'image' ? (
                  <button
                    onClick={() => setPreview(f)}
                    className="mb-3 h-36 w-full overflow-hidden rounded-xl bg-black/30"
                  >
                    <img src={authenticatedFileUrl(f.url, true)} alt={f.originalName} className="h-full w-full object-cover" />
                  </button>
                ) : (
                  <button
                    onClick={() => setPreview(f)}
                    className="mb-3 flex h-24 w-full items-center justify-center rounded-xl bg-white/[0.04] text-accent transition hover:bg-white/[0.07]"
                  >
                    <Icon className="h-10 w-10" />
                  </button>
                )}

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold" title={f.originalName}>{f.originalName}</p>
                  <p className="mt-0.5 text-[11px] text-subtle">
                    {formatBytes(f.size)} · {f.ownerName} · {f.downloads} dl
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {f.subject && (
                      <span className="rounded-md bg-cyan-500/15 px-2 py-0.5 text-[10px] font-semibold text-cyan-300">
                        {f.subject}
                      </span>
                    )}
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                      ✓ Verified
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-vybe pt-2.5">
                  <button
                    onClick={() => void handlePin(f.id)}
                    className={`rounded-lg p-1.5 transition ${f.isPinnedStudyMaterial ? 'text-amber-400' : 'text-subtle hover:text-white'}`}
                    title="Pin as study material"
                  >
                    <Pin className="h-4 w-4" />
                  </button>
                  <div className="flex items-center gap-1">
                    <a
                      href={authenticatedFileUrl(f.url, false)}
                      download={f.originalName}
                      className="rounded-lg p-1.5 text-muted hover:bg-white/10 hover:text-white"
                      title="Download"
                    >
                      <Download className="h-4 w-4" />
                    </a>
                    {f.ownerId === user?.id && (
                      <button
                        onClick={() => void handleDelete(f.id)}
                        className="rounded-lg p-1.5 text-muted hover:bg-rose-500/15 hover:text-rose-400"
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Preview Modal */}
      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
          <div className="glass-card flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl">
            <div className="flex items-center justify-between border-b border-vybe px-5 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{preview.originalName}</p>
                <p className="text-[11px] font-mono text-subtle">SHA-256: {preview.sha256.slice(0, 20)}…</p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={authenticatedFileUrl(preview.url, false)}
                  download={preview.originalName}
                  className="vybe-btn-primary rounded-xl px-3 py-1.5 text-xs font-semibold"
                >
                  Download
                </a>
                <button onClick={() => setPreview(null)}><X className="h-5 w-5 text-muted" /></button>
              </div>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-auto bg-black/40 p-4">
              {preview.category === 'image' ? (
                <img src={authenticatedFileUrl(preview.url, true)} alt={preview.originalName} className="max-h-[70vh] rounded-xl" />
              ) : preview.category === 'pdf' ? (
                <iframe src={authenticatedFileUrl(preview.url, true)} title={preview.originalName} className="h-[70vh] w-full rounded-xl bg-white" />
              ) : preview.category === 'video' ? (
                <video controls src={authenticatedFileUrl(preview.url, true)} className="max-h-[70vh] rounded-xl" />
              ) : preview.category === 'audio' ? (
                <audio controls src={authenticatedFileUrl(preview.url, true)} className="w-full max-w-md" />
              ) : (
                <div className="text-center text-sm text-muted">
                  <FileText className="mx-auto mb-2 h-10 w-10 text-accent" />
                  Ready for download ({formatBytes(preview.size)}).
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
