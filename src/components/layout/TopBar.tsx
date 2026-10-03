import React, { useState, useEffect, useRef } from 'react';
import {
  Bell, HelpCircle, X, Check, Sun, Moon, Menu, Search,
  ChevronRight, ChevronDown, Settings as SettingsIcon, LogOut,
  Briefcase, FileText, ClipboardList, PackageSearch
} from 'lucide-react';
import { PageType, Notification, Project, Template, Checklist, IQCInspection } from '@/src/types';
import { useCurrentUser } from '@/src/lib/session';
import { cn } from '@/src/lib/utils';
import { notificationService } from '@/src/services/notificationService';
import { projectService } from '@/src/services/projectService';
import { templateService } from '@/src/services/templateService';
import { checklistService } from '@/src/services/checklistService';
import { iqcService } from '@/src/services/iqcService';
import { authService } from '@/src/lib/auth';
import { motion, AnimatePresence } from 'framer-motion';
import { getSavedMode, getSavedPalette, applyTheme } from '@/src/lib/theme';
import { useUiState } from '@/src/lib/uiState';
import Avatar from '@/src/components/ui/Avatar';

interface TopBarProps {
  currentPage: PageType;
  onPageChange: (page: PageType) => void;
}

const PAGE_LABELS: Record<PageType, string> = {
  Dashboard: 'Home',
  Templates: 'Inspection Templates',
  Records: 'Inspection Records',
  Checklists: 'Inspections',
  Projects: 'Projects',
  Users: 'Users & Roles',
  Settings: 'Settings',
  Activity: 'Activity Log',
  IQCCreate: 'IQC — Create Inspection',
  IQCActive: 'IQC — Inspections',
  IQCPendingReview: 'IQC — Inspections',
  IQCRecords: 'IQC — Inspections',
};

type SearchResult = { id: string; label: string; sublabel: string; page: PageType; icon: any };

