import React, { useState } from 'react';
import { ClipboardCheck, Pencil } from 'lucide-react';
import { cn } from '@/src/shared/lib/utils';

interface FieldProps {
  label: string;
  value?: string;
  placeholder?: string;
  editable?: boolean;
  type?: 'text' | 'date';
  onChange?: (value: string) => void;
}

function Field({ label, value, placeholder, editable, type = 'text', onChange }: FieldProps) {
  return (
    <div className="flex flex-col gap-1 min-w-0">
      <label className="text-[9px] font-black text-on-surface-variant uppercase tracking-widest">{label}</label>
      {editable ? (
        <input
          type={type}
          value={value || ''}
          onChange={(e) => onChange?.(e.target.value)}
          placeholder={placeholder || '—'}
          className="w-full bg-transparent border-b border-outline-variant focus:border-primary transition-all outline-none text-sm font-bold text-on-surface py-0.5 placeholder:opacity-30 placeholder:font-medium"
        />
      ) : (
        <p className="text-sm font-bold text-on-surface truncate" title={value || '—'}>{value || '—'}</p>
      )}
    </div>
  );
}

interface ChecklistExecutionHeaderProps {
  companyName?: string;
  title: string;
  onTitleChange?: (title: string) => void;
  docNo?: string;
  revision?: string;
  inspectionId: string;
  productName?: string;
  onProductNameChange?: (value: string) => void;
  productId?: string;
  onProductIdChange?: (value: string) => void;
  inspectionDate?: string;
  onInspectionDateChange?: (value: string) => void;
  inspector: string;
}

export default function ChecklistExecutionHeader({
  companyName = 'GENROBOTIC INNOVATIONS PVT LTD',
  title,
  onTitleChange,
  docNo,
  revision,
  inspectionId,
  productName,
  onProductNameChange,
  productId,
  onProductIdChange,
  inspectionDate,
  onInspectionDateChange,
  inspector,
}: ChecklistExecutionHeaderProps) {
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(title);

  const titleEditable = !!onTitleChange;

  const commitTitle = () => {
    const trimmed = draftTitle.trim();
    if (trimmed && trimmed !== title) {
      onTitleChange?.(trimmed);
    } else {
      setDraftTitle(title);
    }
    setEditingTitle(false);
  };

  return (
    <div className="rounded-2xl overflow-hidden border-2 border-secondary/20 bg-surface-container-lowest shadow-soft">
      <div className="flex flex-col sm:flex-row sm:items-center gap-4 px-6 py-5 bg-secondary/5 border-b-2 border-secondary/20">
        <div className="flex items-center gap-3 shrink-0">
          <div className="w-10 h-10 rounded-xl bg-secondary flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-5 h-5 text-white" />
          </div>
          <p className="text-sm font-black text-on-surface leading-tight tracking-tight">{companyName}</p>
        </div>

        <div className="flex-1 min-w-0 sm:text-center">
          {editingTitle ? (
            <input
              autoFocus
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitTitle();
                if (e.key === 'Escape') { setDraftTitle(title); setEditingTitle(false); }
              }}
              className="w-full sm:text-center text-lg font-black text-on-surface bg-transparent border-b-2 border-primary outline-none pb-1"
            />
          ) : (
            <button
              type="button"
              onClick={() => titleEditable && setEditingTitle(true)}
              disabled={!titleEditable}
              className="group inline-flex items-center gap-2 min-w-0 disabled:cursor-default"
            >
              <h2 className="text-lg font-black text-on-surface tracking-tight truncate">{title}</h2>
              {titleEditable && <Pencil className="w-3.5 h-3.5 text-on-surface-variant opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-4 px-6 py-5">
        <Field label="Doc. No." value={docNo} />
        <Field label="Revision" value={revision} />
        <Field label="Inspection ID" value={inspectionId} />
        <Field label="Inspector" value={inspector} />
        <Field
          label="Product"
          value={productName}
          placeholder="Enter product name"
          editable={!!onProductNameChange}
          onChange={onProductNameChange}
        />
        <Field
          label="Product ID"
          value={productId}
          placeholder="Enter product / serial ID"
          editable={!!onProductIdChange}
          onChange={onProductIdChange}
        />
        <Field
          label="Inspection Date"
          value={inspectionDate}
          type="date"
          editable={!!onInspectionDateChange}
          onChange={onInspectionDateChange}
        />
      </div>
    </div>
  );
}
