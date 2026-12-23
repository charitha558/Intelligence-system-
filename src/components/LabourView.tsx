// src/components/LabourView.tsx
import { useEffect, useState, type FormEvent } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Plus, Trash2, X, Loader2 } from 'lucide-react';
import type { AttendanceRecord, ProjectRecord, WorkerRecord } from '../types.ts';
import { authFetch } from '../lib/firebase.ts';
import { formatINR, statusTextColor } from '../lib/format.ts';

interface LabourViewProps {
  projects: ProjectRecord[];
}

export default function LabourView({ projects }: LabourViewProps) {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [workers, setWorkers] = useState<WorkerRecord[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    workerCode: '',
    fullName: '',
    category: 'Mason',
    phone: '',
    dailyWage: 850,
    assignedProjectId: projects[0]?.id ? String(projects[0].id) : '',
    availabilityStatus: 'Assigned' as 'Active' | 'On Leave' | 'Assigned',
  });

  const loadData = async (targetDate = date) => {
    setLoading(true);
    try {
      const res = await authFetch(`/api/workers?date=${targetDate}`);
      const json = await res.json();
      if (res.ok) {
        setWorkers(json.workers ?? []);
        setAttendance(json.attendance ?? []);
      }
    } catch (err) {
      console.error('Failed to load labour records:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData(date);
  }, [date]);

  const attMap = new Map<number, AttendanceRecord>();
  for (const a of attendance) attMap.set(a.workerId, a);

  const presentCount = workers.filter((w) => attMap.get(w.id)?.status === 'Present').length;
  const halfDayCount = workers.filter((w) => attMap.get(w.id)?.status === 'Half Day').length;
  const absentCount = workers.filter((w) => attMap.get(w.id)?.status === 'Absent').length;
  const dailyPayroll = workers.reduce((sum, w) => {
    const st = attMap.get(w.id)?.status;
    if (st === 'Present') return sum + w.dailyWage;
    if (st === 'Half Day') return sum + w.dailyWage * 0.5;
    return sum;
  }, 0);

  const categoryCounts = new Map<string, number>();
  for (const w of workers) {
    categoryCounts.set(w.category, (categoryCounts.get(w.category) ?? 0) + 1);
  }
  const chartData = Array.from(categoryCounts.entries()).map(([category, count]) => ({
    category,
    count,
  }));

  const markAttendance = async (worker: WorkerRecord, status: 'Present' | 'Half Day' | 'Absent') => {
    try {
      const res = await authFetch('/api/attendance', {
        method: 'POST',
        body: JSON.stringify({
          workerId: worker.id,
          projectId: worker.assignedProjectId,
          attendanceDate: date,
          status,
        }),
      });
      if (res.ok) await loadData(date);
    } catch (err) {
      console.error('Attendance update failed:', err);
    }
  };

  const handleAddWorker = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await authFetch('/api/workers', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          assignedProjectId: form.assignedProjectId ? Number(form.assignedProjectId) : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to add worker.');
      setShowAdd(false);
      await loadData(date);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save worker.');
    } finally {
      setSaving(false);
    }
  };

  const removeWorker = async (id: number) => {
    try {
      const res = await authFetch(`/api/workers/${id}`, { method: 'DELETE' });
      if (res.ok) await loadData(date);
    } catch (err) {
      console.error('Remove worker failed:', err);
    }
  };

  const projectNameById = new Map(projects.map((p) => [p.id, p.projectCode]));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/90 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Total Workforce</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">{workers.length}</div>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Present Today</div>
          <div className="mt-2 text-2xl font-semibold text-emerald-700 tabular-nums">
            {presentCount}
            <span className="text-xs text-slate-500 font-normal ml-1.5">({halfDayCount} half)</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Absent</div>
          <div className="mt-2 text-2xl font-semibold text-red-700 tabular-nums">{absentCount}</div>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Est. Daily Payroll</div>
          <div className="mt-2 text-2xl font-semibold text-blue-700 font-mono tabular-nums">
            {formatINR(dailyPayroll)}
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <label className="text-xs font-medium text-slate-600">Attendance Date</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setForm({
              ...form,
              workerCode: `WRK-${String(workers.length + 11).padStart(2, '0')}`,
            });
            setShowAdd(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" /> Add Worker
        </button>
      </div>

      {/* Directory & Attendance Table */}
      <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-[11.5px] font-medium text-slate-500">
                <th className="py-2.5 px-5">Worker</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Assigned Site</th>
                <th className="py-2.5 px-3 text-right">Daily Wage</th>
                <th className="py-2.5 px-3">Status ({date})</th>
                <th className="py-2.5 px-5 text-right">Mark Attendance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin inline mr-2" /> Loading workforce...
                  </td>
                </tr>
              ) : (
                workers.map((w) => {
                  const currentStatus = attMap.get(w.id)?.status ?? 'Unmarked';
                  return (
                    <tr key={w.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-5">
                        <div className="font-medium text-slate-900">{w.fullName}</div>
                        <div className="text-xs text-slate-500 font-mono">
                          {w.workerCode}
                          {w.phone ? ` · ${w.phone}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-700 whitespace-nowrap">{w.category}</td>
                      <td className="py-3 px-3 text-xs text-slate-600 font-mono whitespace-nowrap">
                        {w.assignedProjectId ? projectNameById.get(w.assignedProjectId) ?? 'Site' : 'Unassigned'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        {formatINR(w.dailyWage)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`text-xs font-medium ${statusTextColor(currentStatus)}`}>
                          {currentStatus}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {(['Present', 'Half Day', 'Absent'] as const).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => void markAttendance(w, st)}
                              className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors cursor-pointer ${
                                currentStatus === st
                                  ? st === 'Present'
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : st === 'Half Day'
                                      ? 'bg-amber-500 text-white border-amber-500'
                                      : 'bg-red-600 text-white border-red-600'
                                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              {st === 'Half Day' ? 'Half' : st}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => void removeWorker(w.id)}
                            title="Remove worker"
                            className="p-1.5 rounded-md text-slate-400 hover:text-red-700 hover:bg-red-50 ml-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Category Distribution Chart */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-5">
        <h3 className="text-base font-semibold text-slate-900 mb-4">Workforce Distribution by Trade</h3>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ borderRadius: 8, borderColor: '#E2E8F0', fontSize: 12 }} />
              <Bar dataKey="count" name="Workers" fill="#0F172A" radius={[4, 4, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Add Worker Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]">
          <div className="bg-white rounded-xl border border-slate-200 max-w-lg w-full shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h3 className="text-base font-semibold text-slate-900">Register Construction Worker</h3>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="p-1.5 rounded-md text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddWorker} className="p-6 space-y-4">
              {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {error}
                </div>
              )}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Worker ID</label>
                  <input
                    required
                    value={form.workerCode}
                    onChange={(e) => setForm({ ...form, workerCode: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                  <input
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Trade Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Mason">Mason</option>
                    <option value="Bar Bender">Bar Bender</option>
                    <option value="Carpenter">Carpenter</option>
                    <option value="Electrician">Electrician</option>
                    <option value="Plumber">Plumber</option>
                    <option value="Operator">Operator</option>
                    <option value="Helper">Helper</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Daily Wage (₹)</label>
                  <input
                    type="number"
                    min={100}
                    required
                    value={form.dailyWage}
                    onChange={(e) => setForm({ ...form, dailyWage: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                  <input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Assigned Site</label>
                  <select
                    value={form.assignedProjectId}
                    onChange={(e) => setForm({ ...form, assignedProjectId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">Unassigned</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.projectCode} — {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving…' : 'Save Worker'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