export default function TopBar({ currentPage, onPageChange }: TopBarProps) {
  const user = useCurrentUser();
  const { toggleMobileNav, breadcrumbExtra } = useUiState();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [themeMode, setThemeMode] = useState(getSavedMode());

  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchIndex, setSearchIndex] = useState<{ projects: Project[]; templates: Template[]; checklists: Checklist[]; iqc: IQCInspection[] } | null>(null);
  const searchLoadedRef = useRef(false);

  useEffect(() => {
    const handleThemeChange = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail && customEvent.detail.mode) {
        setThemeMode(customEvent.detail.mode);
      }
    };
    window.addEventListener('theme_changed', handleThemeChange);
    return () => window.removeEventListener('theme_changed', handleThemeChange);
  }, []);

  const handleToggleTheme = () => {
    const nextMode = themeMode === 'light' ? 'dark' : 'light';
    setThemeMode(nextMode);
    applyTheme(getSavedPalette(), nextMode);
  };

  useEffect(() => {
    const unsubscribe = notificationService.subscribeToNotifications(setNotifications);
    return () => unsubscribe();
  }, []);

  // Close any open overlays when the user navigates to a different page
  useEffect(() => {
    setSearchOpen(false);
    setSearchQuery('');
    setShowNotifications(false);
    setShowProfileMenu(false);
  }, [currentPage]);

  const unreadCount = notifications.filter(n => !n.read).length;

  const handleMarkAsRead = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await notificationService.markAsRead(id);
  };

  const handleClear = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await notificationService.clearNotification(id);
  };

  const ensureSearchIndex = async () => {
    if (searchLoadedRef.current) return;
    searchLoadedRef.current = true;
    const [projects, templates, checklists, iqc] = await Promise.all([
      projectService.getProjects(),
      templateService.getTemplates(),
      checklistService.getChecklists(),
      iqcService.getIQCInspections(),
    ]);
    setSearchIndex({ projects, templates, checklists, iqc });
  };

  const results: SearchResult[] = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !searchIndex) return [];
    const out: SearchResult[] = [];
    searchIndex.projects.filter(p => p.name.toLowerCase().includes(q) || p.division.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach(p => out.push({ id: p.id, label: p.name, sublabel: p.division, page: 'Projects', icon: Briefcase }));
    searchIndex.templates.filter(t => t.name.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach(t => out.push({ id: t.id, label: t.name, sublabel: t.status, page: 'Templates', icon: FileText }));
    searchIndex.checklists.filter(c => c.name.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach(c => out.push({ id: c.id, label: c.name, sublabel: c.status, page: 'Checklists', icon: ClipboardList }));
    searchIndex.iqc.filter(i => i.name.toLowerCase().includes(q) || i.inspectionCode.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach(i => out.push({
        id: i.id, label: `${i.inspectionCode} — ${i.projectName}`, sublabel: i.status, icon: PackageSearch,
        page: i.status === 'Draft' || i.status === 'Rework' ? 'IQCActive' : i.status === 'Submitted' || i.status === 'Review' ? 'IQCPendingReview' : 'IQCRecords',
      }));
    return out.slice(0, 8);
  }, [searchQuery, searchIndex]);

  const handleSelectResult = (result: SearchResult) => {
    onPageChange(result.page);
    setSearchQuery('');
    setSearchOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-surface/80 backdrop-blur-md border-b border-outline-variant shadow-sm h-16 px-4 sm:px-8 flex justify-between items-center gap-4">
      <div className="flex items-center gap-4 flex-1 min-w-0">
        <button
          onClick={toggleMobileNav}
          className="icon-glow lg:hidden text-on-surface-variant hover:text-primary transition-all p-2 rounded-full hover:bg-primary/5 shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Breadcrumb */}
        <div className="hidden md:flex items-center gap-1.5 text-sm shrink-0">
          {currentPage === 'Dashboard' ? (
            <span className="text-on-surface font-bold">Home</span>
          ) : (
            <>
              <span className="text-on-surface-variant font-medium">Home</span>
              <ChevronRight className="w-3.5 h-3.5 text-outline" />
              <span className="text-on-surface font-bold">{PAGE_LABELS[currentPage]}</span>
            </>
          )}
          {breadcrumbExtra && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-outline" />
              <span className="text-primary font-bold truncate max-w-[220px]">{breadcrumbExtra}</span>
            </>
          )}
        </div>

        {/* Global search */}
        <div className="relative flex-1 max-w-sm hidden sm:block">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => { ensureSearchIndex(); setSearchOpen(true); }}
            onChange={(e) => { setSearchQuery(e.target.value); setSearchOpen(true); }}
            placeholder="Search projects, templates, inspections..."
            className="w-full pl-9 pr-3 py-2 bg-surface-container-low border border-outline-variant rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
          />

          <AnimatePresence>
            {searchOpen && searchQuery.trim() && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setSearchOpen(false)} />
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.15 }}
                  className="absolute left-0 right-0 mt-2 bg-surface border border-outline-variant rounded-xl shadow-xl z-50 overflow-hidden max-h-96 overflow-y-auto"
                >
                  {results.length === 0 ? (
                    <div className="px-4 py-6 text-center text-xs font-medium text-on-surface-variant">No matches found</div>
                  ) : (
                    results.map((r) => (
                      <button
                        key={`${r.page}-${r.id}`}
                        onClick={() => handleSelectResult(r)}
                        className="w-full flex items-center gap-3 px-4 py-3 hover:bg-primary/5 transition-colors text-left"
                      >
                        <span className="icon-badge w-8 h-8 bg-primary/10 text-primary shrink-0">
                          <r.icon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-on-surface truncate">{r.label}</p>
                          <p className="text-[10px] text-on-surface-variant uppercase tracking-wider font-semibold">{r.sublabel}</p>
                        </div>
                      </button>
                    ))
                  )}
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-4 shrink-0">
        <div className="flex items-center gap-1 sm:gap-2">
          <div className="relative">
            <button
              onClick={() => setShowNotifications(!showNotifications)}
              className={cn(
                "icon-glow text-on-surface-variant hover:text-primary transition-all relative p-2.5 rounded-full hover:bg-primary/5 min-w-[44px] min-h-[44px] flex items-center justify-center",
                showNotifications && "text-primary bg-primary/5"
              )}
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-4 h-4 bg-secondary text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-surface">
                  {unreadCount}
                </span>
              )}
            </button>

            <AnimatePresence>
              {showNotifications && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setShowNotifications(false)}
                  />
                  <motion.div
                    initial={{ opacity: 0, x: 40, y: -20, scale: 0.9 }}
                    animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                    exit={{ opacity: 0, x: 40, y: -20, scale: 0.9 }}
                    transition={{ type: "spring", damping: 24, stiffness: 260 }}
                    className="absolute right-0 mt-4 w-80 max-w-[90vw] bg-surface border border-outline-variant rounded-2xl shadow-overlay z-50 overflow-hidden"
                  >
                    <div className="px-4 py-3 border-b border-outline-variant bg-surface-container-low flex justify-between items-center">
                      <h3 className="text-sm font-bold text-on-surface">Notifications</h3>
                      {unreadCount > 0 && (
                        <button
                          onClick={() => notificationService.markAllAsRead()}
                          className="text-[10px] uppercase tracking-wider font-bold text-primary hover:underline"
                        >
                          Mark all as read
                        </button>
                      )}
                    </div>
                    <div className="max-h-96 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <div className="px-8 py-12 text-center">
                          <p className="text-sm text-on-surface-variant font-medium">No notifications yet</p>
                        </div>
                      ) : (
                        notifications.map((notification) => (
                          <div
                            key={notification.id}
                            className={cn(
                              "px-4 py-4 border-b border-outline-variant last:border-0 hover:bg-surface-container-low transition-colors cursor-pointer relative group",
                              !notification.read && "bg-primary/5"
                            )}
                          >
                            <div className="flex gap-3">
                              <div className={cn(
                                "w-2 h-2 rounded-full mt-1.5 shrink-0 transition-opacity",
                                notification.read ? "opacity-0" : "bg-primary"
                              )} />
                              <div className="flex-1 space-y-1">
                                <p className="text-xs font-bold text-on-surface">{notification.title}</p>
                                <p className="text-[11px] text-on-surface-variant leading-relaxed">{notification.message}</p>
                                <p className="text-[9px] text-outline font-bold uppercase tracking-wider">
                                  {new Date(notification.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </p>
                              </div>
                              <div className="flex flex-col gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                {!notification.read && (
                                  <button
                                    onClick={(e) => handleMarkAsRead(notification.id, e)}
                                    className="p-1 hover:bg-primary/10 rounded-full text-primary"
                                    title="Mark as read"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  onClick={(e) => handleClear(notification.id, e)}
                                  className="p-1 hover:bg-red-50 rounded-full text-red-400 hover:text-red-600"
                                  title="Clear"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
          <button
            onClick={handleToggleTheme}
            className="icon-glow text-on-surface-variant hover:text-primary transition-all p-2.5 rounded-full hover:bg-primary/5 flex items-center justify-center cursor-pointer min-w-[44px] min-h-[44px]"
            title={themeMode === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
          >
            {themeMode === 'light' ? (
              <Moon className="w-5 h-5" />
            ) : (
              <Sun className="w-5 h-5 text-amber-500" />
            )}
          </button>
          <button className="icon-glow hidden sm:flex text-on-surface-variant hover:text-primary transition-all p-2.5 rounded-full hover:bg-primary/5 min-w-[44px] min-h-[44px] items-center justify-center">
            <HelpCircle className="w-5 h-5" />
          </button>
        </div>

        {/* Profile menu */}
        <div className="relative">
          <button
            onClick={() => setShowProfileMenu(!showProfileMenu)}
            className={cn(
              "icon-glow flex items-center gap-2 pl-3 sm:pl-4 border-l border-outline-variant py-1.5 rounded-lg transition-colors",
              showProfileMenu && "bg-primary/5"
            )}
          >
            <div className="text-right hidden sm:block">
              <p className="text-sm font-bold text-on-surface leading-none">{user?.displayName || 'Inspector'}</p>
              <p className="text-[10px] text-on-surface-variant uppercase tracking-wider font-semibold">{user?.role || 'Member'}</p>
            </div>
            <Avatar name={user?.displayName} size="sm" />
            <ChevronDown className={cn("w-4 h-4 text-on-surface-variant transition-transform hidden sm:block", showProfileMenu && "rotate-180")} />
          </button>

          <AnimatePresence>
            {showProfileMenu && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowProfileMenu(false)} />
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.96 }}
                  transition={{ type: 'spring', damping: 26, stiffness: 300 }}
                  className="absolute right-0 mt-3 w-52 bg-surface border border-outline-variant rounded-2xl shadow-overlay z-50 overflow-hidden py-1.5"
                >
                  <button
                    onClick={() => { onPageChange('Settings'); setShowProfileMenu(false); }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-on-surface hover:bg-surface-container-low transition-colors"
                  >
                    <SettingsIcon className="w-4 h-4 text-on-surface-variant" />
                    Settings
                  </button>
                  <button
                    onClick={() => authService.logout()}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-red-500 hover:bg-red-50 transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out
                  </button>
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}
