import React from 'react';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
import { PageType } from '@/src/types';

interface LayoutProps {
  children: React.ReactNode;
  currentPage: PageType;
  onPageChange: (page: PageType) => void;
}

export default function Layout({ children, currentPage, onPageChange }: LayoutProps) {
  return (
    <div className="min-h-screen bg-surface">
      <Sidebar currentPage={currentPage} onPageChange={onPageChange} />
      <div className="flex flex-col">
        <TopBar currentPage={currentPage} />
        <main className="ml-64 p-8 max-w-[1440px]">
          {children}
        </main>
      </div>
    </div>
  );
}
