// src/components/Sidebar.tsx
import {
  Activity,
  Bot,
  Building2,
  Calculator,
  ClockAlert,
  FileDown,
  FileSearch,
  FolderKanban,
  HardHat,
  LayoutDashboard,
  LogOut,
  Package,
  ScanSearch,
  Users,
  X,
} from 'lucide-react';
import type { AppUser, ModuleId } from '../types.ts';

interface SidebarProps {
  active: ModuleId;
  onSelect: (id: ModuleId) => void;
  user: AppUser;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavGroup {
  heading: string;
  items: Array<{ id: ModuleId; label: string; icon: typeof LayoutDashboard }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    heading: 'Overview',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'projects', label: 'Projects', icon: FolderKanban },
      { id: 'progress', label: 'Progress Monitor', icon: Activity },
    ],
  },
  {
    heading: 'Intelligence',
    items: [
      { id: 'vision', label: 'Image Analysis', icon: ScanSearch },
      { id: 'cost', label: 'Cost Estimation', icon: Calculator },
      { id: 'delay', label: 'Delay Prediction', icon: ClockAlert },
      { id: 'documents', label: 'Document Intel', icon: FileSearch },
      { id: 'chatbot', label: 'AI Assistant', icon: Bot },
    ],
  },
  {
    heading: 'Operations',
    items: [
      { id: 'materials', label: 'Materials', icon: Package },
      { id: 'labour', label: 'Labour', icon: HardHat },
      { id: 'reports', label: 'PDF Reports', icon: FileDown },
      { id: 'team', label: 'Profile & Roles', icon: Users },
    ],
  },
];

export default function Sidebar({
  active,
  onSelect,
  user,
  onLogout,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const initials = (user.fullName || user.email)
    .split(/[\s@]+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const content = (
    <div className="flex flex-col h-full bg-[#0B1528] text-slate-200 w-[252px] border-r border-white/10">
      {/* Brand Lockup */}
      <div className="flex items-center justify-between px-5 h-16 border-b border-white/10 shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelect('dashboard');
            onCloseMobile();
          }}
          className="flex items-center gap-3 text-left cursor-pointer"
        >
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4 text-white" />
          </div>
          <span className="text-base font-semibold tracking-tight text-white whitespace-nowrap">
            BuildIQ
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation Sections */}
      <nav className="flex-1 overflow-y-auto sidebar-scroll px-3 py-5 space-y-6">
        {NAV_GROUPS.map((group) => (
          <div key={group.heading}>
            <div className="px-3 mb-2 text-[11px] font-medium text-slate-400 tracking-wide">
              {group.heading}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = active === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelect(item.id);
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-slate-300 hover:text-white hover:bg-white/8'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Account Footer */}
      <div className="p-4 border-t border-white/10 shrink-0">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-9 h-9 rounded-lg bg-blue-500/20 border border-blue-400/25 flex items-center justify-center text-xs font-semibold text-blue-200 shrink-0">
            {initials || 'U'}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-medium text-white truncate">{user.fullName}</div>
            <div className="text-xs text-slate-400 truncate">
              {user.role === 'admin' ? 'Administrator' : 'Project Manager'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-colors cursor-pointer whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
