import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Check } from 'lucide-react';
import { cn } from '@/src/shared/lib/utils';

export interface DropdownOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface DropdownProps {
  value: string;
  onChange: (value: string) => void;
  options: DropdownOption[];
  icon?: React.ComponentType<{ className?: string }>;
  className?: string;
  align?: 'left' | 'right';
}

export default function Dropdown({ value, onChange, options, icon: Icon, className, align = 'left' }: DropdownProps) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value) || options[0];

  return (
    <div className={cn('relative', className)}>
      <button
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'w-full flex items-center gap-2 pl-4 pr-3 py-2.5 bg-surface-container-lowest border rounded-xl text-xs font-bold uppercase tracking-widest transition-all min-h-[44px]',
          open ? 'border-primary ring-2 ring-primary/20' : 'border-outline-variant hover:border-outline'
        )}
      >
        {Icon && <Icon className="w-4 h-4 text-primary shrink-0" />}
        <span className="flex-1 text-left truncate text-on-surface">{selected?.label}</span>
        <ChevronDown className={cn('w-4 h-4 text-on-surface-variant transition-transform shrink-0', open && 'rotate-180')} />
      </button>

      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.97 }}
              transition={{ type: 'spring', damping: 26, stiffness: 320 }}
              className={cn(
                'absolute mt-2 min-w-full w-max max-w-xs bg-surface border border-outline-variant rounded-2xl shadow-overlay z-50 overflow-hidden py-1.5 max-h-72 overflow-y-auto',
                align === 'right' ? 'right-0' : 'left-0'
              )}
            >
              {options.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => { onChange(opt.value); setOpen(false); }}
                  className={cn(
                    'w-full flex items-center gap-2 px-4 py-2.5 text-left text-xs font-bold uppercase tracking-widest transition-colors',
                    opt.value === value ? 'text-primary bg-primary/5' : 'text-on-surface hover:bg-surface-container-low'
                  )}
                >
                  <span className="flex-1 truncate normal-case font-semibold text-sm">{opt.label}</span>
                  {opt.value === value && <Check className="w-4 h-4 shrink-0" />}
                </button>
              ))}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
