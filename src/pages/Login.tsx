import React, { useState } from 'react';
import {
  ClipboardCheck,
  ShieldCheck,
  ScanLine,
  Mail,
  Lock,
  User as UserIcon,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  Loader2,
  UserPlus
} from 'lucide-react';
import { authService } from '@/src/lib/auth';

export default function Login() {
  const [view, setView] = useState<'login' | 'signup'>('login');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const switchView = (next: 'login' | 'signup') => {
    setView(next);
    setError(null);
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    const result = await authService.setupSuperAdmin(name, email, password);
    setSubmitting(false);
    if (!result.success) setError(result.error || 'Something went wrong.');
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const result = await authService.login(email, password);
    setSubmitting(false);
    if (!result.success) setError(result.error || 'Something went wrong.');
  };

  const superAdminExists = authService.hasSuperAdmin();

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface p-4">
      <div className="w-full max-w-5xl bg-surface-container-lowest rounded-3xl shadow-overlay overflow-hidden grid grid-cols-1 lg:grid-cols-2 border border-outline-variant animate-in fade-in zoom-in duration-500">

        {/* Left: form */}
        <div className="p-10 sm:p-14 flex flex-col justify-center">
          <div className="flex items-center gap-3 mb-10">
            <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-5 h-5 text-white" />
            </div>
            <span className="font-black text-lg text-on-surface tracking-tight leading-tight">Digital Quality Checklist</span>
          </div>

          {view === 'login' ? (
            <>
              <h1 className="text-3xl font-black text-on-surface tracking-tight mb-2">Welcome Back, Inspector</h1>
              <p className="text-on-surface-variant font-medium mb-8">Sign in to pick up right where your last inspection left off.</p>

              <form onSubmit={handleLoginSubmit} className="space-y-5">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Email Address</label>
                  <div className="relative">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      required
                      autoFocus
                      className="w-full pl-11 pr-4 py-3 bg-surface border border-outline-variant rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Password</label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      required
                      className="w-full pl-11 pr-11 py-3 bg-surface border border-outline-variant rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-primary transition-colors">
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="p-3 bg-red-50 border border-red-100 rounded-lg flex items-start gap-2 text-left">
                    <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                    <p className="text-xs text-red-600 font-medium leading-relaxed">{error}</p>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-primary text-white py-3.5 rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg hover:brightness-110 active:scale-[0.98] transition-all text-sm uppercase tracking-widest disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  Sign In
                </button>
              </form>

              <p className="text-sm text-on-surface-variant font-medium text-center mt-8">
                Don&apos;t have an account?{' '}
                <button type="button" onClick={() => switchView('signup')} className="text-primary font-bold hover:underline">
                  Sign Up
                </button>
              </p>
            </>
          ) : superAdminExists ? (
            <>
              <h1 className="text-3xl font-black text-on-surface tracking-tight mb-2">Invite Only</h1>
              <p className="text-on-surface-variant font-medium mb-8">
                This workspace already has a Super Admin. New accounts are created by an administrator from the
                Users &amp; Roles page — ask yours for an invite and a temporary password.
              </p>

              <div className="p-4 bg-primary/5 border border-primary/20 rounded-xl flex items-start gap-3 mb-8">
                <UserPlus className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                <p className="text-xs text-on-surface-variant font-medium leading-relaxed">
                  Once invited, you'll receive an email and a temporary password to sign in with above.
                </p>
              </div>

              <button
                type="button"
                onClick={() => switchView('login')}
                className="w-full bg-primary text-white py-3.5 rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg hover:brightness-110 active:scale-[0.98] transition-all text-sm uppercase tracking-widest"
              >
                Back to Sign In
              </button>
            </>
          ) : (
            <>
              <h1 className="text-3xl font-black text-on-surface tracking-tight mb-2">Create Super Admin</h1>
              <p className="text-on-surface-variant font-medium mb-8">Set up the first administrator account to get your workspace started.</p>

              <form onSubmit={handleSignupSubmit} className="space-y-5">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Full Name</label>
                  <div className="relative">
                    <UserIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant" />
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Jane Doe"
                      required
                      autoFocus
                      className="w-full pl-11 pr-4 py-3 bg-surface border border-outline-variant rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Email Address</label>
                  <div className="relative">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      required
                      className="w-full pl-11 pr-4 py-3 bg-surface border border-outline-variant rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Password</label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 8 characters"
                      required
                      minLength={8}
                      className="w-full pl-11 pr-11 py-3 bg-surface border border-outline-variant rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-primary transition-colors">
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Confirm Password</label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      required
                      minLength={8}
                      className="w-full pl-11 pr-4 py-3 bg-surface border border-outline-variant rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                    />
                  </div>
                </div>

                {error && (
                  <div className="p-3 bg-red-50 border border-red-100 rounded-lg flex items-start gap-2 text-left">
                    <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                    <p className="text-xs text-red-600 font-medium leading-relaxed">{error}</p>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-primary text-white py-3.5 rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg hover:brightness-110 active:scale-[0.98] transition-all text-sm uppercase tracking-widest disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                  Create Account &amp; Sign In
                </button>
              </form>

              <p className="text-sm text-on-surface-variant font-medium text-center mt-8">
                Already have an account?{' '}
                <button type="button" onClick={() => switchView('login')} className="text-primary font-bold hover:underline">
                  Sign In
                </button>
              </p>
            </>
          )}
        </div>

        {/* Right: illustration panel */}
        <div className="hidden lg:block relative bg-gradient-to-br from-primary via-secondary to-primary-container overflow-hidden">
          <div className="absolute -top-16 -right-16 w-64 h-64 rounded-full bg-white/10 blur-2xl" />
          <div className="absolute bottom-0 -left-10 w-56 h-56 rounded-full bg-white/10 blur-2xl" />

          <div className="relative h-full flex flex-col items-center justify-center gap-10 p-14 text-white">
            <div className="relative">
              <div className="w-56 h-72 rounded-[2rem] bg-white/10 backdrop-blur-sm border border-white/20 shadow-2xl flex flex-col items-center justify-center gap-6 p-8">
                <div className="w-20 h-20 rounded-2xl bg-white/90 flex items-center justify-center shadow-lg">
                  <ClipboardCheck className="w-10 h-10 text-primary" />
                </div>
                <div className="w-full space-y-3">
                  {[100, 80, 60].map((w, i) => (
                    <div key={i} className="h-2 rounded-full bg-white/25" style={{ width: `${w}%` }} />
                  ))}
                </div>
                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-white/70">
                  <ScanLine className="w-4 h-4" />
                  Scanning inspection...
                </div>
              </div>

              <div className="absolute -top-5 -left-9 w-16 h-16 rounded-2xl bg-white shadow-xl flex items-center justify-center rotate-[-8deg]">
                <CheckCircle2 className="w-8 h-8 text-green-500" />
              </div>

              <div className="absolute -bottom-6 -right-9 w-16 h-16 rounded-2xl bg-white shadow-xl flex items-center justify-center rotate-[8deg]">
                <ShieldCheck className="w-8 h-8 text-primary" />
              </div>
            </div>

            <div className="text-center space-y-2 max-w-xs">
              <h2 className="text-xl font-black tracking-tight">Enterprise-grade inspection workflows</h2>
              <p className="text-sm text-white/80 font-medium">Role-based access, auditable checklists, and compliance records — all in one secure workspace.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
