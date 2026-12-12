import React, { useState } from 'react';
import { ClipboardCheck, Pencil } from 'lucide-react';
import { cn } from '@/src/shared/lib/utils';

interface DocumentHeaderProps {
  title: string;
  onTitleChange?: (title: string) => void;
  docNo?: string;
  revInfo?: string;
  /** Stack vertically instead of the 3-column grid — for narrow containers like a sidebar panel. */
  compact?: boolean;
}

export default function DocumentHeader({ title, onTitleChange, docNo, revInfo, compact }: DocumentHeaderProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);

  const editable = !!onTitleChange;

  const commit = () => {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== title) {
      onTitleChange?.(trimmed);
    } else {
      setDraft(title);
    }
    setEditing(false);
  };

  return (
    <div className={cn(
      'grid grid-cols-1 rounded-2xl overflow-hidden border-2 border-secondary/20 bg-surface-container-lowest shadow-soft divide-y-2 divide-secondary/20',
      !compact && 'sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1fr)] sm:divide-y-0 sm:divide-x-2'
    )}>
      <div className="flex items-center gap-3 px-6 py-4 bg-secondary/5">
        <div className="w-10 h-10 rounded-xl bg-secondary flex items-center justify-center shrink-0">
          <ClipboardCheck className="w-5 h-5 text-white" />
        </div>
        <p className="text-sm font-black text-on-surface leading-tight tracking-tight">Digital Quality<br />Checklist</p>
      </div>

      <div className="flex items-center justify-center px-6 py-4 min-w-0">
        {editing ? (
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commit();
              if (e.key === 'Escape') { setDraft(title); setEditing(false); }
            }}
            className="w-full text-center text-lg font-bold text-on-surface bg-transparent border-b-2 border-primary outline-none pb-1"
          />
        ) : (
          <button
            type="button"
            onClick={() => editable && setEditing(true)}
            disabled={!editable}
            className="group flex items-center gap-2 min-w-0 disabled:cursor-default"
          >
            <h2 className="text-lg font-black text-on-surface tracking-tight truncate">{title}</h2>
            {editable && <Pencil className="w-3.5 h-3.5 text-on-surface-variant opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />}
          </button>
        )}
      </div>

      <div className="px-6 py-4 text-xs font-semibold text-on-surface-variant flex flex-col justify-center gap-1">
        <p><span className="font-bold text-on-surface">Doc. No.:</span> {docNo || '—'}</p>
        <p><span className="font-bold text-on-surface">Rev. No./Date:</span> {revInfo || '—'}</p>
      </div>
    </div>
  );
}
