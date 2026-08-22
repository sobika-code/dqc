import React, { createContext, useContext, useEffect, useState } from 'react';

const SIDEBAR_KEY = 'qc_automate_sidebar_collapsed';

interface UiStateContextValue {
  collapsed: boolean;
  toggleCollapsed: () => void;
  breadcrumbExtra: string | null;
  setBreadcrumbExtra: (label: string | null) => void;
  mobileNavOpen: boolean;
  toggleMobileNav: () => void;
  closeMobileNav: () => void;
}

const UiStateContext = createContext<UiStateContextValue | null>(null);

export function UiStateProvider({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [breadcrumbExtra, setBreadcrumbExtra] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_KEY, collapsed ? '1' : '0');
    } catch {
      // ignore
    }
  }, [collapsed]);

  return (
    <UiStateContext.Provider
      value={{
        collapsed,
        toggleCollapsed: () => setCollapsed((c) => !c),
        breadcrumbExtra,
        setBreadcrumbExtra,
        mobileNavOpen,
        toggleMobileNav: () => setMobileNavOpen((o) => !o),
        closeMobileNav: () => setMobileNavOpen(false),
      }}
    >
      {children}
    </UiStateContext.Provider>
  );
}

export function useUiState(): UiStateContextValue {
  const ctx = useContext(UiStateContext);
  if (!ctx) throw new Error('useUiState must be used within UiStateProvider');
  return ctx;
}

/**
 * Sets a breadcrumb trailing label (e.g. a checklist name) while the calling
 * component is mounted, clearing it automatically on unmount.
 */
export function useBreadcrumbExtra(label: string | null) {
  const { setBreadcrumbExtra } = useUiState();
  useEffect(() => {
    setBreadcrumbExtra(label);
    return () => setBreadcrumbExtra(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [label]);
}
