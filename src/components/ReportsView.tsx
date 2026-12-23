// src/components/ReportsView.tsx
import { useEffect, useState, type FormEvent } from 'react';
import { FileDown, Loader2, CheckCircle2 } from 'lucide-react';
import type { ProjectRecord, ReportRecord } from '../types.ts';
import { authFetch } from '../lib/firebase.ts';
import { formatShortDate } from '../lib/format.ts';

interface ReportsViewProps {
  projects: ProjectRecord[];
}

export default function ReportsView({ projects }: ReportsViewProps) {
  const [projectId, setProjectId] = useState<string>(projects[0]?.id ? String(projects[0].id) : '');
  const [reportTitle, setReportTitle] = useState('');
  const [generating, setGenerating] = useState(false);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadReports = async () => {
    try {
      const res = await authFetch('/api/reports');
      const json = await res.json();
      if (res.ok) setReports(json.reports ?? []);
    } catch (err) {
      console.error('Failed to fetch reports:', err);
    }
  };

  useEffect(() => {
    void loadReports();
  }, []);

  const downloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    setGenerating(true);
    setError(null);
    setNotice(null);
    try {
      const selected = projects.find((p) => String(p.id) === projectId);
      const res = await authFetch('/api/reports/generate', {
        method: 'POST',
        body: JSON.stringify({
          projectId: Number(projectId),
          reportTitle: reportTitle.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'PDF generation failed.');
      }
      const blob = await res.blob();
      downloadBlob(blob, `${selected?.projectCode || 'Project'}_Report.pdf`);
      setNotice('Executive PDF report generated and downloaded.');
      setReportTitle('');
      await loadReports();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate PDF report.');
    } finally {
      setGenerating(false);
    }
  };

  const reDownload = async (r: ReportRecord) => {
    try {
      const res = await authFetch(`/api/reports/${r.id}/download`);
      if (!res.ok) throw new Error('Failed to download report.');
      const blob = await res.blob();
      downloadBlob(blob, `Report_${r.id}.pdf`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-6 bg-white border border-slate-200/90 rounded-xl p-6 space-y-5"
        >
          <div>
            <h3 className="text-base font-semibold text-slate-900">Generate Downloadable PDF Report</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Compiles project scope, progress milestones, budget variance, inventory alerts,
              labour summary, delay evaluation, and recommendations into a formatted A4 PDF.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Select Project</label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.projectCode} — {p.name} ({p.status})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Custom Report Title (Optional)
            </label>
            <input
              value={reportTitle}
              onChange={(e) => setReportTitle(e.target.value)}
              placeholder="e.g. Monthly Executive Site Review"
              className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}
          {notice && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-700">
              {notice}
            </div>
          )}

          <button
            type="submit"
            disabled={generating || !projectId}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#0B1528] hover:bg-[#142544] text-white text-sm font-medium cursor-pointer disabled:opacity-60"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Compiling PDF Report...
              </>
            ) : (
              <>
                <FileDown className="w-4 h-4" /> Generate &amp; Download PDF
              </>
            )}
          </button>
        </form>

        <div className="lg:col-span-6 bg-white border border-slate-200/90 rounded-xl p-6 space-y-4">
          <h4 className="text-base font-semibold text-slate-900">Sections Included in Every PDF</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-slate-700">
            {[
              'Project Overview & Metadata',
              'Budget Utilization & Remaining INR',
              'Phase Milestone Progress Table',
              'Material Stock & Low-Stock Flags',
              'Workforce Allocation & Avg Wage',
              'Delay Risk Score & Drivers',
              'Corrective Recommendations',
              'Demo Dataset Disclosure',
            ].map((item) => (
              <div key={item} className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Report Archive */}
      <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-base font-semibold text-slate-900">Generated Report Archive</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-[11.5px] font-medium text-slate-500">
                <th className="py-2.5 px-5">Report Title</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3">Generated By</th>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-5 text-right">Download</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {reports.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500 text-sm">
                    No reports generated yet. Choose a project above to export your first PDF.
                  </td>
                </tr>
              ) : (
                reports.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5 font-medium text-slate-900">{r.reportTitle}</td>
                    <td className="py-3 px-3 text-xs text-slate-600">{r.reportType}</td>
                    <td className="py-3 px-3 text-xs text-slate-600">{r.generatedBy}</td>
                    <td className="py-3 px-3 text-xs text-slate-500 tabular-nums">
                      {formatShortDate(r.createdAt)}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => void reDownload(r)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                      >
                        <FileDown className="w-3.5 h-3.5" /> PDF
                      </button>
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
