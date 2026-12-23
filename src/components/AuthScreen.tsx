// src/components/AuthScreen.tsx
import { useState } from 'react';
import { Building2, ShieldCheck, BarChart3, ScanSearch, ArrowRight, Loader2 } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase.ts';

interface AuthScreenProps {
  onSignedIn: () => void;
}

export default function AuthScreen({ onSignedIn }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [selectedRole, setSelectedRole] = useState<'project_manager' | 'admin'>('project_manager');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleGoogleAuth = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
      onSignedIn();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Unable to complete Google sign-in. Please try again.';
      setError(msg.replace('Firebase: ', ''));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-white">
      {/* Left Architectural Hero Panel */}
      <div className="relative lg:col-span-7 flex flex-col justify-between p-8 sm:p-12 bg-[#0B1528] text-white overflow-hidden min-h-[380px]">
        {!imgFailed ? (
          <img
            src="/src/assets/images/hero_construction_site_1798015619612.jpg"
            alt="Modern reinforced concrete high-rise construction tower at golden hour"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0B1528] via-[#13294B] to-[#0F172A]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#081020] via-[#0B1528]/70 to-[#0B1528]/55" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5 text-white" />
          </div>
          <span className="text-lg font-semibold tracking-tight text-white">BuildIQ</span>
        </div>

        <div className="relative z-10 max-w-xl mt-12 lg:mt-0">
          <p className="text-sm font-medium text-blue-300 tracking-wide">
            AI-Powered Construction Management and Intelligence System
          </p>
          <h1
            className="mt-3 text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight leading-[1.12] text-white"
            style={{ textWrap: 'balance' }}
          >
            Smarter planning, site vision, and cost clarity for every build.
          </h1>
          <p className="mt-5 text-sm sm:text-base text-slate-200/90 leading-relaxed max-w-lg">
            Monitor active sites, inspect construction photography with Gemini Vision, estimate
            budgets in INR, evaluate schedule delays, and export executive PDF reports from one
            unified workspace.
          </p>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-6 pt-8 border-t border-white/15">
            <div>
              <BarChart3 className="w-4 h-4 text-sky-300 mb-2" />
              <div className="text-2xl font-semibold tabular-nums text-white">24 Sites</div>
              <div className="text-xs text-slate-300 mt-0.5">Demo portfolio dataset</div>
            </div>
            <div>
              <ScanSearch className="w-4 h-4 text-sky-300 mb-2" />
              <div className="text-2xl font-semibold tabular-nums text-white">12 Modules</div>
              <div className="text-xs text-slate-300 mt-0.5">Integrated AI workflows</div>
            </div>
            <div>
              <ShieldCheck className="w-4 h-4 text-sky-300 mb-2" />
              <div className="text-2xl font-semibold tabular-nums text-white">₹5.5 Cr</div>
              <div className="text-xs text-slate-300 mt-0.5">Sample tracked budget</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-300/80 mt-8">
          B.Tech Academic Demonstration · Role-Based Access · PostgreSQL Persistence
        </div>
      </div>

      {/* Right Authentication Panel */}
      <div className="lg:col-span-5 flex items-center justify-center p-8 sm:p-12 bg-white">
        <div className="w-full max-w-md">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-8">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Register Account
            </button>
          </div>

          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            {mode === 'login' ? 'Welcome back' : 'Create your workspace access'}
          </h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            {mode === 'login'
              ? 'Sign in with your Google account to access project analytics, site intelligence tools, and PDF reporting.'
              : 'Register with Google to synchronize your profile into the team directory with role-based permissions.'}
          </p>

          {mode === 'register' && (
            <div className="mt-6">
              <label className="block text-xs font-medium text-slate-700 mb-2">
                Intended Workspace Role
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedRole('project_manager')}
                  className={`p-3 rounded-lg border text-left transition-colors ${
                    selectedRole === 'project_manager'
                      ? 'border-blue-600 bg-blue-50/70 text-blue-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <div className="text-sm font-medium">Project Manager</div>
                  <div className="text-xs text-slate-500 mt-0.5">Manage sites & AI tools</div>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedRole('admin')}
                  className={`p-3 rounded-lg border text-left transition-colors ${
                    selectedRole === 'admin'
                      ? 'border-blue-600 bg-blue-50/70 text-blue-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <div className="text-sm font-medium">Administrator</div>
                  <div className="text-xs text-slate-500 mt-0.5">Assigned by workspace admin</div>
                </button>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                New accounts default to Project Manager until approved by an Administrator.
              </p>
            </div>
          )}

          {error && (
            <div className="mt-5 p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleAuth}
            className="mt-7 w-full flex items-center justify-center gap-3 px-5 py-3 rounded-lg bg-[#0B1528] hover:bg-[#132544] text-white text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
            )}
            <span>{mode === 'login' ? 'Continue with Google' : 'Register with Google'}</span>
            {!loading && <ArrowRight className="w-4 h-4 ml-auto opacity-80" />}
          </button>

          <div className="mt-8 pt-6 border-t border-slate-200/80 text-xs text-slate-500 space-y-2">
            <div className="flex items-center justify-between">
              <span>Authentication</span>
              <span className="text-slate-700 font-medium">Firebase Google Sign-In</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Data Persistence</span>
              <span className="text-slate-700 font-medium">Cloud SQL PostgreSQL</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Role Access</span>
              <span className="text-slate-700 font-medium">Admin &amp; Project Manager</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
