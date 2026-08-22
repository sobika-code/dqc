import React from 'react';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
import { PageType } from '@/src/types';
import { useUiState } from '@/src/lib/uiState';
import { cn } from '@/src/lib/utils';

interface LayoutProps {
  children: React.ReactNode;
  currentPage: PageType;
  onPageChange: (page: PageType) => void;
}

export default function Layout({ children, currentPage, onPageChange }: LayoutProps) {
  const { collapsed } = useUiState();

  return (
    <div className="min-h-screen bg-surface">
      <Sidebar currentPage={currentPage} onPageChange={onPageChange} />
      <div className={cn('flex flex-col transition-all duration-300', collapsed ? 'lg:pl-20' : 'lg:pl-64')}>
        <TopBar currentPage={currentPage} onPageChange={onPageChange} />
        <main className="p-8 max-w-[1440px] w-full">
          {children}
        </main>
      </div>
    </div>
  );
}
