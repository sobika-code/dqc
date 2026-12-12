import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, XCircle, Info, X } from 'lucide-react';
import { subscribeToasts, toast, ToastItem, ToastVariant } from '@/src/shared/lib/toast';
import { cn } from '@/src/shared/lib/utils';

const ICONS: Record<ToastVariant, any> = { success: CheckCircle2, error: XCircle, info: Info };
const STYLES: Record<ToastVariant, string> = {
  success: 'border-success/20 text-success',
  error: 'border-error/20 text-error',
  info: 'border-primary/20 text-primary',
};

export default function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => subscribeToasts(setItems), []);

  return (
    <div className="fixed bottom-6 right-6 z-[200] flex flex-col gap-3 w-full max-w-sm pointer-events-none">
      <AnimatePresence>
        {items.map((t) => {
          const Icon = ICONS[t.variant];
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 24, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 60, scale: 0.9, transition: { duration: 0.15 } }}
              transition={{ type: 'spring', damping: 24, stiffness: 320 }}
              className={cn(
                'pointer-events-auto bg-surface-container-lowest border rounded-2xl shadow-overlay p-4 flex items-start gap-3',
                STYLES[t.variant]
              )}
            >
              <Icon className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-on-surface">{t.title}</p>
                {t.description && <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">{t.description}</p>}
              </div>
              <button onClick={() => toast.dismiss(t.id)} className="text-on-surface-variant hover:text-on-surface transition-colors shrink-0">
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
