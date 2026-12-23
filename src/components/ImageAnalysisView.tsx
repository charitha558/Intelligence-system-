// src/components/ImageAnalysisView.tsx
import { useEffect, useState, useRef } from 'react';
import {
  UploadCloud,
  ScanSearch,
  Loader2,
  ShieldAlert,
  Eye,
  Wrench,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import type { ImageAnalysisRecord, ProjectRecord } from '../types.ts';
import { authFetch } from '../lib/firebase.ts';
import { formatShortDate } from '../lib/format.ts';

interface ImageAnalysisViewProps {
  projects: ProjectRecord[];
  aiConfigured: boolean;
}

const SAMPLE_PHOTOS = [
  {
    file: 'site_safety_inspection_1798015618446.jpg',
    label: 'Slab Deck Inspection',
    caption: 'Engineers reviewing blueprints near rebar cages',
  },
  {
    file: 'site_foundation_work_1798015618191.jpg',
    label: 'Foundation Concrete Pour',
    caption: 'Excavation mat, boom pump & perimeter barricades',
  },
  {
    file: 'site_finishing_phase_1798015620181.jpg',
    label: 'Facade Curtain Wall',
    caption: 'Mid-rise exterior glazing & crane lifting',
  },
];

export default function ImageAnalysisView({ projects, aiConfigured }: ImageAnalysisViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedSample, setSelectedSample] = useState<string>(SAMPLE_PHOTOS[0].file);
  const [previewUrl, setPreviewUrl] = useState<string>(
    `/src/assets/images/${SAMPLE_PHOTOS[0].file}`,
  );
  const [title, setTitle] = useState('Active Slab Deck Safety Inspection');
  const [projectId, setProjectId] = useState<string>(projects[0]?.id ? String(projects[0].id) : '');
  const [contextNote, setContextNote] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImageAnalysisRecord | null>(null);
  const [history, setHistory] = useState<ImageAnalysisRecord[]>([]);

  const loadHistory = async () => {
    try {
      const res = await authFetch('/api/ai/image-analyses');
      const json = await res.json();
      if (res.ok) {
        const list = (json.analyses ?? []) as ImageAnalysisRecord[];
        setHistory(list);
        if (!result && list.length > 0) setResult(list[0]);
      }
    } catch (err) {
      console.error('Failed to fetch analysis history:', err);
    }
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  const handleFilePick = (file: File | null) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please upload a JPEG, PNG, or WebP photograph.');
      return;
    }
    setError(null);
    setSelectedFile(file);
    setSelectedSample('');
    setTitle(file.name.replace(/\.[^.]+$/, ''));
    setPreviewUrl(URL.createObjectURL(file));
  };

  const pickSample = (sample: (typeof SAMPLE_PHOTOS)[number]) => {
    setSelectedFile(null);
    setSelectedSample(sample.file);
    setTitle(sample.label);
    setPreviewUrl(`/src/assets/images/${sample.file}`);
    setError(null);
  };

  const runAnalysis = async () => {
    setAnalyzing(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('title', title || 'Construction Site Photo');
      if (projectId) fd.append('projectId', projectId);
      if (contextNote.trim()) fd.append('contextNote', contextNote.trim());
      if (selectedFile) {
        fd.append('image', selectedFile);
      } else if (selectedSample) {
        fd.append('sampleImage', selectedSample);
      }

      const res = await authFetch('/api/ai/analyze-image', {
        method: 'POST',
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Image analysis failed.');
      setResult(json.analysis);
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze image.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6">
      {!aiConfigured && (
        <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 text-sm text-amber-900 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <div className="font-medium">Gemini API key required for live image analysis</div>
            <p className="text-xs text-amber-800 mt-0.5">
              Set <code className="font-mono">GEMINI_API_KEY</code> in Settings &gt; Secrets to run
              real multimodal inspection. Results below show only verified outputs and never
              fabricate detections.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Upload & Input Panel */}
        <div className="xl:col-span-5 bg-white border border-slate-200/90 rounded-xl p-5 space-y-5">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Upload Construction Site Image</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Gemini multimodal vision identifies visible objects, active work, and safety items.
            </p>
          </div>

          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-slate-200 hover:border-blue-400 rounded-xl p-5 text-center cursor-pointer transition-colors bg-slate-50/60"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => handleFilePick(e.target.files?.[0] ?? null)}
            />
            <UploadCloud className="w-7 h-7 text-blue-600 mx-auto mb-2" />
            <div className="text-sm font-medium text-slate-800">
              {selectedFile ? selectedFile.name : 'Click to upload site photograph'}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">JPEG, PNG, or WebP up to 8 MB</div>
          </div>

          {/* Sample Gallery */}
          <div>
            <div className="text-xs font-medium text-slate-600 mb-2">
              Or test with a bundled site photograph
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {SAMPLE_PHOTOS.map((s) => {
                const active = !selectedFile && selectedSample === s.file;
                return (
                  <button
                    key={s.file}
                    type="button"
                    onClick={() => pickSample(s)}
                    className={`group rounded-lg overflow-hidden border text-left transition-all cursor-pointer ${
                      active ? 'border-blue-600 ring-2 ring-blue-500/20' : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="aspect-[4/3] bg-slate-200 overflow-hidden">
                      <img
                        src={`/src/assets/images/${s.file}`}
                        alt={s.label}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                    </div>
                    <div className="px-2 py-1.5 text-[11px] font-medium text-slate-700 truncate bg-white">
                      {s.label}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Inspection Title</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Link to Project</label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">General Site</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.projectCode} — {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Focus Note (Optional)
            </label>
            <input
              value={contextNote}
              onChange={(e) => setContextNote(e.target.value)}
              placeholder="e.g. Check PPE helmets, scaffolding rails, rebar alignment"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={analyzing}
            onClick={() => void runAnalysis()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer"
          >
            {analyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Analyzing image with AI...
              </>
            ) : (
              <>
                <ScanSearch className="w-4 h-4" /> Analyze Construction Image
              </>
            )}
          </button>
        </div>

        {/* Preview & AI Findings */}
        <div className="xl:col-span-7 space-y-5">
          <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
            <div className="aspect-[16/9] bg-slate-900 relative overflow-hidden">
              <img
                src={previewUrl || result?.imagePreviewUrl}
                alt={title || 'Selected construction site photograph'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            {result && (
              <div className="p-5 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-2 pb-4 border-b border-slate-100">
                  <div>
                    <h4 className="text-lg font-semibold text-slate-900">{result.title}</h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {result.analysisMode === 'gemini'
                        ? 'Live Gemini Vision Analysis'
                        : 'Sample Demo Snapshot (not live inference)'}{' '}
                      · {formatShortDate(result.createdAt)}
                    </p>
                  </div>
                </div>

                <div>
                  <h5 className="text-xs font-semibold text-slate-500 mb-1.5">Analysis Summary</h5>
                  <p className="text-sm text-slate-800 leading-relaxed">{result.summary}</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 mb-2">
                      <Eye className="w-4 h-4 text-blue-600" /> Detected Objects
                    </div>
                    <ul className="space-y-1.5 text-sm text-slate-700">
                      {result.detectedObjects.map((item, i) => (
                        <li key={i} className="leading-snug">
                          · {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 mb-2">
                      <Wrench className="w-4 h-4 text-sky-600" /> Visible Activities
                    </div>
                    <ul className="space-y-1.5 text-sm text-slate-700">
                      {result.activities.map((item, i) => (
                        <li key={i} className="leading-snug">
                          · {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 mb-2">
                      <ShieldAlert className="w-4 h-4 text-amber-600" /> Safety Considerations
                    </div>
                    <ul className="space-y-1.5 text-sm text-slate-700">
                      {result.safetyConcerns.length === 0 ? (
                        <li className="text-slate-500">No visible safety concerns flagged.</li>
                      ) : (
                        result.safetyConcerns.map((item, i) => (
                          <li key={i} className="leading-snug">
                            · {item}
                          </li>
                        ))
                      )}
                    </ul>
                  </div>
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 mb-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Recommendations
                    </div>
                    <ul className="space-y-1.5 text-sm text-slate-700">
                      {result.recommendations.map((item, i) => (
                        <li key={i} className="leading-snug">
                          · {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* History */}
      {history.length > 0 && (
        <div className="bg-white border border-slate-200/90 rounded-xl p-5">
          <h3 className="text-base font-semibold text-slate-900 mb-4">Recent Inspection History</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {history.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => {
                  setResult(h);
                  setPreviewUrl(h.imagePreviewUrl);
                  setTitle(h.title);
                }}
                className="text-left rounded-lg border border-slate-200 hover:border-blue-400 overflow-hidden transition-colors cursor-pointer"
              >
                <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                  <img
                    src={h.imagePreviewUrl}
                    alt={h.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-3">
                  <div className="text-sm font-medium text-slate-900 truncate">{h.title}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {h.analysisMode === 'gemini' ? 'Live AI' : 'Demo'} · {formatShortDate(h.createdAt)}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
