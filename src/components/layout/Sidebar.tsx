import React from 'react';
import {
  FileText,
  Briefcase,
  Users,
  Settings,
  LayoutDashboard,
  ShieldCheck,
  ClipboardCheck,
  ClipboardList,
  PackageSearch,
  PlusCircle,
  Activity,
  Clock,
  Archive,
  LogOut,
  ChevronLeft
} from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { PageType } from '@/src/types';
import { useCurrentUser } from '@/src/lib/session';
import { authService } from '@/src/lib/auth';
import { useUiState } from '@/src/lib/uiState';
import Avatar from '@/src/components/ui/Avatar';

interface SidebarProps {
  currentPage: PageType;
  onPageChange: (page: PageType) => void;
}

const topNavItems: { label: string; icon: any; page: PageType }[] = [
  { label: 'Home', icon: LayoutDashboard, page: 'Dashboard' },
  { label: 'Inspection Templates', icon: FileText, page: 'Templates' },
  { label: 'Active Inspections', icon: ClipboardList, page: 'Checklists' },
  { label: 'Inspection Records', icon: ShieldCheck, page: 'Records' },
];

// IQC is a separate module from IPQC above — its own sidebar tree, not a
// single flat link, so each route lands directly in the right mode/filter.
const iqcNavItems: { label: string; icon: any; page: PageType }[] = [
  { label: 'Create Inspection', icon: PlusCircle, page: 'IQCCreate' },
  { label: 'Active Inspections', icon: Activity, page: 'IQCActive' },
  { label: 'Pending Review', icon: Clock, page: 'IQCPendingReview' },
  { label: 'Completed Records', icon: Archive, page: 'IQCRecords' },
];

const IQC_PAGES: PageType[] = iqcNavItems.map(i => i.page);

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
        "flex items-center gap-3 rounded-xl transition-all duration-200 group relative",
        compact ? "px-3 py-2 min-h-[40px]" : "px-3 py-2.5 min-h-[48px]",
        collapsed && "justify-center px-0",
        active
          ? "text-primary font-semibold bg-primary/10"
          : "text-on-surface-variant hover:text-primary hover:bg-surface-container-low"
      )}
    >
      {active && !collapsed && (
        <span className="absolute left-0 w-1 h-5 bg-primary rounded-full" />
      )}
      <span className={cn(
        compact ? "icon-badge w-7 h-7" : "icon-badge w-9 h-9",
        active ? "bg-primary text-white" : "bg-transparent text-on-surface-variant group-hover:bg-primary/10 group-hover:text-primary"
      )}>
        <item.icon className={compact ? "w-4 h-4" : "w-[18px] h-[18px]"} />
      </span>
      {!collapsed && <span className={compact ? "text-xs" : "text-sm"}>{item.label}</span>}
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
          className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40 lg:hidden animate-in fade-in duration-200"
        />
      )}
      <aside
        className={cn(
          'fixed left-0 top-0 h-full bg-surface border-r border-outline-variant flex flex-col py-8 z-50 transition-all duration-300',
          collapsed ? 'w-20 px-2' : 'w-64 px-4',
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
      <button
        onClick={toggleCollapsed}
        title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        className="icon-glow hidden lg:flex absolute top-9 -right-3 w-6 h-6 rounded-full bg-surface-container-lowest border border-outline-variant shadow-soft items-center justify-center text-on-surface-variant hover:text-white hover:bg-primary hover:border-primary hover:scale-110 active:scale-95 transition-all duration-200 z-10"
      >
        <ChevronLeft className={cn("w-3.5 h-3.5 transition-transform duration-300", collapsed && "rotate-180")} />
      </button>

      <div className={cn('mb-8 flex items-center gap-2.5', collapsed ? 'px-1 justify-center' : 'px-4')}>
        <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center shrink-0 shadow-soft">
          <ClipboardCheck className="w-[18px] h-[18px] text-white" />
        </div>
        {!collapsed && (
          <h1 className="text-base font-black text-on-surface leading-tight">Digital Quality Checklist</h1>
        )}
      </div>

      <nav className="flex-1 flex flex-col gap-1 overflow-y-auto">
        {topNavItems.map((item) => (
          <NavButton key={item.page} item={item} active={currentPage === item.page} collapsed={collapsed} onClick={handleNavigate} />
        ))}

        {collapsed ? (
          <NavButton
            item={{ label: 'IQC Inspections', icon: PackageSearch, page: 'IQCActive' }}
            active={IQC_PAGES.includes(currentPage)}
            collapsed={collapsed}
            onClick={handleNavigate}
          />
        ) : (
          <div className="mt-3 mb-1">
            <p className="px-3 mb-1.5 text-[10px] font-black text-on-surface-variant uppercase tracking-[0.2em] flex items-center gap-1.5">
              <PackageSearch className="w-3.5 h-3.5" /> IQC
            </p>
            <div className="flex flex-col gap-1 pl-3 border-l-2 border-outline-variant/40 ml-[22px]">
              {iqcNavItems.map((item) => (
                <NavButton key={item.page} item={item} active={currentPage === item.page} collapsed={false} compact onClick={handleNavigate} />
              ))}
            </div>
          </div>
        )}

        {topNavItems.length > 0 && <div className="h-px bg-outline-variant my-2" />}

        {bottomNavItems.map((item) => (
          <NavButton key={item.page} item={item} active={currentPage === item.page} collapsed={collapsed} onClick={handleNavigate} />
        ))}
      </nav>

      <div className="pt-4 border-t border-outline-variant space-y-4">
        <div className={cn('flex items-center gap-3', collapsed ? 'justify-center' : 'px-4')}>
          <Avatar name={user?.displayName} />
          {!collapsed && (
            <div className="overflow-hidden flex-1">
              <p className="text-sm font-bold text-on-surface truncate">{user?.displayName || 'Inspector'}</p>
              <p className="text-[10px] uppercase font-bold text-on-surface-variant truncate tracking-wider">Active Portal</p>
            </div>
          )}
        </div>

        <button
          onClick={() => authService.logout()}
          title={collapsed ? 'Sign Out' : undefined}
          className={cn(
            "w-full flex items-center gap-3 py-3 text-red-500 hover:bg-red-50 rounded-lg transition-all text-sm font-bold uppercase tracking-widest min-h-[48px]",
            collapsed ? "justify-center px-0" : "px-4"
          )}
        >
          <LogOut className="w-4 h-4" />
          {!collapsed && 'Sign Out'}
        </button>
      </div>
      </aside>
    </>
  );
}
