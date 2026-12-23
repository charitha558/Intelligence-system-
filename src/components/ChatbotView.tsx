// src/components/ChatbotView.tsx
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Bot, Send, Trash2, Loader2, User } from 'lucide-react';
import type { ChatMessage } from '../types.ts';
import { authFetch } from '../lib/firebase.ts';

interface ChatbotViewProps {
  aiConfigured: boolean;
}

const SUGGESTIONS = [
  'What is the current project status across the portfolio?',
  'What is the remaining project budget?',
  'Which materials are running low right now?',
  'What are the possible reasons for delayed projects?',
  'Give practical suggestions to improve project progress.',
];

export default function ChatbotView({ aiConfigured }: ChatbotViewProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadHistory = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/ai/chat/history');
      const json = await res.json();
      if (res.ok) setMessages(json.messages ?? []);
    } catch (err) {
      console.error('Failed to load chat history:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setError(null);
    setInput('');

    const optimisticUser: ChatMessage = {
      id: Date.now(),
      role: 'user',
      content: trimmed,
      responseMode: 'user',
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await authFetch('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ message: trimmed }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Chat request failed.');
      setMessages((prev) => [...prev, json.message as ChatMessage]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Construction AI Assistant.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const clearHistory = async () => {
    try {
      const res = await authFetch('/api/ai/chat/history', { method: 'DELETE' });
      if (res.ok) setMessages([]);
    } catch (err) {
      console.error('Clear history failed:', err);
    }
  };

  return (
    <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden flex flex-col h-[calc(100vh-148px)] min-h-[540px]">
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#0B1528] text-white flex items-center justify-center">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-900">Construction AI Assistant</h3>
            <p className="text-xs text-slate-500">
              {aiConfigured
                ? 'Live Gemini reasoning grounded in your projects, budgets, and stock'
                : 'Demo fallback mode (configure GEMINI_API_KEY for live responses)'}
            </p>
          </div>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => void clearHistory()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear Chat
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 bg-slate-50/40">
        {loading ? (
          <div className="flex items-center justify-center py-12 text-slate-500 text-sm">
            <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading conversation...
          </div>
        ) : messages.length === 0 ? (
          <div className="max-w-xl mx-auto py-8 text-center space-y-5">
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center mx-auto">
              <Bot className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-lg font-semibold text-slate-900">
                Ask anything about your construction portfolio
              </h4>
              <p className="text-sm text-slate-600 mt-1">
                Questions are answered using live budgets, delayed site lists, material inventory,
                and uploaded report summaries.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void sendMessage(s)}
                  className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 hover:border-blue-400 text-xs font-medium text-slate-700 hover:text-blue-700 transition-colors cursor-pointer text-left"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`flex items-start gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {m.role === 'assistant' && (
                <div className="w-7 h-7 rounded-lg bg-[#0B1528] text-white flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-3.5 h-3.5" />
                </div>
              )}
              <div
                className={`max-w-[78%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-blue-600 text-white'
                    : 'bg-white border border-slate-200/90 text-slate-800'
                }`}
              >
                {m.content}
                {m.role === 'assistant' && (
                  <div className="mt-2 pt-1.5 border-t border-slate-100 text-[10.5px] text-slate-400">
                    {m.responseMode === 'gemini' ? 'Generated by Gemini AI' : 'Demo Fallback Response'}
                  </div>
                )}
              </div>
              {m.role === 'user' && (
                <div className="w-7 h-7 rounded-lg bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-3.5 h-3.5" />
                </div>
              )}
            </div>
          ))
        )}
        {sending && (
          <div className="flex items-center gap-3 text-sm text-slate-500">
            <div className="w-7 h-7 rounded-lg bg-[#0B1528] text-white flex items-center justify-center shrink-0">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            </div>
            <span>Analyzing workspace data...</span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {error && (
        <div className="px-6 py-2 bg-red-50 border-t border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Composer */}
      <form onSubmit={handleSubmit} className="p-4 border-t border-slate-100 bg-white flex gap-3 shrink-0">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about cement stock, remaining budget, delays, or site recommendations..."
          className="flex-1 px-4 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium cursor-pointer disabled:opacity-60 whitespace-nowrap"
        >
          <Send className="w-4 h-4" /> Send
        </button>
      </form>
    </div>
  );
}
