// src/components/MaterialsView.tsx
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
import { Plus, Minus, Trash2, AlertTriangle, X, Loader2 } from 'lucide-react';
import type { MaterialRecord, MaterialTransaction, ProjectRecord } from '../types.ts';
import { authFetch } from '../lib/firebase.ts';
import { formatINR, formatINRCompact } from '../lib/format.ts';

interface MaterialsViewProps {
  projects: ProjectRecord[];
}

export default function MaterialsView({ projects }: MaterialsViewProps) {
  const [materials, setMaterials] = useState<MaterialRecord[]>([]);
  const [transactions, setTransactions] = useState<MaterialTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: 'Cement',
    category: 'Binding',
    unit: 'Bags',
    availableQuantity: 250,
    usedQuantity: 0,
    reorderLevel: 100,
    unitPrice: 395,
    supplier: '',
    projectId: projects[0]?.id ? String(projects[0].id) : '',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/materials');
      const json = await res.json();
      if (res.ok) {
        setMaterials(json.materials ?? []);
        setTransactions(json.transactions ?? []);
      }
    } catch (err) {
      console.error('Failed to load materials:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const lowStock = materials.filter((m) => m.availableQuantity <= m.reorderLevel);
  const totalValue = materials.reduce((s, m) => s + m.availableQuantity * m.unitPrice, 0);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await authFetch('/api/materials', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          projectId: form.projectId ? Number(form.projectId) : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to add material.');
      setShowAdd(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save material.');
    } finally {
      setSaving(false);
    }
  };

  const adjustStock = async (m: MaterialRecord, delta: number) => {
    const nextAvail = Math.max(0, m.availableQuantity + delta);
    const nextUsed = delta < 0 ? m.usedQuantity + Math.abs(delta) : m.usedQuantity;
    try {
      const res = await authFetch(`/api/materials/${m.id}`, {
        method: 'PUT',
        body: JSON.stringify({ availableQuantity: nextAvail, usedQuantity: nextUsed }),
      });
      if (res.ok) await loadData();
    } catch (err) {
      console.error('Adjust stock failed:', err);
    }
  };

  const removeMaterial = async (id: number) => {
    try {
      const res = await authFetch(`/api/materials/${id}`, { method: 'DELETE' });
      if (res.ok) await loadData();
    } catch (err) {
      console.error('Delete material failed:', err);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/90 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Tracked Materials</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">{materials.length}</div>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Low-Stock Alerts</div>
          <div className="mt-2 text-2xl font-semibold text-amber-700 tabular-nums">{lowStock.length}</div>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Stock Valuation</div>
          <div className="mt-2 text-2xl font-semibold text-blue-700 tabular-nums">
            {formatINRCompact(totalValue)}
          </div>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">Recent Movements</div>
            <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
              {transactions.length}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> Add Material
          </button>
        </div>
      </div>

      {lowStock.length > 0 && (
        <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 flex items-start gap-3 text-sm text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Low-stock notice:</span>{' '}
            {lowStock
              .map((m) => `${m.name} (${m.availableQuantity} ${m.unit} left)`)
              .join(' · ')}
          </div>
        </div>
      )}

      {/* Inventory Table */}
      <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">Material Inventory Ledger</h3>
          <span className="text-xs text-slate-500">Cement · Steel · Sand · Bricks · Gravel · Paint · Tiles</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-[11.5px] font-medium text-slate-500">
                <th className="py-2.5 px-5">Material</th>
                <th className="py-2.5 px-3 text-right">Available</th>
                <th className="py-2.5 px-3 text-right">Used</th>
                <th className="py-2.5 px-3 text-right">Reorder At</th>
                <th className="py-2.5 px-3 text-right">Unit Price</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-5 text-right">Adjust Stock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin inline mr-2" /> Loading inventory...
                  </td>
                </tr>
              ) : (
                materials.map((m) => {
                  const isLow = m.availableQuantity <= m.reorderLevel;
                  const step = m.availableQuantity >= 1000 ? 500 : m.availableQuantity >= 100 ? 50 : 5;
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-5">
                        <div className="font-medium text-slate-900">{m.name}</div>
                        <div className="text-xs text-slate-500">
                          {m.category}
                          {m.supplier ? ` · ${m.supplier}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {m.availableQuantity.toLocaleString('en-IN')} {m.unit}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {m.usedQuantity.toLocaleString('en-IN')} {m.unit}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {m.reorderLevel.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {formatINR(m.unitPrice)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`text-xs font-medium ${isLow ? 'text-amber-700' : 'text-emerald-700'}`}
                        >
                          {isLow ? 'Low Stock' : 'Healthy'}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void adjustStock(m, -step)}
                            title={`Consume ${step}`}
                            className="p-1.5 rounded-md border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void adjustStock(m, step)}
                            title={`Restock ${step}`}
                            className="p-1.5 rounded-md border border-slate-200 hover:bg-blue-50 text-blue-700 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void removeMaterial(m.id)}
                            title="Delete material"
                            className="p-1.5 rounded-md text-slate-400 hover:text-red-700 hover:bg-red-50 cursor-pointer"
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

      {/* Expense Chart */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-5">
        <h3 className="text-base font-semibold text-slate-900 mb-4">Material Expenses Overview (₹ Lakhs)</h3>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={materials.map((m) => ({
                name: m.name,
                AvailableValue: Math.round(((m.availableQuantity * m.unitPrice) / 1e5) * 100) / 100,
                UsedValue: Math.round(((m.usedQuantity * m.unitPrice) / 1e5) * 100) / 100,
              }))}
              margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
              <YAxis unit="L" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ borderRadius: 8, borderColor: '#E2E8F0', fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="AvailableValue" name="On-Hand Value" fill="#2563EB" radius={[4, 4, 0, 0]} maxBarSize={28} />
              <Bar dataKey="UsedValue" name="Consumed Value" fill="#94A3B8" radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Add Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]">
          <div className="bg-white rounded-xl border border-slate-200 max-w-lg w-full shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h3 className="text-base font-semibold text-slate-900">Add Construction Material</h3>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="p-1.5 rounded-md text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAdd} className="p-6 space-y-4">
              {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {error}
                </div>
              )}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Material Name</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                  <input
                    required
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Unit</label>
                  <input
                    required
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Unit Price (₹)</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={form.unitPrice}
                    onChange={(e) => setForm({ ...form, unitPrice: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Available Qty</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={form.availableQuantity}
                    onChange={(e) => setForm({ ...form, availableQuantity: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Reorder Level</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={form.reorderLevel}
                    onChange={(e) => setForm({ ...form, reorderLevel: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Supplier</label>
                <input
                  value={form.supplier}
                  onChange={(e) => setForm({ ...form, supplier: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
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
                  {saving ? 'Saving…' : 'Add Material'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
