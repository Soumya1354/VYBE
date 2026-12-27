import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';

export const ToastStack: React.FC = () => {
  const { toasts, dismissToast } = useAppStore();

  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2.5">
      <AnimatePresence>
        {toasts.map((t) => {
          const Icon =
            t.type === 'success' ? CheckCircle2 : t.type === 'error' ? AlertCircle : Info;
          const tint =
            t.type === 'success'
              ? 'text-emerald-400'
              : t.type === 'error'
                ? 'text-rose-400'
                : 'text-cyan-400';

          return (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, scale: 0.96 }}
              className="pointer-events-auto glass-card flex items-start gap-3 rounded-2xl p-3.5 shadow-2xl"
            >
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${tint}`} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{t.title}</p>
                {t.body && <p className="mt-0.5 text-xs text-muted">{t.body}</p>}
              </div>
              <button
                onClick={() => dismissToast(t.id)}
                className="text-subtle transition hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
