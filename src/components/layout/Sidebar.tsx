import React from 'react';
import {
  BarChart2,
  FileText,
  Briefcase,
  Users,
  Settings,
  LayoutDashboard,
  Clock,
  ClipboardList,
  ShieldCheck,
  ClipboardCheck,
  LogOut
} from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { PageType } from '@/src/types';
import { currentUser } from '@/src/lib/session';
import { authService } from '@/src/lib/auth';

interface SidebarProps {
  currentPage: PageType;
  onPageChange: (page: PageType) => void;
}

const navItems: { label: string; icon: any; page: PageType }[] = [
  { label: 'Dashboard', icon: LayoutDashboard, page: 'Dashboard' },
  { label: 'Templates', icon: FileText, page: 'Templates' },
  { label: 'Projects', icon: Briefcase, page: 'Projects' },
  { label: 'Inspections', icon: ClipboardList, page: 'Checklists' },
  { label: 'Compliance Ledger', icon: ShieldCheck, page: 'Records' },
  { label: 'Activity Log', icon: Clock, page: 'Activity' },
  { label: 'Users & Roles', icon: Users, page: 'Users' },
  { label: 'Settings', icon: Settings, page: 'Settings' },
];

export default function Sidebar({ currentPage, onPageChange }: SidebarProps) {
  const user = currentUser;

  return (
    <aside className="fixed left-0 top-0 h-full w-64 bg-surface border-r border-outline-variant flex flex-col py-8 px-4 gap-4 z-50">
      <div className="px-4 mb-8 flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center shrink-0">
          <ClipboardCheck className="w-4 h-4 text-white" />
        </div>
        <div>
          <h1 className="text-base font-black text-primary leading-tight">Digital Quality Checklist</h1>
          <p className="text-on-surface-variant text-[10px] font-bold uppercase tracking-widest mt-0.5">Enterprise Suite</p>
        </div>
      </div>

      <nav className="flex-1 flex flex-col gap-1">
        {navItems.map((item) => (
          <button
            key={item.page}
            onClick={() => onPageChange(item.page)}
            className={cn(
              "flex items-center gap-3 px-4 py-3 rounded-lg transition-all duration-200 group relative",
              currentPage === item.page
                ? "text-primary font-semibold bg-surface-container-low"
                : "text-on-surface-variant hover:text-primary hover:bg-surface-container-low"
            )}
          >
            {currentPage === item.page && (
              <span className="absolute left-0 w-1 h-6 bg-primary rounded-full" />
            )}
            <item.icon className={cn("w-5 h-5", currentPage === item.page ? "text-primary" : "text-on-surface-variant group-hover:text-primary")} />
            <span className="text-sm">{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="mt-auto pt-4 border-t border-outline-variant space-y-4">
        <div className="flex items-center gap-3 px-4">
          <img
            src={user?.photoURL || 'https://lh3.googleusercontent.com/a/default-user'}
            alt={user?.displayName || 'User'}
            className="w-10 h-10 rounded-full border border-outline-variant object-cover"
          />
          <div className="overflow-hidden flex-1">
            <p className="text-sm font-bold text-on-surface truncate">{user?.displayName || 'Inspector'}</p>
            <p className="text-[10px] uppercase font-bold text-on-surface-variant truncate tracking-wider">Active Portal</p>
          </div>
        </div>

        <button
          onClick={() => authService.logout()}
          className="w-full flex items-center gap-3 px-4 py-3 text-red-500 hover:bg-red-50 rounded-lg transition-all text-sm font-bold uppercase tracking-widest"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>
    </aside>
  );
}
