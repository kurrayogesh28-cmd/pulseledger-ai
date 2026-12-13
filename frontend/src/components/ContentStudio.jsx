import React, { useState } from 'react';
import { CalendarPlus, Check, Copy, FileText, Sparkles } from 'lucide-react';
import { api } from '../api';
import { formatRelativeTime, getChannelBadgeClass } from '../utils';

const FORMATS = ['Blog Post', 'Newsletter', 'Case Study', 'Social Post'];
const CHANNELS = ['LinkedIn', 'X', 'Instagram', 'YouTube Shorts', 'Email', 'Blog'];

function renderInlineBold(text) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, idx) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={idx} className="font-semibold text-white">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

function FormattedDraftBody({ body }) {
  const lines = (body || '').split('\n');
  return (
    <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-950 p-4 text-xs leading-relaxed text-slate-300">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        if (trimmed.startsWith('### ')) {
          return (
            <h5 key={i} className="pt-1 text-xs font-bold tracking-tight text-indigo-300">
              {trimmed.slice(4)}
            </h5>
          );
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('→ ')) {
          return (
            <div key={i} className="flex gap-2 pl-1">
              <span className="text-indigo-400">•</span>
              <span>{renderInlineBold(trimmed.slice(2))}</span>
            </div>
          );
        }
        return <p key={i}>{renderInlineBold(trimmed)}</p>;
      })}
    </div>
  );
}

export default function ContentStudio({ items, onRefresh, onOpenPlanner }) {
  const [form, setForm] = useState({
    topic: '',
    target_audience: 'VP Revenue Operations & B2B SaaS Founders',
    format: 'Blog Post',
    channel: 'LinkedIn',
  });
  const [busy, setBusy] = useState(false);
  const [pushingId, setPushingId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const handleGenerate = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api.generateContent(form);
      setForm((prev) => ({ ...prev, topic: '' }));
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handlePushToPlanner = async (id) => {
    setPushingId(id);
    setError('');
    try {
      const post = await api.pushContentToPlanner(id);
      setNotice(`Scheduled "${post.title}" on ${post.channel} (${post.scheduled_date}).`);
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setPushingId(null);
    }
  };

  const handleCopy = (item) => {
    navigator.clipboard?.writeText(`${item.title}\n\n${item.body}\n\n${item.cta}\n${item.hashtags}`);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="lg:col-span-4">
        <form
          onSubmit={handleGenerate}
          className="space-y-4 rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5"
        >
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-400" />
            <h2 className="text-sm font-semibold text-white">AI Content Marketing Studio</h2>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-400">Topic / Core Angle *</label>
            <textarea
              required
              rows={3}
              value={form.topic}
              onChange={(e) => setForm({ ...form, topic: e.target.value })}
              placeholder="e.g., How 14-day intent decay eliminates stale MQL handoffs..."
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-400">Target Audience *</label>
            <input
              required
              type="text"
              value={form.target_audience}
              onChange={(e) => setForm({ ...form, target_audience: e.target.value })}
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-400">Format</label>
              <select
                value={form.format}
                onChange={(e) => setForm({ ...form, format: e.target.value })}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
              >
                {FORMATS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-400">Primary Channel</label>
              <select
                value={form.channel}
                onChange={(e) => setForm({ ...form, channel: e.target.value })}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
              >
                {CHANNELS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-500 disabled:opacity-50"
          >
            <FileText className="h-4 w-4" />
            {busy ? 'Generating Structured Draft...' : 'Generate & Save to Library'}
          </button>
        </form>
      </div>

      <div className="space-y-4 lg:col-span-8">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">Content Library ({items.length})</h3>
          {notice && (
            <button
              onClick={onOpenPlanner}
              className="rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25"
            >
              {notice} View Planner →
            </button>
          )}
        </div>

        <div className="space-y-4">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                      {item.format}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${getChannelBadgeClass(
                        item.channel
                      )}`}
                    >
                      {item.channel}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Audience: {item.target_audience}
                    </span>
                  </div>
                  <h4 className="mt-2 text-base font-bold text-white">{item.title}</h4>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleCopy(item)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-300 hover:border-slate-700"
                  >
                    {copiedId === item.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" /> Copy
                      </>
                    )}
                  </button>
                  <button
                    onClick={() => handlePushToPlanner(item.id)}
                    disabled={pushingId === item.id}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600/20 px-3 py-1.5 text-xs font-medium text-indigo-300 hover:bg-indigo-600/30 disabled:opacity-50"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    {pushingId === item.id ? 'Scheduling...' : 'Push to Planner'}
                  </button>
                </div>
              </div>

              <FormattedDraftBody body={item.body} />

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="text-indigo-300">
                  <span className="font-semibold">CTA:</span> {item.cta}
                </div>
                <div className="text-slate-500">
                  {item.hashtags} · {formatRelativeTime(item.created_at)}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
