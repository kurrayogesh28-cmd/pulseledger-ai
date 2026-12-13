import React, { useState } from 'react';
import {
  Clock,
  MessageSquarePlus,
  Plus,
  Search,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { api } from '../api';
import {
  EVENT_TYPES,
  STAGES,
  TIERS,
  formatCurrency,
  formatRelativeTime,
  getStageBadgeClass,
  getTierBadgeClass,
} from '../utils';

export default function LeadPipeline({ leads, onRefresh, onOpenFollowup }) {
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('All');
  const [tierFilter, setTierFilter] = useState('All');
  const [selectedLead, setSelectedLead] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);

  const [newLead, setNewLead] = useState({
    name: '',
    company: '',
    email: '',
    role: 'VP of Revenue Operations',
    phone: '',
    stage: 'New',
    deal_value: 25000,
    source_channel: 'LinkedIn',
    last_objection: '',
    initial_event: 'demo_request',
  });

  const [eventType, setEventType] = useState('pricing_view');
  const [eventNotes, setEventNotes] = useState('');
  const [objectionDraft, setObjectionDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const filteredLeads = leads.filter((l) => {
    if (stageFilter !== 'All' && l.stage !== stageFilter) return false;
    if (tierFilter !== 'All' && l.tier !== tierFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        l.name.toLowerCase().includes(q) ||
        l.company.toLowerCase().includes(q) ||
        l.email.toLowerCase().includes(q) ||
        (l.last_objection || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const activeLead = selectedLead
    ? leads.find((l) => l.id === selectedLead.id) || selectedLead
    : null;

  const handleOpenLead = (lead) => {
    setSelectedLead(lead);
    setObjectionDraft(lead.last_objection || '');
    setError('');
  };

  const handleCreateLead = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const created = await api.createLead({
        ...newLead,
        deal_value: Number(newLead.deal_value || 0),
      });
      setShowAddModal(false);
      setNewLead({
        name: '',
        company: '',
        email: '',
        role: 'VP of Revenue Operations',
        phone: '',
        stage: 'New',
        deal_value: 25000,
        source_channel: 'LinkedIn',
        last_objection: '',
        initial_event: 'demo_request',
      });
      await onRefresh();
      handleOpenLead(created);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleStageChange = async (leadId, stage) => {
    setBusy(true);
    try {
      const updated = await api.updateLead(leadId, { stage });
      if (selectedLead?.id === leadId) setSelectedLead(updated);
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveObjection = async () => {
    if (!activeLead) return;
    setBusy(true);
    try {
      const updated = await api.updateLead(activeLead.id, { last_objection: objectionDraft });
      setSelectedLead(updated);
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleLogEvent = async (e) => {
    e.preventDefault();
    if (!activeLead) return;
    setBusy(true);
    setError('');
    try {
      const updated = await api.logLeadEvent(activeLead.id, {
        event_type: eventType,
        notes: eventNotes,
      });
      setSelectedLead(updated);
      setEventNotes('');
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-800/80 bg-slate-900/70 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search lead, company, email, objection..."
              className="w-full rounded-xl border border-slate-800 bg-slate-950 py-2 pl-9 pr-3 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {['All', ...STAGES].map((st) => (
              <button
                key={st}
                onClick={() => setStageFilter(st)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                  stageFilter === st
                    ? 'bg-indigo-500 text-white'
                    : 'bg-slate-950 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {['All', ...TIERS].map((t) => (
              <button
                key={t}
                onClick={() => setTierFilter(t)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  tierFilter === t
                    ? 'border-indigo-500/60 bg-indigo-500/20 text-indigo-200'
                    : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700'
                }`}
              >
                {t === 'All' ? 'All Tiers' : t}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" />
          Add Lead
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-800/80 bg-slate-900/70">
        <div className="overflow-x-auto">
          <table className="w-full table-fixed text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-950/60 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="w-[22%] px-3 py-3">Lead &amp; Company</th>
                <th className="w-[13%] px-3 py-3">Stage</th>
                <th className="w-[12%] px-3 py-3">Deal Value</th>
                <th className="w-[13%] px-3 py-3">AI Score</th>
                <th className="w-[23%] px-3 py-3">Last Objection / Signal</th>
                <th className="w-[17%] px-3 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredLeads.map((lead) => (
                <tr
                  key={lead.id}
                  onClick={() => handleOpenLead(lead)}
                  className="cursor-pointer transition hover:bg-slate-800/40"
                >
                  <td className="px-3 py-3">
                    <div className="truncate font-semibold text-white">{lead.name}</div>
                    <div className="truncate text-xs text-slate-400">
                      {lead.company} · <span className="text-slate-500">{lead.source_channel}</span>
                    </div>
                  </td>
                  <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                    <select
                      value={lead.stage}
                      disabled={busy}
                      onChange={(e) => handleStageChange(lead.id, e.target.value)}
                      className={`w-full rounded-lg border px-2 py-1 text-xs font-medium focus:outline-none ${getStageBadgeClass(
                        lead.stage
                      )} bg-slate-950`}
                    >
                      {STAGES.map((st) => (
                        <option key={st} value={st} className="bg-slate-900 text-slate-100">
                          {st}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-3 font-mono text-xs font-medium text-slate-200 tabular-nums">
                    {formatCurrency(lead.deal_value)}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-sm font-bold text-white tabular-nums">
                        {lead.score}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getTierBadgeClass(
                          lead.tier
                        )}`}
                      >
                        {lead.tier}
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <div className="truncate text-xs text-slate-300">
                      {lead.last_objection || 'No active objection'}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                      <Clock className="h-3 w-3 shrink-0" />
                      <span className="truncate">
                        {formatRelativeTime(lead.last_activity_at)} · {lead.event_count} signals
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      <button
                        onClick={() => handleOpenLead(lead)}
                        className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs font-medium text-slate-300 hover:border-indigo-500 hover:text-white"
                      >
                        Signals
                      </button>
                      <button
                        onClick={() => onOpenFollowup(lead.id)}
                        className="rounded-lg bg-indigo-500/20 px-2 py-1 text-xs font-medium text-indigo-300 hover:bg-indigo-500/30"
                      >
                        Follow-up
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredLeads.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                    No leads match your current filter criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {activeLead && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/75 backdrop-blur-sm">
          <div className="flex h-full w-full max-w-lg flex-col border-l border-slate-800 bg-slate-900 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-800 p-5">
              <div>
                <div className="flex items-center gap-2.5">
                  <h3 className="text-lg font-bold text-white">{activeLead.name}</h3>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${getTierBadgeClass(
                      activeLead.tier
                    )}`}
                  >
                    {activeLead.score}/99 · {activeLead.tier}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  {activeLead.role} at {activeLead.company} · {formatCurrency(activeLead.deal_value)}
                </p>
              </div>
              <button
                onClick={() => setSelectedLead(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/10 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  AI Score Rationale
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                  {activeLead.score_rationale}
                </p>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Last Recorded Objection
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={objectionDraft}
                    onChange={(e) => setObjectionDraft(e.target.value)}
                    placeholder="Record deal blocker or buyer objection..."
                    className="flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    onClick={handleSaveObjection}
                    disabled={busy}
                    className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-white hover:bg-slate-700"
                  >
                    Save
                  </button>
                </div>
              </div>

              <form
                onSubmit={handleLogEvent}
                className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                  <Zap className="h-3.5 w-3.5 text-amber-400" />
                  Log Touchpoint Signal (Auto-recalculates AI Score)
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <select
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value)}
                    className="rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                  >
                    {EVENT_TYPES.map((ev) => (
                      <option key={ev.value} value={ev.value}>
                        {ev.label} ({ev.delta} pts)
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={eventNotes}
                    onChange={(e) => setEventNotes(e.target.value)}
                    placeholder="Context note (optional)"
                    className="rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-indigo-600 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
                >
                  {busy ? 'Scoring Signal...' : 'Record Touchpoint & Re-score'}
                </button>
              </form>

              <div>
                <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Touchpoint History ({activeLead.events?.length || 0})
                </h4>
                <div className="space-y-2">
                  {(activeLead.events || []).map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-start justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2.5 text-xs"
                    >
                      <div>
                        <span className="font-mono font-semibold text-slate-200">
                          {ev.event_type}
                        </span>
                        {ev.notes && <p className="mt-0.5 text-slate-400">{ev.notes}</p>}
                      </div>
                      <div className="text-right">
                        <span
                          className={`font-mono font-semibold ${
                            ev.weight >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {ev.weight >= 0 ? `+${ev.weight}` : ev.weight}
                        </span>
                        <div className="text-[11px] text-slate-500">
                          {formatRelativeTime(ev.occurred_at)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="border-t border-slate-800 p-4">
              <button
                onClick={() => {
                  const id = activeLead.id;
                  setSelectedLead(null);
                  onOpenFollowup(id);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
              >
                <MessageSquarePlus className="h-4 w-4" />
                Draft AI Follow-up for {activeLead.name.split(' ')[0]}
              </button>
            </div>
          </div>
        </div>
      )}

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Add New B2B Lead</h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateLead} className="space-y-3.5 text-sm">
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  required
                  placeholder="Contact Name *"
                  value={newLead.name}
                  onChange={(e) => setNewLead({ ...newLead, name: e.target.value })}
                  className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
                <input
                  required
                  placeholder="Company *"
                  value={newLead.company}
                  onChange={(e) => setNewLead({ ...newLead, company: e.target.value })}
                  className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  required
                  type="email"
                  placeholder="Work Email *"
                  value={newLead.email}
                  onChange={(e) => setNewLead({ ...newLead, email: e.target.value })}
                  className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
                <input
                  placeholder="Role / Title"
                  value={newLead.role}
                  onChange={(e) => setNewLead({ ...newLead, role: e.target.value })}
                  className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  type="number"
                  min="0"
                  placeholder="Deal Value ($)"
                  value={newLead.deal_value}
                  onChange={(e) => setNewLead({ ...newLead, deal_value: e.target.value })}
                  className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
                <select
                  value={newLead.stage}
                  onChange={(e) => setNewLead({ ...newLead, stage: e.target.value })}
                  className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-slate-100 focus:border-indigo-500 focus:outline-none"
                >
                  {STAGES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <select
                  value={newLead.source_channel}
                  onChange={(e) => setNewLead({ ...newLead, source_channel: e.target.value })}
                  className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-slate-100 focus:border-indigo-500 focus:outline-none"
                >
                  {['LinkedIn', 'Inbound Demo', 'Organic Search', 'Referral', 'X', 'Partner'].map(
                    (ch) => (
                      <option key={ch} value={ch}>
                        {ch}
                      </option>
                    )
                  )}
                </select>
              </div>

              <select
                value={newLead.initial_event}
                onChange={(e) => setNewLead({ ...newLead, initial_event: e.target.value })}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-slate-100 focus:border-indigo-500 focus:outline-none"
              >
                {EVENT_TYPES.map((ev) => (
                  <option key={ev.value} value={ev.value}>
                    Initial Signal: {ev.label} ({ev.delta})
                  </option>
                ))}
              </select>

              <input
                placeholder="Initial objection / blocker (optional)"
                value={newLead.last_objection}
                onChange={(e) => setNewLead({ ...newLead, last_objection: e.target.value })}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-slate-100 focus:border-indigo-500 focus:outline-none"
              />

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {busy ? 'Creating & Scoring...' : 'Create & Score Lead'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
