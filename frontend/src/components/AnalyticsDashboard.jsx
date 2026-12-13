import React from 'react';
import {
  ArrowRight,
  Award,
  DollarSign,
  Sparkles,
  Target,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { formatCurrency, getChannelBadgeClass } from '../utils';

function DonutChart({ tiers }) {
  const total = tiers.reduce((acc, t) => acc + t.count, 0) || 1;
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const colors = {
    Hot: '#f43f5e',
    Warm: '#f59e0b',
    Cold: '#38bdf8',
  };

  let cumulativeOffset = 0;

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row">
      <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
        <svg className="h-full w-full -rotate-90" viewBox="0 0 140 140">
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="transparent"
            stroke="#1e293b"
            strokeWidth="16"
          />
          {tiers.map((item) => {
            const fraction = item.count / total;
            const dash = fraction * circumference;
            const offset = -cumulativeOffset;
            cumulativeOffset += dash;
            if (item.count === 0) return null;
            return (
              <circle
                key={item.tier}
                cx="70"
                cy="70"
                r={radius}
                fill="transparent"
                stroke={colors[item.tier] || '#6366f1'}
                strokeWidth="16"
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={offset}
                strokeLinecap="butt"
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-2xl font-bold text-white tabular-nums">{total}</span>
          <span className="text-[11px] text-slate-400">Total Leads</span>
        </div>
      </div>

      <div className="w-full space-y-2.5">
        {tiers.map((item) => {
          const pct = Math.round((item.count / total) * 100);
          return (
            <div key={item.tier} className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: colors[item.tier] }}
                />
                <span className="font-medium text-slate-200">{item.tier}</span>
                <span className="font-mono text-xs text-slate-500">({pct}%)</span>
              </div>
              <div className="text-right font-mono text-xs text-slate-300 tabular-nums">
                {item.count} · {formatCurrency(item.value)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function AnalyticsDashboard({ analytics, onNavigate, onSelectLeadForFollowup }) {
  if (!analytics) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-slate-400">
        Loading live SQLite metrics...
      </div>
    );
  }

  const { kpis, tier_distribution, stage_breakdown, channel_breakdown, followup_stats, recommendations } =
    analytics;

  const maxStageValue = Math.max(...stage_breakdown.map((s) => s.value), 1);

  const kpiCards = [
    {
      label: 'Active Pipeline Value',
      value: formatCurrency(kpis.total_pipeline_value),
      sub: `${kpis.active_leads} open deals across ${kpis.total_leads} total`,
      icon: DollarSign,
      accent: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20',
    },
    {
      label: 'Weighted Revenue Forecast',
      value: formatCurrency(kpis.weighted_forecast),
      sub: `Stage prob × AI score (${formatCurrency(kpis.won_revenue)} won)`,
      icon: TrendingUp,
      accent: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    },
    {
      label: 'Lead-to-Win Conversion',
      value: `${kpis.conversion_rate}%`,
      sub: `Closed win rate: ${kpis.win_rate_closed}% · ${followup_stats.sent} sent follow-ups`,
      icon: Target,
      accent: 'text-violet-400 bg-violet-500/10 border-violet-500/20',
    },
    {
      label: 'Avg AI Intent Score',
      value: `${kpis.avg_lead_score}/99`,
      sub: `Est. Campaign ROAS: ${kpis.avg_estimated_roas}x across ${kpis.total_campaigns} sprints`,
      icon: Award,
      accent: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
    },
  ];

  const handleRecommendationClick = (rec) => {
    if (rec.lead_id && rec.action_view === 'followups') {
      onSelectLeadForFollowup(rec.lead_id);
      return;
    }
    onNavigate(rec.action_view || 'leads');
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5 transition hover:border-slate-700"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                    {card.label}
                  </p>
                  <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
                    {card.value}
                  </p>
                </div>
                <div className={`rounded-xl border p-2.5 ${card.accent}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-xs text-slate-400">{card.sub}</p>
            </div>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">AI Lead Tier Distribution</h3>
              <p className="text-xs text-slate-400">14-day half-life velocity &amp; deal boost</p>
            </div>
            <button
              onClick={() => onNavigate('scoring')}
              className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
            >
              Inspect scores →
            </button>
          </div>
          <DonutChart tiers={tier_distribution} />
        </div>

        <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Pipeline Stage Breakdown</h3>
              <p className="text-xs text-slate-400">Deal volume &amp; revenue concentration by stage</p>
            </div>
            <button
              onClick={() => onNavigate('leads')}
              className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
            >
              Open pipeline →
            </button>
          </div>
          <div className="space-y-3">
            {stage_breakdown.map((st) => {
              const widthPct = Math.max(6, Math.round((st.value / maxStageValue) * 100));
              const barColor =
                st.stage === 'Won'
                  ? 'bg-emerald-500'
                  : st.stage === 'Proposal'
                  ? 'bg-indigo-500'
                  : st.stage === 'Qualified'
                  ? 'bg-violet-500'
                  : st.stage === 'Lost'
                  ? 'bg-slate-600'
                  : 'bg-cyan-500';
              return (
                <div key={st.stage} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">
                      {st.stage}{' '}
                      <span className="font-mono text-slate-500">({st.count} deals)</span>
                    </span>
                    <span className="font-mono text-slate-300 tabular-nums">
                      {formatCurrency(st.value)}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                      style={{ width: `${st.value > 0 ? widthPct : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5 lg:col-span-6">
          <h3 className="text-sm font-semibold text-white">Channel Breakdown</h3>
          <p className="mb-4 text-xs text-slate-400">
            Acquisition lead sources vs. Social Media Planner queue
          </p>

          <div className="space-y-4">
            <div>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Pipeline Attribution by Source
              </div>
              <div className="space-y-2">
                {channel_breakdown.lead_sources.map((src) => (
                  <div
                    key={src.channel}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={`rounded-md border px-2 py-0.5 font-medium ${getChannelBadgeClass(src.channel)}`}>
                        {src.channel}
                      </span>
                      <span className="text-slate-400">{src.leads} leads</span>
                    </div>
                    <div className="font-mono text-slate-200 tabular-nums">
                      {formatCurrency(src.pipeline_value)}{' '}
                      <span className="text-slate-500">· avg {src.avg_score}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Social Distribution Queue
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {channel_breakdown.social_queue.map((ch) => (
                  <div
                    key={ch.channel}
                    className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-center"
                  >
                    <div className="text-xs font-semibold text-slate-200">{ch.channel}</div>
                    <div className="mt-1 font-mono text-lg font-bold text-indigo-300 tabular-nums">
                      {ch.total}
                    </div>
                    <div className="mt-1 text-[10px] text-slate-500">
                      {ch.scheduled} sched · {ch.published} live
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5 lg:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-400" />
              <h3 className="text-sm font-semibold text-white">Actionable Growth Recommendations</h3>
            </div>
            <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-medium text-indigo-300">
              Live Signal Loop
            </span>
          </div>

          <div className="space-y-3">
            {recommendations.map((rec, idx) => (
              <div
                key={idx}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Zap
                      className={`h-3.5 w-3.5 shrink-0 ${
                        rec.priority === 'high'
                          ? 'text-rose-400'
                          : rec.priority === 'medium'
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }`}
                    />
                    <span className="text-xs font-semibold text-slate-100">{rec.title}</span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-400">{rec.detail}</p>
                </div>
                <button
                  onClick={() => handleRecommendationClick(rec)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/15 px-3 py-1.5 text-xs font-medium text-indigo-300 transition hover:bg-indigo-500/25"
                >
                  Execute
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
