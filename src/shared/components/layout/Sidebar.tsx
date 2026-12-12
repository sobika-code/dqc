import React from 'react';
import {
  FileText,
  Briefcase,
  Users,
  Settings,
  LayoutDashboard,
  ClipboardCheck,
  PackageSearch,
  PlusCircle,
  Activity,
  LogOut,
  ChevronLeft
} from 'lucide-react';
import { cn } from '@/src/shared/lib/utils';
import { PageType } from '@/src/types';
import { useCurrentUser } from '@/src/features/auth/services/session';
import { authService } from '@/src/features/auth/services/auth';
import { useUiState } from '@/src/shared/lib/uiState';

interface SidebarProps {
  currentPage: PageType;
  onPageChange: (page: PageType) => void;
}

// IPQC's own dedicated "Active Inspections" (Checklists) and "Inspection Records"
// (Records) entries are intentionally left out of the nav while this build is IQC-only
// — per the user's request to hide IPQC from the UI without deleting its code/data.
// "Inspection Templates" stays: it's shared infrastructure the IQC Component Template
// Builder lives inside, not an IPQC-only screen.
const topNavItems: { label: string; icon: any; page: PageType }[] = [
  { label: 'Home', icon: LayoutDashboard, page: 'Dashboard' },
  { label: 'Inspection Templates', icon: FileText, page: 'Templates' },
];

// IQC is a separate module from IPQC above. "Active Inspections" / "Pending
// Review" / "Completed Records" used to be three separate nav links that all
// opened the same IQC Home screen (just pre-filtered) — consolidated into one
// "Inspections" entry; the All/Active/Pending/Completed filter tabs live on
// that one screen now (IQCActive still routes there, defaulting to "All").
const iqcNavItems: { label: string; icon: any; page: PageType }[] = [
  { label: 'Create Inspection', icon: PlusCircle, page: 'IQCCreate' },
  { label: 'Inspections', icon: Activity, page: 'IQCActive' },
];

// Every page the IQC module can land on, for collapsed-sidebar highlighting —
// kept independent of iqcNavItems since IQCPendingReview/IQCRecords are still
// valid deep-link targets (e.g. from search) even though they're no longer
// separate nav entries.
const IQC_PAGES: PageType[] = ['IQCCreate', 'IQCActive', 'IQCPendingReview', 'IQCRecords'];

const bottomNavItems: { label: string; icon: any; page: PageType }[] = [
  { label: 'Projects', icon: Briefcase, page: 'Projects' },
  { label: 'Users & Roles', icon: Users, page: 'Users' },
  { label: 'Settings', icon: Settings, page: 'Settings' },
];

function NavButton({ item, active, collapsed, compact, onClick }: {
  key?: string;
  item: { label: string; icon: any; page: PageType };
  active: boolean;
  collapsed: boolean;
  compact?: boolean;
  onClick: (page: PageType) => void;
}) {
  return (
    <button
      onClick={() => onClick(item.page)}
      title={collapsed ? item.label : undefined}
      className={cn(
        "w-full flex items-center rounded-lg transition-all duration-150 group relative select-none",
        compact
          ? "px-2.5 py-2 min-h-[36px] text-[13px] gap-2.5"
          : "px-3 py-2.5 min-h-[42px] text-sm gap-3",
        collapsed && "justify-center px-0",
        active
          ? "bg-primary text-on-primary font-semibold shadow-md shadow-primary/25"
          : "text-sidebar-fg hover:text-white hover:bg-white/7 font-medium"
      )}
    >
      <span
        className={cn(
          "flex items-center justify-center shrink-0 transition-colors",
          compact ? "w-4 h-4" : "w-5 h-5",
          active ? "text-on-primary" : "text-sidebar-muted group-hover:text-white"
        )}
      >
        <item.icon className={compact ? "w-4 h-4" : "w-[18px] h-[18px]"} />
      </span>
      {!collapsed && (
        <span className="truncate leading-none">{item.label}</span>
      )}
    </button>
  );
}

