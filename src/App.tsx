// src/App.tsx
import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { Menu, Loader2 } from 'lucide-react';
import { auth, authFetch, logOut } from './lib/firebase.ts';
import type { AppUser, DashboardPayload, ModuleId, ProjectRecord } from './types.ts';

import AuthScreen from './components/AuthScreen.tsx';
import Sidebar from './components/Sidebar.tsx';
import DashboardView from './components/DashboardView.tsx';
import ProjectsView from './components/ProjectsView.tsx';
import ProgressView from './components/ProgressView.tsx';
import ImageAnalysisView from './components/ImageAnalysisView.tsx';
import CostEstimationView from './components/CostEstimationView.tsx';
import DelayPredictionView from './components/DelayPredictionView.tsx';
import MaterialsView from './components/MaterialsView.tsx';
import LabourView from './components/LabourView.tsx';
import DocumentsView from './components/DocumentsView.tsx';
import ChatbotView from './components/ChatbotView.tsx';
import ReportsView from './components/ReportsView.tsx';
import TeamView from './components/TeamView.tsx';

const MODULE_META: Record<ModuleId, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Admin Dashboard',
    subtitle: 'Portfolio KPIs, budget utilization, progress variance, and site alerts',
  },
  projects: {
    title: 'Project Management',
    subtitle: 'Create, search, filter, update, and track construction projects',
  },
  progress: {
    title: 'Progress Monitoring',
    subtitle: 'Compare planned vs. actual completion across construction phases',
  },
  vision: {
    title: 'AI Image Analysis',
    subtitle: 'Inspect construction site photography with Gemini multimodal vision',
  },
  cost: {
    title: 'Cost Estimation',
    subtitle: 'Deterministic INR construction budget calculator and breakdown',
  },
  delay: {
    title: 'Delay Prediction',
    subtitle: 'Transparent rule-based demo risk model for schedule forecasting',
  },
  materials: {
    title: 'Material Management',
    subtitle: 'Track Cement, Steel, Sand, Bricks, Gravel, Paint, and Tiles inventory',
  },
  labour: {
    title: 'Labour Management',
    subtitle: 'Workforce directory, daily attendance logs, and wage summary',
  },
  documents: {
    title: 'Document Intelligence',
    subtitle: 'PDF extraction, chunk indexing, AI summarization, and Q&A',
  },
  chatbot: {
    title: 'Construction AI Assistant',
    subtitle: 'Conversational intelligence grounded in your live project workspace',
  },
  reports: {
    title: 'PDF Reports',
    subtitle: 'Export comprehensive downloadable A4 project intelligence reports',
  },
  team: {
    title: 'Profile & Roles',
    subtitle: 'Manage workspace account details and role-based permissions',
  },
};

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [user, setUser] = useState<AppUser | null>(null);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadWorkspaceData = useCallback(async () => {
    setLoadingData(true);
    setLoadError(null);
    try {
      const [meRes, dashRes, projRes] = await Promise.all([
        authFetch('/api/auth/me'),
        authFetch('/api/dashboard'),
        authFetch('/api/projects'),
      ]);

      if (meRes.ok) {
        const meJson = await meRes.json();
        setUser(meJson.user);
        setAiConfigured(Boolean(meJson.aiConfigured));
      }
      if (dashRes.ok) {
        const dashJson = await dashRes.json();
        setDashboard(dashJson);
      } else {
        throw new Error('Failed to load dashboard overview.');
      }
      if (projRes.ok) {
        const projJson = await projRes.json();
        setProjects(projJson.projects ?? []);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to connect to server.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  const refreshProjectsAndDashboard = useCallback(async () => {
    try {
      const [dashRes, projRes] = await Promise.all([
        authFetch('/api/dashboard'),
        authFetch('/api/projects'),
      ]);
      if (dashRes.ok) setDashboard(await dashRes.json());
      if (projRes.ok) {
        const pj = await projRes.json();
        setProjects(pj.projects ?? []);
      }
    } catch (err) {
      console.error('Refresh error:', err);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      setSignedIn(Boolean(fbUser));
      setAuthReady(true);
      if (fbUser) {
        void loadWorkspaceData();
      } else {
        setUser(null);
        setDashboard(null);
        setProjects([]);
      }
    });
    return () => unsubscribe();
  }, [loadWorkspaceData]);

  const handleLogout = async () => {
    await logOut();
    setActiveModule('dashboard');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F7FB] text-slate-600 text-sm">
        <Loader2 className="w-5 h-5 animate-spin text-blue-600 mr-2.5" />
        Loading workspace...
      </div>
    );
  }

  if (!signedIn) {
    return <AuthScreen onSignedIn={() => void loadWorkspaceData()} />;
  }

  if (!user && loadingData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F7FB] text-slate-600 text-sm">
        <Loader2 className="w-5 h-5 animate-spin text-blue-600 mr-2.5" />
        Preparing your construction dashboard...
      </div>
    );
  }

  const meta = MODULE_META[activeModule];

  return (
    <div className="min-h-screen flex bg-[#F4F7FB] text-slate-900">
      {user && (
        <Sidebar
          active={activeModule}
          onSelect={setActiveModule}
          user={user}
          onLogout={() => void handleLogout()}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200/80 px-4 sm:px-8 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-semibold tracking-tight text-slate-900 truncate">
                {meta.title}
              </h1>
              <p className="hidden sm:block text-xs text-slate-500 truncate">{meta.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0 text-xs text-slate-500">
            <span className="hidden md:inline whitespace-nowrap">
              {user?.role === 'admin' ? 'Administrator' : 'Project Manager'}
            </span>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {loadError && (
            <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-center justify-between gap-4">
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => void loadWorkspaceData()}
                className="px-3 py-1.5 bg-white border border-red-200 rounded-lg text-xs font-medium hover:bg-red-100 cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {activeModule === 'dashboard' && (
            <DashboardView
              data={dashboard}
              loading={loadingData && !dashboard}
              onNavigate={setActiveModule}
            />
          )}
          {activeModule === 'projects' && (
            <ProjectsView projects={projects} onRefresh={refreshProjectsAndDashboard} />
          )}
          {activeModule === 'progress' && (
            <ProgressView projects={projects} onRefreshProjects={refreshProjectsAndDashboard} />
          )}
          {activeModule === 'vision' && (
            <ImageAnalysisView projects={projects} aiConfigured={aiConfigured} />
          )}
          {activeModule === 'cost' && <CostEstimationView projects={projects} />}
          {activeModule === 'delay' && <DelayPredictionView projects={projects} />}
          {activeModule === 'materials' && <MaterialsView projects={projects} />}
          {activeModule === 'labour' && <LabourView projects={projects} />}
          {activeModule === 'documents' && <DocumentsView projects={projects} />}
          {activeModule === 'chatbot' && <ChatbotView aiConfigured={aiConfigured} />}
          {activeModule === 'reports' && <ReportsView projects={projects} />}
          {activeModule === 'team' && user && (
            <TeamView user={user} onUserUpdated={(u) => setUser(u)} />
          )}
        </main>
      </div>
    </div>
  );
}
