/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Layout from '@/src/shared/components/layout/Layout';
import Dashboard from '@/src/features/dashboard/pages/Dashboard';
import Templates from '@/src/features/templates/pages/Templates';
import Projects from '@/src/features/projects/pages/Projects';
import Users from '@/src/features/users/pages/Users';
import Settings from '@/src/features/settings/pages/Settings';
import ActivityView from '@/src/features/activity/pages/Activity';
import ChecklistHub from '@/src/features/checklists/pages/ChecklistHub';
import Records from '@/src/features/records/pages/Records';
import IQCHub from '@/src/features/iqc/pages/IQCHub';
import Login from '@/src/features/auth/pages/Login';
import { PageType } from './types';
import { isAuthenticated, onSessionChanged } from '@/src/features/auth/services/session';
import { UiStateProvider } from '@/src/shared/lib/uiState';
import Toaster from '@/src/shared/components/ui/Toaster';

const PAGE_TO_PATH: Record<PageType, string> = {
  Dashboard: '/dashboard',
  Templates: '/templates',
  Projects: '/projects',
  Users: '/users',
  Settings: '/settings',
  Activity: '/activity',
  Checklists: '/checklists',
  Records: '/records',
  IQCCreate: '/iqc/create',
  IQCActive: '/iqc/active',
  IQCPendingReview: '/iqc/pending-review',
  IQCRecords: '/iqc/records',
};

const PATH_TO_PAGE: Record<string, PageType> = Object.entries(PAGE_TO_PATH).reduce(
  (acc, [page, path]) => ({ ...acc, [path]: page as PageType }),
  {} as Record<string, PageType>
);

function getPageFromPath(pathname: string): PageType {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return PATH_TO_PAGE[normalized] || 'Dashboard';
}

function AppShell() {
  const [currentPage, setCurrentPage] = useState<PageType>(() => getPageFromPath(window.location.pathname));
  // Bumped on every navigation, even to the page already showing, so a
  // sidebar link always resets that section back to its own landing view —
  // e.g. clicking "Active Inspections" while deep in one IQC inspection's
  // execution screen returns to the IQC Home list instead of doing nothing
  // (React doesn't re-render on setState to an unchanged value).
  const [navNonce, setNavNonce] = useState(0);

  // Pages visited before the current one — the "Back" button on a main page returns to the last of them.
  const history = useRef<PageType[]>([]);

  useEffect(() => {
    const targetPath = PAGE_TO_PATH[currentPage];
    if (window.location.pathname !== targetPath) {
      window.history.replaceState({ page: currentPage }, '', targetPath);
    }

    const onPopState = () => {
      const nextPage = getPageFromPath(window.location.pathname);
      setCurrentPage(nextPage);
      setNavNonce(n => n + 1);
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  /** `replace` swaps the current page instead of adding a history step (e.g. a child screen's own Back). */
  const handlePageChange = (page: PageType, opts?: { replace?: boolean }) => {
    const nextPath = PAGE_TO_PATH[page];
    if (!opts?.replace && page !== currentPage) {
      history.current.push(currentPage);
      window.history.pushState({ page }, '', nextPath);
    } else if (window.location.pathname !== nextPath) {
      window.history.replaceState({ page }, '', nextPath);
    }
    setCurrentPage(page);
    setNavNonce(n => n + 1);
  };

  const goBack = () => {
    if (history.current.length > 0) {
      history.current.pop();
      window.history.back();
      return;
    }
    window.history.pushState({ page: 'Dashboard' }, '', PAGE_TO_PATH.Dashboard);
    setCurrentPage('Dashboard');
    setNavNonce(n => n + 1);
  };

  const renderPage = () => {
    switch (currentPage) {
      case 'Dashboard':
        return <Dashboard onPageChange={handlePageChange} />;
      case 'Templates':
        return <Templates onBack={goBack} />;
      case 'Projects':
        return <Projects onPageChange={handlePageChange} onBack={goBack} />;
      case 'Users':
        return <Users onBack={goBack} />;
      case 'Settings':
        return <Settings onBack={goBack} />;
      case 'Activity':
        return <ActivityView onBack={goBack} />;
      case 'Checklists':
        return <ChecklistHub onBack={goBack} />;
      case 'Records':
        return <Records onBack={goBack} />;
      case 'IQCCreate':
        return <IQCHub onPageChange={handlePageChange} onBack={goBack} initialMode="create" />;
      case 'IQCActive':
        return <IQCHub onPageChange={handlePageChange} onBack={goBack} initialFilter="All" />;
      case 'IQCPendingReview':
        return <IQCHub onPageChange={handlePageChange} onBack={goBack} initialFilter="Submitted" />;
      case 'IQCRecords':
        return <IQCHub onPageChange={handlePageChange} onBack={goBack} initialFilter="Completed" />;
      default:
        return <Dashboard onPageChange={handlePageChange} />;
    }
  };

  return (
    <Layout currentPage={currentPage} onPageChange={handlePageChange}>
      <AnimatePresence mode="wait">
        <motion.div
          key={`${currentPage}:${navNonce}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
        >
          {renderPage()}
        </motion.div>
      </AnimatePresence>
    </Layout>
  );
}

export default function App() {
  const [authed, setAuthed] = useState(() => isAuthenticated());

  useEffect(() => {
    return onSessionChanged(() => setAuthed(isAuthenticated()));
  }, []);

  return (
    <UiStateProvider>
      {authed ? <AppShell /> : <Login />}
      <Toaster />
    </UiStateProvider>
  );
}
