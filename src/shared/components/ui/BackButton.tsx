import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { cn } from '@/src/shared/lib/utils';

/** The one "Back" control used at the top-left of every child / detail / form screen. */
export default function BackButton({ onClick, label = 'Back', className }: { onClick: () => void; label?: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'btn-press group inline-flex items-center gap-1.5 w-fit px-3.5 py-2 min-h-[40px] rounded-lg border border-outline-variant bg-surface-container-lowest',
        'text-sm font-semibold text-on-surface-variant shadow-soft hover:text-primary hover:border-primary/40 hover:bg-surface-container-low transition-colors',
        className,
      )}
    >
      <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
      {label}
    </button>
  );
}
