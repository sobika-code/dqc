import React from 'react';
import { cn } from '@/src/shared/lib/utils';

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-lg bg-surface-container-high', className)} />;
}

export function SkeletonRow() {
  return (
    <div className="px-8 py-5 flex items-center gap-4">
      <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-3.5 w-1/3" />
        <Skeleton className="h-2.5 w-1/5" />
      </div>
      <Skeleton className="h-6 w-20 rounded-full shrink-0" />
    </div>
  );
}

export function SkeletonCard() {
  return (
    <div className="bento-card space-y-4">
      <div className="flex items-center justify-between">
        <Skeleton className="w-11 h-11 rounded-full" />
        <Skeleton className="h-3 w-16" />
      </div>
      <Skeleton className="h-8 w-14" />
    </div>
  );
}
