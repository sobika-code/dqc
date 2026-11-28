/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Layout from './components/layout/Layout';
import Dashboard from './pages/Dashboard';
import Templates from './pages/Templates';
import Projects from './pages/Projects';
import Users from './pages/Users';
import Settings from './pages/Settings';
import ActivityView from './pages/Activity';
import ChecklistHub from './pages/ChecklistHub';
import Records from './pages/Records';
import IQCHub from './pages/IQCHub';
import Login from './pages/Login';
import { PageType } from './types';
import { isAuthenticated, onSessionChanged } from './lib/session';
import { UiStateProvider } from './lib/uiState';
import Toaster from './components/ui/Toaster';

function AppShell() {
  const [currentPage, setCurrentPage] = useState<PageType>('Dashboard');
  // Bumped on every navigation, even to the page already showing, so a
  // sidebar link always resets that section back to its own landing view —
  // e.g. clicking "Active Inspections" while deep in one IQC inspection's
  // execution screen returns to the IQC Home list instead of doing nothing
  // (React doesn't re-render on setState to an unchanged value).
  const [navNonce, setNavNonce] = useState(0);

  // Pages visited before the current one — the "Back" button on a main page returns to the last of them.
  const history = useRef<PageType[]>([]);

  /** `replace` swaps the current page instead of adding a history step (e.g. a child screen's own Back). */
  const handlePageChange = (page: PageType, opts?: { replace?: boolean }) => {
    if (!opts?.replace && page !== currentPage) history.current.push(currentPage);
    setCurrentPage(page);
    setNavNonce(n => n + 1);
  };

  const goBack = () => {
    setCurrentPage(history.current.pop() || 'Dashboard');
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