export default function Sidebar({ currentPage, onPageChange }: SidebarProps) {
  const user = useCurrentUser();
  const { collapsed, toggleCollapsed, mobileNavOpen, closeMobileNav } = useUiState();

  const handleNavigate = (page: PageType) => {
    onPageChange(page);
    closeMobileNav();
  };

  return (
    <>
      {mobileNavOpen && (
        <div
          onClick={closeMobileNav}
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40 lg:hidden animate-in fade-in duration-200"
        />
      )}
      <aside
        className={cn(
          'fixed left-0 top-0 h-full bg-sidebar border-r border-sidebar-line flex flex-col py-6 z-50 transition-all duration-300 shadow-[8px_0_24px_rgba(15,39,68,0.08)]',
          collapsed ? 'w-20 px-2' : 'w-64 px-3',
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        {/* Collapse toggle button on edge */}
        <button
          onClick={toggleCollapsed}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:flex absolute top-10 -right-5 w-10 h-10 rounded-full bg-sidebar border border-sidebar-line shadow-elevated items-center justify-center text-sidebar-muted hover:text-white hover:bg-secondary hover:border-secondary hover:scale-105 active:scale-95 transition-all duration-200 z-20"
        >
          <ChevronLeft className={cn("w-3.5 h-3.5 transition-transform duration-300", collapsed && "rotate-180")} />
        </button>

        {/* Brand header */}
        <div className={cn('mb-8 flex items-center gap-3', collapsed ? 'px-1 justify-center' : 'px-3')}>
          <div className="w-11 h-11 rounded-xl bg-primary flex items-center justify-center shrink-0 shadow-md shadow-primary/30">
            <ClipboardCheck className="w-6 h-6 text-on-primary" />
          </div>
          {!collapsed && (
            <h1 className="text-[15px] font-black text-white tracking-tight leading-snug">
              Digital Quality Checklist
            </h1>
          )}
        </div>

        {/* Navigation list */}
        <nav className="flex-1 flex flex-col gap-1 overflow-y-auto pr-0.5">
          {topNavItems.map((item) => (
            <NavButton
              key={item.page}
              item={item}
              active={currentPage === item.page}
              collapsed={collapsed}
              onClick={handleNavigate}
            />
          ))}

          {collapsed ? (
            <NavButton
              item={{ label: 'IQC Inspections', icon: PackageSearch, page: 'IQCActive' }}
              active={IQC_PAGES.includes(currentPage)}
              collapsed={collapsed}
              onClick={handleNavigate}
            />
          ) : (
            <div className="mt-2.5 mb-1">
              <div className="px-3 mb-2 flex items-center gap-2 text-[11px] font-bold text-sidebar-muted uppercase tracking-[0.16em]">
                <PackageSearch className="w-4 h-4 text-sidebar-muted" />
                <span>IQC</span>
              </div>
              <div className="flex flex-col gap-1 pl-4 border-l border-sidebar-line ml-4 my-1">
                {iqcNavItems.map((item) => (
                  <NavButton
                    key={item.page}
                    item={item}
                    active={currentPage === item.page}
                    collapsed={false}
                    compact
                    onClick={handleNavigate}
                  />
                ))}
              </div>
            </div>
          )}

          {topNavItems.length > 0 && <div className="h-px bg-sidebar-line my-5 mx-2" />}

          {bottomNavItems.map((item) => (
            <NavButton
              key={item.page}
              item={item}
              active={currentPage === item.page}
              collapsed={collapsed}
              onClick={handleNavigate}
            />
          ))}
        </nav>

        {/* Footer actions */}
        <div className="pt-4 mt-auto border-t border-sidebar-line">
          <button
            onClick={() => authService.logout()}
            title={collapsed ? 'Sign Out' : undefined}
            className={cn(
              "w-full flex items-center gap-3 py-3 text-sidebar-muted hover:text-white hover:bg-white/7 rounded-lg transition-all duration-150 text-sm font-medium min-h-[46px]",
              collapsed ? "justify-center px-0" : "px-3"
            )}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
