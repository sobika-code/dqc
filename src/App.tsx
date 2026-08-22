/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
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
import Login from './pages/Login';
import { PageType } from './types';
import { isAuthenticated, onSessionChanged } from './lib/session';
import { UiStateProvider } from './lib/uiState';
import Toaster from './components/ui/Toaster';

function AppShell() {
  const [currentPage, setCurrentPage] = useState<PageType>('Dashboard');

  const renderPage = () => {
    switch (currentPage) {
      case 'Dashboard':
        return <Dashboard onPageChange={setCurrentPage} />;
      case 'Templates':
        return <Templates />;
      case 'Projects':
        return <Projects onPageChange={setCurrentPage} />;
      case 'Users':
        return <Users />;
      case 'Settings':
        return <Settings />;
      case 'Activity':
        return <ActivityView />;
      case 'Checklists':
        return <ChecklistHub />;
      case 'Records':
        return <Records />;
      default:
        return <Dashboard onPageChange={setCurrentPage} />;
    }
  };

  return (
    <Layout currentPage={currentPage} onPageChange={setCurrentPage}>
      <AnimatePresence mode="wait">
        <motion.div
          key={currentPage}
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
