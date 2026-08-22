/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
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

export default function App() {
  const [currentPage, setCurrentPage] = useState<PageType>('Dashboard');
  const [authed, setAuthed] = useState(() => isAuthenticated());

  useEffect(() => {
    return onSessionChanged(() => setAuthed(isAuthenticated()));
  }, []);

  const renderPage = () => {
    switch (currentPage) {
      case 'Dashboard':
        return <Dashboard onPageChange={setCurrentPage} />;
      case 'Templates':
        return <Templates />;
      case 'Projects':
        return <Projects />;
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

  if (!authed) {
    return <Login />;
  }

  return (
    <Layout currentPage={currentPage} onPageChange={setCurrentPage}>
      {renderPage()}
    </Layout>
  );
}
