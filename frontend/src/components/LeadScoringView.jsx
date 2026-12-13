import React, { useState } from 'react';
import { Flame, MessageSquarePlus, RefreshCw, Sparkles } from 'lucide-react';
import { api } from '../api';
import { formatCurrency, getStageBadgeClass, getTierBadgeClass } from '../utils';

export default function LeadScoringView({ leads, onRefresh, onOpenFollowup }) {
  const [scoringId, setScoringId] = useState(null);
  const [batchBusy, setBatchBusy] = useState(false);
  const [error, setError] = useState('');

  const handleRecalculate = async (leadId) => {
    setScoringId(leadId);
    setError('');
    try {
      await api.scoreLead(leadId);
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setScoringId(null);
    }
  };

  const handleRecalculateAll = async () => {
    setBatchBusy(true);
    setError('');
    try {
      for (const lead of leads) {
        await api.scoreLead(lead.id);
      }
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBatchBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-rose-400" />
            <h2 className="text-sm font-semibold text-white">
              Hybrid AI Lead Scoring Matrix (5–99)
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Formula: Baseline (18) + Signal Velocity (14-day half-life decay) + Log Deal Boost −
            Inactivity Penalty + Stage Adjustment, paired with qualitative AI rationale.
          </p>
        </div>
        <button
          onClick={handleRecalculateAll}
          disabled={batchBusy}
          className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-4 py-2 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/25 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${batchBusy ? 'animate-spin' : ''}`} />
          {batchBusy ? 'Recalculating All...' : 'Recalculate All Scores'}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
          {error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {leads.map((lead) => {
          const b = lead.score_breakdown || {};
          const isScoring = scoringId === lead.id;
          return (
            <div
              key={lead.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-white">{lead.name}</h3>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getTierBadgeClass(
                          lead.tier
                        )}`}
                      >
                        {lead.tier}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${getStageBadgeClass(
                          lead.stage
                        )}`}
                      >
                        {lead.stage}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      {lead.company} · {formatCurrency(lead.deal_value)} · {lead.source_channel}
                    </p>
                  </div>

                  <div className="text-right">
                    <div className="font-mono text-3xl font-bold text-white tabular-nums">
                      {lead.score}
                    </div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-500">/ 99</div>
                  </div>
                </div>

                <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      lead.tier === 'Hot'
                        ? 'bg-gradient-to-r from-amber-500 to-rose-500'
                        : lead.tier === 'Warm'
                        ? 'bg-amber-400'
                        : 'bg-sky-400'
                    }`}
                    style={{ width: `${lead.score}%` }}
                  />
                </div>

                <div className="mt-4 grid grid-cols-4 gap-2 text-center">
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2">
                    <div className="text-[10px] text-slate-500">Signal Vel.</div>
                    <div className="mt-0.5 font-mono text-xs font-semibold text-emerald-300 tabular-nums">
                      {Number(b.signal_velocity ?? 0) >= 0 ? '+' : ''}
                      {b.signal_velocity ?? 0}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2">
                    <div className="text-[10px] text-slate-500">Log Deal</div>
                    <div className="mt-0.5 font-mono text-xs font-semibold text-indigo-300 tabular-nums">
                      +{b.deal_value_boost ?? 0}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2">
                    <div className="text-[10px] text-slate-500">Decay Pen.</div>
                    <div className="mt-0.5 font-mono text-xs font-semibold text-rose-300 tabular-nums">
                      {b.inactivity_penalty ?? 0}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2">
                    <div className="text-[10px] text-slate-500">Inactive</div>
                    <div className="mt-0.5 font-mono text-xs font-semibold text-slate-300 tabular-nums">
                      {b.days_inactive ?? 0}d
                    </div>
                  </div>
                </div>

                <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    AI Rationale
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    {lead.score_rationale}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
                <button
                  onClick={() => handleRecalculate(lead.id)}
                  disabled={isScoring}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-indigo-500 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isScoring ? 'animate-spin' : ''}`} />
                  {isScoring ? 'Scoring...' : 'Recalculate Score'}
                </button>
                <button
                  onClick={() => onOpenFollowup(lead.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600/20 px-3 py-1.5 text-xs font-medium text-indigo-300 hover:bg-indigo-600/30"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  Generate Follow-up
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
