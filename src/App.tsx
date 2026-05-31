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
import { PageType } from './types';
import { auth, signInWithGoogle } from './lib/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { LogIn, AlertCircle } from 'lucide-react';
import { userService } from './services/userService';

export default function App() {
  const [currentPage, setCurrentPage] = useState<PageType>('Dashboard');
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        try {
          await userService.syncCurrentUser();
        } catch (err) {
          console.error("Failed to sync current user session profile:", err);
        }
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const handleSignIn = async () => {
    if (isSigningIn) return;
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (error: any) {
      console.error('Sign in error:', error);
      if (error.code !== 'auth/cancelled-popup-request' && error.code !== 'auth/popup-closed-by-user') {
        setAuthError(error.message || 'An error occurred during sign in.');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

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

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface">
        <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface p-4">
        <div className="w-full max-w-md bento-card p-12 text-center space-y-8 animate-in fade-in zoom-in duration-500">
          <div className="space-y-4">
            <h1 className="text-4xl font-black text-primary tracking-tighter">QC AUTOMATE</h1>
            <p className="text-on-surface-variant font-medium">Enterprise Quality Control Inspector Portal</p>
          </div>
          
          <div className="py-8">
            <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-6">
              <LogIn className="w-10 h-10 text-primary" />
            </div>
            <h2 className="text-xl font-bold text-on-surface mb-2">Welcome Back</h2>
            <p className="text-sm text-on-surface-variant">Please sign in with your enterprise account to continue.</p>
          </div>

          {authError && (
            <div className="p-4 bg-red-50 border border-red-100 rounded-lg flex items-start gap-3 text-left">
              <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
              <p className="text-xs text-red-600 font-medium leading-relaxed">{authError}</p>
            </div>
          )}

          <button 
            onClick={handleSignIn}
            disabled={isSigningIn}
            className="w-full bg-primary text-white py-4 rounded-xl font-bold flex items-center justify-center gap-3 shadow-lg hover:brightness-110 active:scale-[0.98] transition-all text-sm uppercase tracking-widest disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSigningIn ? (
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <img src="https://www.google.com/favicon.ico" alt="Google" className="w-4 h-4 brightness-0 invert" />
                Continue with Google
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  return (
    <Layout currentPage={currentPage} onPageChange={setCurrentPage}>
      {renderPage()}
    </Layout>
  );
}
