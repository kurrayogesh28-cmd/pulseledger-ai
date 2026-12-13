import React, { useEffect, useState } from 'react';
import { Check, Clock, Copy, Send, Sparkles } from 'lucide-react';
import { api } from '../api';
import {
  FOLLOWUP_CHANNELS,
  formatCurrency,
  formatRelativeTime,
  getChannelBadgeClass,
  getStageBadgeClass,
  getStatusBadgeClass,
  getTierBadgeClass,
} from '../utils';

export default function FollowupAssistant({ leads, followups, preselectedLeadId, onRefresh }) {
  const [selectedLeadId, setSelectedLeadId] = useState(
    preselectedLeadId || (leads[0]?.id ?? '')
  );
  const [channel, setChannel] = useState('Email');
  const [statusFilter, setStatusFilter] = useState('All');
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (preselectedLeadId) {
      setSelectedLeadId(preselectedLeadId);
    } else if (!selectedLeadId && leads.length > 0) {
      setSelectedLeadId(leads[0].id);
    }
  }, [preselectedLeadId, leads, selectedLeadId]);

  const currentLead = leads.find((l) => String(l.id) === String(selectedLeadId));

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!selectedLeadId) return;
    setBusy(true);
    setError('');
    try {
      await api.generateFollowup({
        lead_id: Number(selectedLeadId),
        channel,
      });
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleStatusTransition = async (id, nextStatus) => {
    try {
      await api.updateFollowup(id, { status: nextStatus });
      await onRefresh();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCopy = (item) => {
    const text = item.subject ? `Subject: ${item.subject}\n\n${item.message}` : item.message;
    navigator.clipboard?.writeText(text);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const visibleFollowups = followups.filter(
    (f) => statusFilter === 'All' || f.status === statusFilter
  );

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="space-y-5 lg:col-span-5">
        <form
          onSubmit={handleGenerate}
          className="space-y-4 rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5"
        >
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-400" />
            <h2 className="text-sm font-semibold text-white">Generate Tailored Follow-up</h2>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-400">Target Lead</label>
            <select
              value={selectedLeadId}
              onChange={(e) => setSelectedLeadId(e.target.value)}
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              {leads.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} — {l.company} ({l.score}/99 {l.tier})
                </option>
              ))}
            </select>
          </div>

          {currentLead && (
            <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full border px-2 py-0.5 font-medium ${getStageBadgeClass(
                    currentLead.stage
                  )}`}
                >
                  {currentLead.stage}
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 font-semibold ${getTierBadgeClass(
                    currentLead.tier
                  )}`}
                >
                  {currentLead.tier} ({currentLead.score})
                </span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {formatCurrency(currentLead.deal_value)}
                </span>
              </div>
              <div className="text-slate-400">
                <span className="font-semibold text-slate-300">Last Objection:</span>{' '}
                {currentLead.last_objection || 'None logged — will anchor on stage ROI.'}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-400">Outreach Channel</label>
            <div className="grid grid-cols-3 gap-2">
              {FOLLOWUP_CHANNELS.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setChannel(ch)}
                  className={`rounded-xl border py-2 text-xs font-semibold transition ${
                    channel === ch
                      ? 'border-indigo-500 bg-indigo-500/20 text-indigo-200'
                      : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  {ch}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || !selectedLeadId}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-500 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {busy ? 'Drafting Personalized Outreach...' : `Generate ${channel} Follow-up`}
          </button>
        </form>
      </div>

      <div className="space-y-4 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-white">
            Follow-up Queue ({visibleFollowups.length})
          </h3>
          <div className="flex items-center gap-1.5">
            {['All', 'Draft', 'Scheduled', 'Sent'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  statusFilter === st
                    ? 'bg-indigo-500 text-white'
                    : 'bg-slate-900 text-slate-400 hover:text-slate-200'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {visibleFollowups.map((fu) => (
            <div
              key={fu.id}
              className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-white">{fu.lead_name}</span>
                    <span className="text-xs text-slate-400">{fu.lead_company}</span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${getChannelBadgeClass(
                        fu.channel
                      )}`}
                    >
                      {fu.channel}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getStatusBadgeClass(
                        fu.status
                      )}`}
                    >
                      {fu.status}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-indigo-300">
                    <Clock className="h-3 w-3" />
                    Recommended: {fu.recommended_timing}
                  </div>
                </div>

                <button
                  onClick={() => handleCopy(fu)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1 text-xs text-slate-300 hover:border-slate-700"
                >
                  {copiedId === fu.id ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" /> Copy
                    </>
                  )}
                </button>
              </div>

              {fu.subject && (
                <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-1.5 text-xs text-slate-200">
                  <span className="text-slate-500">Subject:</span> {fu.subject}
                </div>
              )}

              <pre className="whitespace-pre-wrap rounded-xl border border-slate-800/80 bg-slate-950 p-3.5 font-sans text-xs leading-relaxed text-slate-200">
                {fu.message}
              </pre>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-slate-500">
                  Created {formatRelativeTime(fu.created_at)} · mode: {fu.generation_mode}
                </span>
                <div className="flex items-center gap-1.5">
                  {['Draft', 'Scheduled', 'Sent'].map((st) => (
                    <button
                      key={st}
                      disabled={fu.status === st}
                      onClick={() => handleStatusTransition(fu.id, st)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                        fu.status === st
                          ? 'bg-indigo-600/25 text-indigo-300 cursor-default'
                          : 'border border-slate-800 bg-slate-950 text-slate-400 hover:border-indigo-500/40 hover:text-white'
                      }`}
                    >
                      Mark {st}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
