import React, { useState, useEffect } from 'react';
import { Bell, HelpCircle, X, Check, Sun, Moon } from 'lucide-react';
import { PageType, Notification } from '@/src/types';
import { auth } from '@/src/lib/firebase';
import { cn } from '@/src/lib/utils';
import { notificationService } from '@/src/services/notificationService';
import { motion, AnimatePresence } from 'framer-motion';
import { getSavedMode, getSavedPalette, applyTheme } from '@/src/lib/theme';

interface TopBarProps {
  currentPage: PageType;
}

export default function TopBar({ currentPage }: TopBarProps) {
  const user = auth.currentUser;
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [themeMode, setThemeMode] = useState(getSavedMode());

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

  const unreadCount = notifications.filter(n => !n.read).length;

  const handleMarkAsRead = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await notificationService.markAsRead(id);
  };

  const handleClear = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await notificationService.clearNotification(id);
  };

  return (
    <header className="sticky top-0 right-0 z-40 w-full bg-surface/80 backdrop-blur-md border-b border-outline-variant shadow-sm h-16 px-8 flex justify-between items-center ml-64 max-w-[calc(100%-16rem)]">
      <div className="flex items-center gap-8 flex-1">
        {/* Removed redundant header page titles and non-functional global search. Dynamic page-specific search boxes are implemented directly on main pages. */}
      </div>

      <div className="flex items-center gap-6">
        <div className="flex items-center gap-4">
          <div className="relative">
            <button 
              onClick={() => setShowNotifications(!showNotifications)}
              className={cn(
                "text-on-surface-variant hover:text-primary transition-all relative p-2 rounded-full hover:bg-primary/5",
                showNotifications && "text-primary bg-primary/5"
              )}
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-secondary text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-surface">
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
                    initial={{ opacity: 0, x: 120, y: -40, scale: 0.85 }}
                    animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                    exit={{ opacity: 0, x: 120, y: -40, scale: 0.85 }}
                    transition={{ type: "spring", damping: 22, stiffness: 220 }}
                    className="absolute right-0 mt-4 w-80 bg-surface border border-outline-variant rounded-xl shadow-xl z-50 overflow-hidden"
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
            className="text-on-surface-variant hover:text-primary transition-all p-2 rounded-full hover:bg-primary/5 flex items-center justify-center cursor-pointer"
            title={themeMode === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
          >
            {themeMode === 'light' ? (
              <Moon className="w-5 h-5" />
            ) : (
              <Sun className="w-5 h-5 text-amber-500" />
            )}
          </button>
          {currentPage !== 'Dashboard' && (
            <button className="text-on-surface-variant hover:text-primary transition-all p-2">
              <HelpCircle className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-3 pl-4 border-l border-outline-variant">
          <div className="text-right hidden sm:block">
            <p className="text-sm font-bold text-on-surface leading-none">{user?.displayName || 'Inspector'}</p>
            <p className="text-[10px] text-on-surface-variant uppercase tracking-wider font-semibold">Active Member</p>
          </div>
          <img
            src={user?.photoURL || 'https://lh3.googleusercontent.com/a/default-user'}
            alt="User Profile"
            className="w-10 h-10 rounded-full border-2 border-primary object-cover"
          />
        </div>
      </div>
    </header>
  );
}
