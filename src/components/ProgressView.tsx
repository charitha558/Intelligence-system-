// src/components/ProgressView.tsx
import { useEffect, useState, type FormEvent } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Plus, Loader2, CheckCircle2, Clock, AlertTriangle } from 'lucide-react';
import type { PhaseProgress, ProjectRecord } from '../types.ts';
import { authFetch } from '../lib/firebase.ts';
import { statusTextColor } from '../lib/format.ts';

interface ProgressViewProps {
  projects: ProjectRecord[];
  onRefreshProjects: () => Promise<void>;
}

export default function ProgressView({ projects, onRefreshProjects }: ProgressViewProps) {
  const [selectedId, setSelectedId] = useState<number>(projects[0]?.id ?? 0);
  const [phases, setPhases] = useState<PhaseProgress[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [newPhase, setNewPhase] = useState({
    phaseName: '',
    plannedPercent: 50,
    actualPercent: 0,
    status: 'Pending' as PhaseProgress['status'],
    remarks: '',
  });
  const [error, setError] = useState<string | null>(null);

  const selectedProject = projects.find((p) => p.id === selectedId) ?? projects[0];

  const loadPhases = async (projectId: number) => {
    if (!projectId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(`/api/projects/${projectId}/progress`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load phase milestones.');
      setPhases(json.phases ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch progress data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!selectedId && projects[0]) {
      setSelectedId(projects[0].id);
    } else if (selectedId) {
      void loadPhases(selectedId);
    }
  }, [selectedId, projects]);

  const handlePhaseChange = async (
    phase: PhaseProgress,
    updates: Partial<Pick<PhaseProgress, 'actualPercent' | 'plannedPercent' | 'status'>>,
  ) => {
    setSavingId(phase.id);
    setError(null);
    try {
      const nextActual = updates.actualPercent ?? phase.actualPercent;
      const derivedStatus =
        updates.status ??
        (nextActual >= 100
          ? 'Completed'
          : nextActual > 0 && nextActual < phase.plannedPercent - 15
            ? 'Delayed'
            : nextActual > 0
              ? 'In Progress'
              : 'Pending');

      const res = await authFetch(`/api/progress/${phase.id}`, {
        method: 'PUT',
        body: JSON.stringify({ ...updates, status: derivedStatus }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to update phase.');
      setPhases((prev) => prev.map((item) => (item.id === phase.id ? json.phase : item)));
      await onRefreshProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSavingId(null);
    }
  };

  const handleAddPhase = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedProject) return;
    setError(null);
    try {
      const res = await authFetch(`/api/projects/${selectedProject.id}/progress`, {
        method: 'POST',
        body: JSON.stringify(newPhase),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to add phase.');
      setShowAdd(false);
      setNewPhase({ phaseName: '', plannedPercent: 50, actualPercent: 0, status: 'Pending', remarks: '' });
      await loadPhases(selectedProject.id);
      await onRefreshProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add phase.');
    }
  };

  const completedCount = phases.filter((p) => p.status === 'Completed' || p.actualPercent >= 100).length;
  const pendingCount = phases.length - completedCount;
  const avgPlanned = phases.length
    ? Math.round(phases.reduce((s, p) => s + p.plannedPercent, 0) / phases.length)
    : selectedProject?.plannedProgress ?? 0;
  const avgActual = phases.length
    ? Math.round(phases.reduce((s, p) => s + p.actualPercent, 0) / phases.length)
    : selectedProject?.actualProgress ?? 0;

  return (
    <div className="space-y-6">
      {/* Project selector */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <label className="text-xs font-medium text-slate-600 whitespace-nowrap">
            Active Project
          </label>
          <select
            value={selectedProject?.id ?? ''}
            onChange={(e) => setSelectedId(Number(e.target.value))}
            className="flex-1 max-w-md px-3 py-2 text-sm font-medium border border-slate-200 rounded-lg bg-white text-slate-900"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.projectCode} — {p.name} ({p.actualProgress}%)
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Milestone Phase
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Summary metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/90 rounded-xl p-4">
          <div className="text-xs text-slate-500 font-medium">Planned Completion</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">{avgPlanned}%</div>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-xl p-4">
          <div className="text-xs text-slate-500 font-medium">Actual Completion</div>
          <div className="mt-2 text-2xl font-semibold text-blue-700 tabular-nums">{avgActual}%</div>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500 font-medium">Completed Phases</div>
            <div className="mt-2 text-2xl font-semibold text-emerald-700 tabular-nums">
              {completedCount}
            </div>
          </div>
          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
        </div>
        <div className="bg-white border border-slate-200/90 rounded-xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500 font-medium">Pending / Active</div>
            <div className="mt-2 text-2xl font-semibold text-amber-700 tabular-nums">
              {pendingCount}
            </div>
          </div>
          {avgActual < avgPlanned - 10 ? (
            <AlertTriangle className="w-5 h-5 text-red-600" />
          ) : (
            <Clock className="w-5 h-5 text-amber-600" />
          )}
        </div>
      </div>

      {/* Add phase form */}
      {showAdd && (
        <form
          onSubmit={handleAddPhase}
          className="bg-white border border-blue-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-12 gap-4 items-end"
        >
          <div className="sm:col-span-4">
            <label className="block text-xs font-medium text-slate-700 mb-1">Phase / Activity Name</label>
            <input
              required
              value={newPhase.phaseName}
              onChange={(e) => setNewPhase({ ...newPhase, phaseName: e.target.value })}
              placeholder="e.g. Exterior Plastering"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Planned %</label>
            <input
              type="number"
              min={0}
              max={100}
              value={newPhase.plannedPercent}
              onChange={(e) => setNewPhase({ ...newPhase, plannedPercent: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Actual %</label>
            <input
              type="number"
              min={0}
              max={100}
              value={newPhase.actualPercent}
              onChange={(e) => setNewPhase({ ...newPhase, actualPercent: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
            <select
              value={newPhase.status}
              onChange={(e) =>
                setNewPhase({ ...newPhase, status: e.target.value as PhaseProgress['status'] })
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="Pending">Pending</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Delayed">Delayed</option>
            </select>
          </div>
          <div className="sm:col-span-2 flex gap-2">
            <button
              type="submit"
              className="flex-1 py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg cursor-pointer"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="py-2 px-3 border border-slate-200 text-slate-600 text-sm rounded-lg cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Comparison Chart */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-5">
        <h3 className="text-base font-semibold text-slate-900">Phase Comparison Chart</h3>
        <p className="text-xs text-slate-500 mt-0.5 mb-5">
          {selectedProject ? `${selectedProject.projectCode} · ${selectedProject.name}` : 'Select a project'}
        </p>
        {loading ? (
          <div className="h-64 flex items-center justify-center text-slate-500 text-sm">
            <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading milestones...
          </div>
        ) : phases.length === 0 ? (
          <div className="h-48 flex items-center justify-center text-slate-500 text-sm">
            No milestone phases logged yet. Click &ldquo;Add Milestone Phase&rdquo; to track progress.
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={phases.map((p) => ({
                  phase: p.phaseName.length > 20 ? `${p.phaseName.slice(0, 20)}…` : p.phaseName,
                  Planned: p.plannedPercent,
                  Actual: p.actualPercent,
                }))}
                margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="phase" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 8, borderColor: '#E2E8F0', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Planned" fill="#93C5FD" radius={[4, 4, 0, 0]} maxBarSize={28} />
                <Bar dataKey="Actual" fill="#2563EB" radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Inline Phase Editor Table */}
      <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-base font-semibold text-slate-900">Update Activity Progress</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Adjust actual completion sliders to recalculate overall project progress automatically.
          </p>
        </div>
        <div className="divide-y divide-slate-100">
          {phases.map((phase) => (
            <div
              key={phase.id}
              className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-3">
                  <span className="font-medium text-sm text-slate-900">{phase.phaseName}</span>
                  <span className={`text-xs font-medium ${statusTextColor(phase.status)}`}>
                    {phase.status}
                  </span>
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Planned {phase.plannedPercent}% · Last updated by {phase.updatedBy || 'System'}
                </div>
              </div>

              <div className="flex items-center gap-4 shrink-0">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={phase.actualPercent}
                  disabled={savingId === phase.id}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setPhases((prev) =>
                      prev.map((p) => (p.id === phase.id ? { ...p, actualPercent: val } : p)),
                    );
                  }}
                  onMouseUp={(e) =>
                    void handlePhaseChange(phase, {
                      actualPercent: Number((e.target as HTMLInputElement).value),
                    })
                  }
                  onTouchEnd={(e) =>
                    void handlePhaseChange(phase, {
                      actualPercent: Number((e.target as HTMLInputElement).value),
                    })
                  }
                  className="w-36 accent-blue-600 cursor-pointer"
                />
                <span className="w-12 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  {phase.actualPercent}%
                </span>
                <button
                  type="button"
                  disabled={savingId === phase.id}
                  onClick={() => void handlePhaseChange(phase, { actualPercent: phase.actualPercent })}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer whitespace-nowrap"
                >
                  {savingId === phase.id ? 'Saving…' : 'Apply'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
