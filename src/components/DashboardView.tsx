// src/components/DashboardView.tsx
import { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import {
  ArrowUpRight,
  AlertTriangle,
  CheckCircle2,
  Clock,
  IndianRupee,
  FolderKanban,
  FileDown,
  ScanSearch,
} from 'lucide-react';
import type { DashboardPayload, ModuleId } from '../types.ts';
import { formatINRCompact, formatShortDate, statusTextColor } from '../lib/format.ts';

interface DashboardViewProps {
  data: DashboardPayload | null;
  loading: boolean;
  onNavigate: (module: ModuleId) => void;
}

export default function DashboardView({ data, loading, onNavigate }: DashboardViewProps) {
  const [bannerFailed, setBannerFailed] = useState(false);

  if (loading || !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-36 bg-slate-200/70 rounded-xl" />
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-24 bg-slate-200/70 rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-80 bg-slate-200/70 rounded-xl" />
          <div className="h-80 bg-slate-200/70 rounded-xl" />
        </div>
      </div>
    );
  }

  const { stats } = data;
  const kpis = [
    { label: 'Total Projects', value: String(stats.totalProjects), sub: 'Active & archived', icon: FolderKanban, accent: 'text-blue-700' },
    { label: 'Ongoing Projects', value: String(stats.ongoingProjects), sub: 'On site execution', icon: Clock, accent: 'text-sky-700' },
    { label: 'Completed', value: String(stats.completedProjects), sub: 'Delivered sites', icon: CheckCircle2, accent: 'text-emerald-700' },
    { label: 'Delayed Projects', value: String(stats.delayedProjects), sub: 'Needs attention', icon: AlertTriangle, accent: 'text-red-700' },
    { label: 'Total Budget', value: formatINRCompact(stats.totalBudget), sub: `Spent ${formatINRCompact(stats.spentBudget)}`, icon: IndianRupee, accent: 'text-slate-900' },
    { label: 'Budget Utilization', value: `${stats.budgetUtilization}%`, sub: 'Portfolio burn rate', icon: IndianRupee, accent: 'text-blue-700' },
  ];

  const budgetChartData = data.budgetByType.map((b) => ({
    type: b.type,
    Allocated: Math.round((b.allocated / 1e5) * 10) / 10,
    Utilized: Math.round((b.utilized / 1e5) * 10) / 10,
  }));

  return (
    <div className="space-y-6">
      {/* Executive Portfolio Banner */}
      <div className="relative rounded-xl overflow-hidden bg-[#0B1528] text-white min-h-[156px] flex flex-col sm:flex-row sm:items-end justify-between p-6 sm:p-7 gap-4">
        {!bannerFailed && (
          <img
            src="/src/assets/images/hero_construction_site_1798015619612.jpg"
            alt="Construction portfolio skyline"
            referrerPolicy="no-referrer"
            onError={() => setBannerFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-40"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#081122]/95 via-[#0B1528]/80 to-[#0B1528]/45" />

        <div className="relative z-10 max-w-2xl">
          <p className="text-xs font-medium text-sky-300">
            Executive Portfolio Overview{stats.hasDemoData ? ' · Includes Sample Demo Data' : ''}
          </p>
          <h2 className="mt-1.5 text-2xl sm:text-[26px] font-semibold tracking-tight text-white">
            Construction Operations at a Glance
          </h2>
          <p className="mt-1.5 text-sm text-slate-200/90">
            {stats.ongoingProjects} sites actively progressing · {stats.lowStockCount} materials
            below reorder threshold · {stats.activeWorkers} workers active today
          </p>
        </div>

        <div className="relative z-10 flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('vision')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
          >
            <ScanSearch className="w-3.5 h-3.5" />
            Analyze Site Photo
          </button>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            Export PDF Report
          </button>
        </div>
      </div>

      {/* KPI Statistic Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="bg-white border border-slate-200/90 rounded-xl p-4 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">{item.label}</span>
                <Icon className={`w-4 h-4 shrink-0 ${item.accent}`} />
              </div>
              <div className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
                {item.value}
              </div>
              <div className="mt-1 text-[11.5px] text-slate-500 tabular-nums truncate">
                {item.sub}
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200/90 rounded-xl p-5">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Planned vs. Actual Progress
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Recent portfolio completion percentages · Sample demo records
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('progress')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap cursor-pointer"
            >
              Open Monitor <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-[268px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.progressComparison} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} unit="%" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="planned" name="Planned %" fill="#93C5FD" radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Bar dataKey="actual" name="Actual %" fill="#2563EB" radius={[4, 4, 0, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl p-5 flex flex-col">
          <div className="mb-4">
            <h3 className="text-base font-semibold text-slate-900">Status Distribution</h3>
            <p className="text-xs text-slate-500 mt-0.5">All {stats.totalProjects} tracked projects</p>
          </div>
          <div className="h-[220px] w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.statusDistribution}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={56}
                  outerRadius={84}
                  paddingAngle={3}
                >
                  {data.statusDistribution.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100">
            {data.statusDistribution.map((s) => (
              <div key={s.name} className="text-center">
                <div className="text-lg font-semibold tabular-nums text-slate-900">{s.value}</div>
                <div className="text-xs font-medium" style={{ color: s.color }}>
                  {s.name}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Budget Analytics + Notifications */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200/90 rounded-xl p-5">
          <div className="mb-5">
            <h3 className="text-base font-semibold text-slate-900">
              Budget Analytics by Building Type
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Allocated vs. utilized spend in ₹ Lakhs · Demo data
            </p>
          </div>
          <div className="h-[248px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={budgetChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="type" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} unit="L" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Allocated" fill="#0F172A" radius={[4, 4, 0, 0]} maxBarSize={28} />
                <Bar dataKey="Utilized" fill="#0EA5E9" radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl p-5 flex flex-col">
          <div className="mb-4">
            <h3 className="text-base font-semibold text-slate-900">Site Alerts &amp; Notices</h3>
            <p className="text-xs text-slate-500 mt-0.5">Generated from live inventory &amp; schedule data</p>
          </div>
          <div className="divide-y divide-slate-100 flex-1 overflow-y-auto max-h-[248px]">
            {data.notifications.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">No active alerts right now.</p>
            ) : (
              data.notifications.map((n) => (
                <div key={n.id} className="py-3 first:pt-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-900 truncate">{n.title}</span>
                    <span
                      className={`text-[11px] font-medium shrink-0 ${
                        n.severity === 'critical'
                          ? 'text-red-700'
                          : n.severity === 'warning'
                            ? 'text-amber-700'
                            : 'text-blue-700'
                      }`}
                    >
                      {n.severity === 'critical'
                        ? 'Action'
                        : n.severity === 'warning'
                          ? 'Warning'
                          : 'Update'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">{n.detail}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recent Projects & Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200/90 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Recent Projects</h3>
              <p className="text-xs text-slate-500 mt-0.5">Latest updated construction sites</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap cursor-pointer"
            >
              View all {stats.totalProjects}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-100 text-[11.5px] font-medium text-slate-500">
                  <th className="py-2.5 px-5">Project</th>
                  <th className="py-2.5 px-3">Manager</th>
                  <th className="py-2.5 px-3 text-right">Budget</th>
                  <th className="py-2.5 px-3 text-right">Progress</th>
                  <th className="py-2.5 px-5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {data.recentProjects.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-5">
                      <div className="font-medium text-slate-900 truncate max-w-[220px]">{p.name}</div>
                      <div className="text-xs text-slate-500 font-mono">
                        {p.projectCode} · {p.location}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-600 text-xs whitespace-nowrap">{p.managerName}</td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-slate-800 tabular-nums whitespace-nowrap">
                      {formatINRCompact(p.totalBudget)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-slate-800 tabular-nums whitespace-nowrap">
                      {p.actualProgress}%
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <span className={`text-xs font-medium ${statusTextColor(p.status)}`}>
                        {p.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl p-5">
          <h3 className="text-base font-semibold text-slate-900">Recent Activities</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">Latest evaluations, uploads &amp; updates</p>
          <div className="divide-y divide-slate-100">
            {data.activities.map((a) => (
              <div key={a.id} className="py-3 first:pt-0 last:pb-0">
                <div className="text-xs text-blue-700 font-medium">{a.category}</div>
                <div className="text-sm text-slate-800 mt-0.5 leading-snug">{a.title}</div>
                <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                  {formatShortDate(a.timestamp)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
