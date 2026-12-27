import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';

export const ToastStack: React.FC = () => {
  const { toasts, dismissToast } = useAppStore();

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed left-1/2 top-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 flex-col gap-2 md:bottom-5 md:left-auto md:right-5 md:top-auto md:translate-x-0">
      {toasts.map((t) => {
        const Icon =
          t.type === 'success' ? CheckCircle2 : t.type === 'error' ? AlertCircle : Info;
        const tint =
          t.type === 'success'
            ? 'text-[var(--vybe-accent)]'
            : t.type === 'error'
              ? 'text-[#f15c6d]'
              : 'text-[#53bdeb]';

        return (
          <div
            key={t.id}
            className="pointer-events-auto flex items-start gap-2.5 rounded-xl border border-vybe bg-[var(--vybe-surface-elevated)] px-3.5 py-2.5 shadow-xl"
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${tint}`} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[var(--vybe-text)]">{t.title}</p>
              {t.body && <p className="mt-0.5 text-xs text-subtle">{t.body}</p>}
            </div>
            <button
              onClick={() => dismissToast(t.id)}
              className="text-subtle hover:text-[var(--vybe-text)]"
              aria-label="Dismiss"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
