// src/components/DelayPredictionView.tsx
import { useEffect, useState, type FormEvent } from 'react';
import { ClockAlert, Loader2, ShieldAlert, CheckCircle2, Info } from 'lucide-react';
import type { DelayPredictionRecord, ProjectRecord } from '../types.ts';
import { authFetch } from '../lib/firebase.ts';
import { formatShortDate, statusTextColor } from '../lib/format.ts';

interface DelayPredictionViewProps {
  projects: ProjectRecord[];
}

export default function DelayPredictionView({ projects }: DelayPredictionViewProps) {
  const [projectId, setProjectId] = useState<string>(projects[0]?.id ? String(projects[0].id) : '');
  const [projectName, setProjectName] = useState(projects[0]?.name ?? 'Custom Project');
  const [plannedDurationDays, setPlannedDurationDays] = useState(420);
  const [elapsedDays, setElapsedDays] = useState(260);
  const [currentProgress, setCurrentProgress] = useState(48);
  const [labourAvailability, setLabourAvailability] = useState(72);
  const [materialAvailability, setMaterialAvailability] = useState(64);
  const [weatherCondition, setWeatherCondition] = useState<'Clear' | 'Rainy' | 'Extreme Heat' | 'Monsoon'>('Rainy');
  const [complexity, setComplexity] = useState<'Low' | 'Medium' | 'High'>('High');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [latest, setLatest] = useState<DelayPredictionRecord | null>(null);
  const [history, setHistory] = useState<DelayPredictionRecord[]>([]);

  const loadHistory = async () => {
    try {
      const res = await authFetch('/api/ai/delay-predictions');
      const json = await res.json();
      if (res.ok) {
        const list = (json.predictions ?? []) as DelayPredictionRecord[];
        setHistory(list);
        if (!latest && list.length > 0) setLatest(list[0]);
      }
    } catch (err) {
      console.error('Failed to fetch delay predictions:', err);
    }
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  const handleSelectProject = (idStr: string) => {
    setProjectId(idStr);
    const p = projects.find((x) => String(x.id) === idStr);
    if (p) {
      setProjectName(p.name);
      setCurrentProgress(p.actualProgress);
    }
  };

  const handleEvaluate = async (e: FormEvent) => {
    e.preventDefault();
    setRunning(true);
    setError(null);
    try {
      const res = await authFetch('/api/ai/delay-prediction', {
        method: 'POST',
        body: JSON.stringify({
          projectId: projectId ? Number(projectId) : null,
          projectName,
          plannedDurationDays,
          elapsedDays,
          currentProgress,
          labourAvailability,
          materialAvailability,
          weatherCondition,
          complexity,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Evaluation failed.');
      setLatest(json.prediction);
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to evaluate delay risk.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/70 text-xs text-blue-900 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
        <span>
          <strong>Transparent Demo Model:</strong> No historical training dataset is attached in
          this academic workspace, so risk scores are computed using an explainable rule-based demo
          formula (clearly labeled as a demo prediction, not a validated ML model).
        </span>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleEvaluate}
          className="xl:col-span-6 bg-white border border-slate-200/90 rounded-xl p-6 space-y-5"
        >
          <div>
            <h3 className="text-base font-semibold text-slate-900">Evaluate Schedule Delay Risk</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Adjust schedule pace, resource availability, weather, and complexity factors.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Select Project</label>
              <select
                value={projectId}
                onChange={(e) => handleSelectProject(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Custom Scenario</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.projectCode} — {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Scenario Name</label>
              <input
                required
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Planned Duration (Days)
              </label>
              <input
                type="number"
                min={10}
                value={plannedDurationDays}
                onChange={(e) => setPlannedDurationDays(Math.max(10, Number(e.target.value)))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Elapsed Days So Far
              </label>
              <input
                type="number"
                min={0}
                value={elapsedDays}
                onChange={(e) => setElapsedDays(Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700">Current Progress</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">{currentProgress}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={currentProgress}
                onChange={(e) => setCurrentProgress(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700">Labour Availability</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">{labourAvailability}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={labourAvailability}
                onChange={(e) => setLabourAvailability(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700">Material Availability</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">{materialAvailability}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={materialAvailability}
                onChange={(e) => setMaterialAvailability(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Weather Condition</label>
              <select
                value={weatherCondition}
                onChange={(e) =>
                  setWeatherCondition(e.target.value as 'Clear' | 'Rainy' | 'Extreme Heat' | 'Monsoon')
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="Clear">Clear</option>
                <option value="Rainy">Rainy</option>
                <option value="Extreme Heat">Extreme Heat</option>
                <option value="Monsoon">Monsoon</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Project Complexity</label>
              <select
                value={complexity}
                onChange={(e) => setComplexity(e.target.value as 'Low' | 'Medium' | 'High')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </select>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={running}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium cursor-pointer disabled:opacity-60"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <ClockAlert className="w-4 h-4" />}
            Run Delay Risk Check
          </button>
        </form>

        {/* Output Panel */}
        <div className="xl:col-span-6 space-y-5">
          {latest ? (
            <div className="bg-white border border-slate-200/90 rounded-xl p-6 space-y-5">
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <div className="text-xs font-medium text-slate-500">
                    Demo Prediction Result · {latest.projectName}
                  </div>
                  <div
                    className={`mt-1 text-3xl font-semibold tracking-tight ${statusTextColor(
                      latest.riskLevel,
                    )}`}
                  >
                    {latest.riskLevel} Delay Risk
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-500">Risk Index</div>
                  <div className="text-3xl font-mono font-semibold text-slate-900 tabular-nums">
                    {latest.riskScore}
                    <span className="text-sm text-slate-400 font-normal">/100</span>
                  </div>
                </div>
              </div>

              <div>
                <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      latest.riskLevel === 'High'
                        ? 'bg-red-600'
                        : latest.riskLevel === 'Medium'
                          ? 'bg-amber-500'
                          : 'bg-emerald-600'
                    }`}
                    style={{ width: `${latest.riskScore}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 mb-2">
                  <ShieldAlert className="w-4 h-4 text-amber-600" /> Identified Delay Factors
                </div>
                <ul className="space-y-1.5 text-sm text-slate-700">
                  {latest.factors.map((f, i) => (
                    <li key={i}>· {f}</li>
                  ))}
                </ul>
              </div>

              <div className="pt-2 border-t border-slate-100">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 mb-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Suggested Corrective Actions
                </div>
                <ul className="space-y-1.5 text-sm text-slate-700">
                  {latest.recommendations.map((r, i) => (
                    <li key={i}>· {r}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200/90 rounded-xl p-10 text-center text-sm text-slate-500">
              Run your first delay evaluation to inspect risk factors and mitigation actions.
            </div>
          )}

          {/* History Table */}
          <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 text-sm font-semibold text-slate-900">
              Recent Evaluations
            </div>
            <div className="divide-y divide-slate-100">
              {history.slice(0, 6).map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => setLatest(h)}
                  className="w-full px-5 py-3 flex items-center justify-between hover:bg-slate-50 text-left cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-medium text-slate-900">{h.projectName}</div>
                    <div className="text-xs text-slate-500 font-mono">
                      {h.weatherCondition} · {h.complexity} complexity · {formatShortDate(h.createdAt)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={`text-xs font-semibold ${statusTextColor(h.riskLevel)}`}>
                      {h.riskLevel} Risk
                    </div>
                    <div className="text-xs font-mono text-slate-500 tabular-nums">{h.riskScore}/100</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
