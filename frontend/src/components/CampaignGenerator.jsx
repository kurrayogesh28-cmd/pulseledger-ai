import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Megaphone, Sparkles } from 'lucide-react';
import { api } from '../api';
import { PLANNER_CHANNELS, formatCurrency, getChannelBadgeClass } from '../utils';

export default function CampaignGenerator({ campaigns, onRefresh, onOpenPlanner }) {
  const [form, setForm] = useState({
    name: '',
    goal: 'Generate 30 qualified enterprise product demos',
    target_audience: 'VP Marketing & RevOps at B2B SaaS ($10M-$100M ARR)',
    budget: 8500,
    channels: ['LinkedIn', 'X', 'YouTube Shorts'],
  });
  const [busy, setBusy] = useState(false);
  const [lastResult, setLastResult] = useState(null);
  const [error, setError] = useState('');

  const toggleChannel = (ch) => {
    setForm((prev) => {
      const exists = prev.channels.includes(ch);
      const next = exists ? prev.channels.filter((c) => c !== ch) : [...prev.channels, ch];
      return { ...prev, channels: next.length ? next : [ch] };
    });
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await api.generateCampaign({
        ...form,
        budget: Number(form.budget || 1000),
      });
      setLastResult(res);
      setForm((prev) => ({ ...prev, name: '' }));
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="lg:col-span-5">
        <form
          onSubmit={handleGenerate}
          className="space-y-4 rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5"
        >
          <div className="flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-indigo-400" />
            <h2 className="text-sm font-semibold text-white">AI Marketing Campaign Generator</h2>
          </div>
          <p className="text-xs text-slate-400">
            Generates 3 hooks, primary ad copy, estimated ROAS, and automatically pushes 3 scheduled
            posts into the Social Media Content Planner.
          </p>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-400">Campaign Name *</label>
            <input
              required
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g., Q2 Signal Velocity Blitz"
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-400">Campaign Goal *</label>
            <input
              required
              type="text"
              value={form.goal}
              onChange={(e) => setForm({ ...form, goal: e.target.value })}
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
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

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-400">Campaign Budget (USD)</label>
            <input
              required
              type="number"
              min="500"
              step="500"
              value={form.budget}
              onChange={(e) => setForm({ ...form, budget: e.target.value })}
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-400">Distribution Channels</label>
            <div className="flex flex-wrap gap-2">
              {PLANNER_CHANNELS.map((ch) => {
                const active = form.channels.includes(ch);
                return (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => toggleChannel(ch)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'border-indigo-500 bg-indigo-500/20 text-indigo-200'
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    {ch}
                  </button>
                );
              })}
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
            <Sparkles className="h-4 w-4" />
            {busy ? 'Generating Campaign & Pushing Posts...' : 'Generate Campaign & Auto-Schedule'}
          </button>
        </form>
      </div>

      <div className="space-y-5 lg:col-span-7">
        {lastResult && (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                Campaign &ldquo;{lastResult.campaign.name}&rdquo; launched &amp;{' '}
                {lastResult.pushed_posts.length} scheduled posts pushed to Social Planner!
              </div>
              <button
                onClick={onOpenPlanner}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30"
              >
                Open Social Planner
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <h3 className="text-sm font-semibold text-white">
          Campaign Playbooks ({campaigns.length})
        </h3>

        <div className="space-y-4">
          {campaigns.map((camp) => (
            <div
              key={camp.id}
              className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h4 className="text-base font-bold text-white">{camp.name}</h4>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {camp.goal} · Audience: {camp.target_audience}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-right">
                  <div className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-1.5">
                    <div className="text-[10px] uppercase text-slate-500">Est. ROAS</div>
                    <div className="font-mono text-sm font-bold text-emerald-400 tabular-nums">
                      {camp.estimated_roas}x
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-1.5">
                    <div className="text-[10px] uppercase text-slate-500">Budget / Pipe</div>
                    <div className="font-mono text-xs font-semibold text-indigo-300 tabular-nums">
                      {formatCurrency(camp.budget)} → {formatCurrency(camp.projected_pipeline)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(camp.channels || []).map((ch) => (
                  <span
                    key={ch}
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${getChannelBadgeClass(
                      ch
                    )}`}
                  >
                    {ch}
                  </span>
                ))}
              </div>

              <div>
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  3 Generated Hooks
                </div>
                <ul className="space-y-1.5">
                  {(camp.hooks || []).map((hook, idx) => (
                    <li
                      key={idx}
                      className="rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs text-slate-200"
                    >
                      <span className="mr-2 font-mono text-indigo-400">0{idx + 1}.</span>
                      {hook}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Primary Ad Copy
                </div>
                <p className="rounded-xl border border-slate-800 bg-slate-950/50 p-3 text-xs leading-relaxed text-slate-300">
                  {camp.primary_ad_copy}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
