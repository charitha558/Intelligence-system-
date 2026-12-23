// src/components/CostEstimationView.tsx
import { useEffect, useState, type FormEvent } from 'react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend } from 'recharts';
import { Calculator, Loader2, Save } from 'lucide-react';
import type { CostEstimationRecord, ProjectRecord } from '../types.ts';
import { authFetch } from '../lib/firebase.ts';
import { formatINR, formatINRCompact, formatShortDate } from '../lib/format.ts';

interface CostEstimationViewProps {
  projects: ProjectRecord[];
}

export default function CostEstimationView({ projects }: CostEstimationViewProps) {
  const [title, setTitle] = useState('Commercial Block Estimate');
  const [projectId, setProjectId] = useState<string>(projects[0]?.id ? String(projects[0].id) : '');
  const [areaSqft, setAreaSqft] = useState(4000);
  const [floors, setFloors] = useState(2);
  const [constructionType, setConstructionType] = useState<'Standard' | 'Premium' | 'Luxury' | 'Commercial'>('Standard');
  const [cementQty, setCementQty] = useState(3200);
  const [steelQty, setSteelQty] = useState(28);
  const [sandQty, setSandQty] = useState(11000);
  const [cementRate, setCementRate] = useState(395);
  const [steelRate, setSteelRate] = useState(64500);
  const [sandRate, setSandRate] = useState(58);
  const [labourCost, setLabourCost] = useState(2400000);
  const [otherExpensesPercent, setOtherExpensesPercent] = useState(12);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [history, setHistory] = useState<CostEstimationRecord[]>([]);

  // Live deterministic calculations straight from user inputs
  const cementCost = Math.round(cementQty * cementRate);
  const steelCost = Math.round(steelQty * steelRate);
  const sandCost = Math.round(sandQty * sandRate);
  const subtotal = cementCost + steelCost + sandCost + Math.round(labourCost);
  const otherExpenses = Math.round(subtotal * (otherExpensesPercent / 100));
  const totalEstimatedCost = subtotal + otherExpenses;
  const totalBuiltUpArea = Math.max(1, areaSqft * floors);
  const costPerSqft = Math.round(totalEstimatedCost / totalBuiltUpArea);

  const chartData = [
    { name: 'Steel', value: steelCost, color: '#0F172A' },
    { name: 'Labour', value: Math.round(labourCost), color: '#2563EB' },
    { name: 'Cement', value: cementCost, color: '#0EA5E9' },
    { name: 'Sand', value: sandCost, color: '#64748B' },
    { name: 'Other Expenses', value: otherExpenses, color: '#94A3B8' },
  ];

  const loadHistory = async () => {
    try {
      const res = await authFetch('/api/ai/cost-estimations');
      const json = await res.json();
      if (res.ok) setHistory(json.estimations ?? []);
    } catch (err) {
      console.error('Failed to load estimates:', err);
    }
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedNotice(null);
    try {
      const res = await authFetch('/api/ai/cost-estimation', {
        method: 'POST',
        body: JSON.stringify({
          estimationTitle: title,
          projectId: projectId ? Number(projectId) : null,
          areaSqft,
          floors,
          constructionType,
          cementQty,
          steelQty,
          sandQty,
          cementRate,
          steelRate,
          sandRate,
          labourCost,
          otherExpensesPercent,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save estimate.');
      setSavedNotice('Estimate calculated and saved to PostgreSQL.');
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save estimate.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Form */}
        <form
          onSubmit={handleSave}
          className="xl:col-span-7 bg-white border border-slate-200/90 rounded-xl p-6 space-y-5"
        >
          <div>
            <h3 className="text-base font-semibold text-slate-900">Construction Cost Estimator</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Calculations update live from your entered quantities, unit rates, labour, and
              contingency percentage.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Estimate Title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Link Project</label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Standalone Estimate</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.projectCode} — {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Floor Area (sq.ft)
              </label>
              <input
                type="number"
                min={100}
                value={areaSqft}
                onChange={(e) => setAreaSqft(Math.max(100, Number(e.target.value)))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Floors</label>
              <input
                type="number"
                min={1}
                max={100}
                value={floors}
                onChange={(e) => setFloors(Math.max(1, Number(e.target.value)))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Grade</label>
              <select
                value={constructionType}
                onChange={(e) =>
                  setConstructionType(e.target.value as 'Standard' | 'Premium' | 'Luxury' | 'Commercial')
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="Standard">Standard</option>
                <option value="Premium">Premium</option>
                <option value="Luxury">Luxury</option>
                <option value="Commercial">Commercial</option>
              </select>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-3">
            <div className="text-xs font-semibold text-slate-700">Material Quantities &amp; Unit Rates (INR)</div>
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-slate-600 mb-1">Cement (Bags)</label>
                <input
                  type="number"
                  min={0}
                  value={cementQty}
                  onChange={(e) => setCementQty(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Rate / Bag (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={cementRate}
                  onChange={(e) => setCementRate(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex flex-col justify-end pb-2 text-right font-mono font-semibold text-slate-900 tabular-nums">
                {formatINR(cementCost)}
              </div>

              <div>
                <label className="block text-slate-600 mb-1">Steel (Tons)</label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={steelQty}
                  onChange={(e) => setSteelQty(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Rate / Ton (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={steelRate}
                  onChange={(e) => setSteelRate(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex flex-col justify-end pb-2 text-right font-mono font-semibold text-slate-900 tabular-nums">
                {formatINR(steelCost)}
              </div>

              <div>
                <label className="block text-slate-600 mb-1">Sand (Cu.Ft)</label>
                <input
                  type="number"
                  min={0}
                  value={sandQty}
                  onChange={(e) => setSandQty(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Rate / Cu.Ft (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={sandRate}
                  onChange={(e) => setSandRate(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex flex-col justify-end pb-2 text-right font-mono font-semibold text-slate-900 tabular-nums">
                {formatINR(sandCost)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Total Labour Cost (₹)
              </label>
              <input
                type="number"
                min={0}
                value={labourCost}
                onChange={(e) => setLabourCost(Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Other Expenses / Contingency (%)
              </label>
              <input
                type="number"
                min={0}
                max={60}
                value={otherExpensesPercent}
                onChange={(e) => setOtherExpensesPercent(Math.min(60, Math.max(0, Number(e.target.value))))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}
          {savedNotice && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-700">
              {savedNotice}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium cursor-pointer disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save Estimate Record
          </button>
        </form>

        {/* Live Breakdown & Chart */}
        <div className="xl:col-span-5 space-y-5">
          <div className="bg-[#0B1528] text-white rounded-xl p-6">
            <div className="flex items-center gap-2 text-xs text-sky-300 font-medium">
              <Calculator className="w-4 h-4" /> Total Estimated Budget
            </div>
            <div className="mt-2 text-3xl sm:text-4xl font-semibold tabular-nums font-mono tracking-tight">
              {formatINR(totalEstimatedCost)}
            </div>
            <div className="mt-2 text-xs text-slate-300 font-mono tabular-nums">
              {formatINRCompact(totalEstimatedCost)} · {formatINR(costPerSqft)} / sq.ft across{' '}
              {totalBuiltUpArea.toLocaleString('en-IN')} sq.ft
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-xl p-5">
            <h4 className="text-sm font-semibold text-slate-900 mb-3">Cost Distribution</h4>
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={chartData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={56}
                    outerRadius={88}
                    paddingAngle={2}
                  >
                    {chartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: unknown) => formatINR(Number(val))}
                    contentStyle={{ borderRadius: 8, borderColor: '#E2E8F0', fontSize: 12 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="divide-y divide-slate-100 mt-3 text-sm">
              {chartData.map((c) => {
                const pct = totalEstimatedCost > 0 ? ((c.value / totalEstimatedCost) * 100).toFixed(1) : '0.0';
                return (
                  <div key={c.name} className="py-2 flex items-center justify-between">
                    <span className="text-slate-600">{c.name}</span>
                    <span className="font-mono text-slate-900 tabular-nums text-xs">
                      {formatINR(c.value)} ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Saved Estimates Table */}
      <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-base font-semibold text-slate-900">Saved Cost Estimations</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-[11.5px] font-medium text-slate-500">
                <th className="py-2.5 px-5">Title</th>
                <th className="py-2.5 px-3">Specs</th>
                <th className="py-2.5 px-3 text-right">Material Cost</th>
                <th className="py-2.5 px-3 text-right">Labour</th>
                <th className="py-2.5 px-3 text-right">Total Budget</th>
                <th className="py-2.5 px-5 text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {history.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 text-sm">
                    No estimates saved yet.
                  </td>
                </tr>
              ) : (
                history.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5 font-medium text-slate-900">{h.estimationTitle}</td>
                    <td className="py-3 px-3 text-xs text-slate-600">
                      {h.constructionType} · {h.areaSqft.toLocaleString('en-IN')} sq.ft · {h.floors}F
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">
                      {formatINRCompact(h.cementCost + h.steelCost + h.sandCost)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">
                      {formatINRCompact(h.labourCost)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {formatINR(h.totalEstimatedCost)}
                    </td>
                    <td className="py-3 px-5 text-right text-xs text-slate-500 tabular-nums">
                      {formatShortDate(h.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
