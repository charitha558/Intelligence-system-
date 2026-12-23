// src/components/DocumentsView.tsx
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { FileUp, FileText, Search, Loader2, Send } from 'lucide-react';
import type { DocumentRecord, ProjectRecord } from '../types.ts';
import { authFetch } from '../lib/firebase.ts';
import { formatBytes, formatShortDate } from '../lib/format.ts';

interface DocumentsViewProps {
  projects: ProjectRecord[];
}

export default function DocumentsView({ projects }: DocumentsViewProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [selected, setSelected] = useState<DocumentRecord | null>(null);
  const [docType, setDocType] = useState('Report');
  const [projectId, setProjectId] = useState<string>(projects[0]?.id ? String(projects[0].id) : '');
  const [uploading, setUploading] = useState(false);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [qaHistory, setQaHistory] = useState<
    Array<{ q: string; a: string; mode: string; chunks: number[] }>
  >([]);
  const [error, setError] = useState<string | null>(null);

  const loadDocs = async () => {
    try {
      const res = await authFetch('/api/documents');
      const json = await res.json();
      if (res.ok) {
        const list = (json.documents ?? []) as DocumentRecord[];
        setDocs(list);
        if (!selected && list.length > 0) setSelected(list[0]);
      }
    } catch (err) {
      console.error('Failed to load docs:', err);
    }
  };

  useEffect(() => {
    void loadDocs();
  }, []);

  const handleUpload = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('docType', docType);
      if (projectId) fd.append('projectId', projectId);
      const res = await authFetch('/api/documents/upload', {
        method: 'POST',
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Document upload failed.');
      setSelected(json.document);
      setQaHistory([]);
      await loadDocs();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload document.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleAsk = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected || !question.trim()) return;
    setAsking(true);
    setError(null);
    const q = question.trim();
    try {
      const res = await authFetch('/api/documents/analyze', {
        method: 'POST',
        body: JSON.stringify({ documentId: selected.id, question: q }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Query failed.');
      setQaHistory((prev) => [
        { q, a: json.answer, mode: json.mode, chunks: json.matchedChunks ?? [] },
        ...prev,
      ]);
      setQuestion('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to answer question.');
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Upload + Library */}
      <div className="xl:col-span-4 space-y-5">
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Upload Construction Document</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Extracts text, splits into searchable chunks, builds embeddings, and summarizes with
              Gemini.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Document Type</label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="Report">Report</option>
                <option value="Bill">Bill / Invoice</option>
                <option value="Contract">Contract</option>
                <option value="Inspection">Inspection</option>
                <option value="Spec">Drawing Spec</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Project</label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="">General</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.projectCode}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div
            onClick={() => !uploading && inputRef.current?.click()}
            className="border-2 border-dashed border-slate-200 hover:border-blue-400 rounded-xl p-6 text-center cursor-pointer bg-slate-50/60 transition-colors"
          >
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf,text/plain,.pdf,.txt"
              className="hidden"
              onChange={(e) => void handleUpload(e.target.files?.[0] ?? null)}
            />
            {uploading ? (
              <div className="flex flex-col items-center gap-2 text-sm text-blue-700">
                <Loader2 className="w-6 h-6 animate-spin" />
                Indexing document &amp; generating summary...
              </div>
            ) : (
              <>
                <FileUp className="w-6 h-6 text-blue-600 mx-auto mb-2" />
                <div className="text-sm font-medium text-slate-800">Upload PDF or TXT file</div>
                <div className="text-xs text-slate-500 mt-0.5">Reports, BOQs, invoices up to 12 MB</div>
              </>
            )}
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 text-sm font-semibold text-slate-900">
            Indexed Documents ({docs.length})
          </div>
          <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
            {docs.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  setSelected(d);
                  setQaHistory([]);
                }}
                className={`w-full px-5 py-3.5 text-left transition-colors cursor-pointer ${
                  selected?.id === d.id ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <FileText className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">{d.fileName}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {d.docType} · {d.chunkCount} chunks · {formatBytes(d.fileSizeBytes)} ·{' '}
                      {formatShortDate(d.createdAt)}
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Right: Summary & Q&A */}
      <div className="xl:col-span-8 space-y-5">
        {selected ? (
          <>
            <div className="bg-white border border-slate-200/90 rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">{selected.fileName}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {selected.docType} · {selected.pageCount} pages · {selected.chunkCount} indexed
                    chunks · {selected.analysisMode === 'gemini' ? 'Live Gemini Summary' : 'Demo Mode'}
                  </p>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-500 mb-1.5">Executive Summary</h4>
                <p className="text-sm text-slate-800 leading-relaxed">{selected.summary}</p>
              </div>

              {selected.keyDetails && Object.keys(selected.keyDetails).length > 0 && (
                <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {Object.entries(selected.keyDetails).map(([k, v]) => (
                    <div key={k} className="py-1.5">
                      <div className="text-[11px] text-slate-500 font-medium">{k}</div>
                      <div className="text-sm text-slate-900 font-medium mt-0.5">{v}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Q&A */}
            <div className="bg-white border border-slate-200/90 rounded-xl p-6 space-y-4">
              <div>
                <h4 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Search className="w-4 h-4 text-blue-600" /> Ask Questions About This Document
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Retrieves the most relevant chunks using vector similarity &amp; keyword ranking.
                </p>
              </div>

              <form onSubmit={handleAsk} className="flex gap-2.5">
                <input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="e.g. What concrete grade or total cement quantity is specified?"
                  className="flex-1 px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
                <button
                  type="submit"
                  disabled={asking || !question.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {asking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  Ask
                </button>
              </form>

              {qaHistory.length > 0 && (
                <div className="divide-y divide-slate-100 pt-2">
                  {qaHistory.map((item, idx) => (
                    <div key={idx} className="py-4 first:pt-2 space-y-1.5">
                      <div className="text-sm font-medium text-slate-900">{item.q}</div>
                      <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                        {item.a}
                      </p>
                      <div className="text-[11px] text-slate-400">
                        {item.mode === 'gemini' ? 'Gemini Answer' : 'Demo Fallback'} · Matched
                        chunks: {item.chunks.join(', ') || 'None'}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="bg-white border border-slate-200/90 rounded-xl p-12 text-center text-sm text-slate-500">
            Upload a construction PDF report or bill to summarize and interrogate it.
          </div>
        )}
      </div>
    </div>
  );
}
