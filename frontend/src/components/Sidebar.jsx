import React from 'react';
import {
  Activity,
  BarChart3,
  CalendarClock,
  FileText,
  Flame,
  Megaphone,
  MessageSquareShare,
  Users,
  X,
} from 'lucide-react';

export const NAV_ITEMS = [
  { id: 'analytics', label: 'Analytics Hub', icon: BarChart3, badge: 'Live SQL' },
  { id: 'leads', label: 'Lead Pipeline', icon: Users, badge: 'CRM' },
  { id: 'scoring', label: 'AI Lead Scoring', icon: Flame, badge: '14d Decay' },
  { id: 'followups', label: 'Follow-up AI', icon: MessageSquareShare, badge: '3-Ch' },
  { id: 'content', label: 'Content Studio', icon: FileText, badge: 'Library' },
  { id: 'planner', label: 'Social Planner', icon: CalendarClock, badge: 'Queue' },
  { id: 'campaigns', label: 'Campaigns', icon: Megaphone, badge: 'Auto-Push' },
];

export default function Sidebar({ activeView, onNavigate, aiStatus, mobileOpen, onCloseMobile }) {
  const isLive = aiStatus?.mode === 'live_gemini';

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/80 backdrop-blur-sm lg:hidden"
          onClick={onCloseMobile}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-800/80 bg-slate-950 transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-500/20">
              <Activity className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-white">PulseLedger AI</div>
              <div className="text-[11px] font-medium text-indigo-400">Signal-to-Revenue OS</div>
            </div>
          </div>
          <button
            onClick={onCloseMobile}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          <div className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Growth Modules
          </div>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onNavigate(item.id);
                  onCloseMobile();
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                  active
                    ? 'bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/30'
                    : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`h-4 w-4 ${active ? 'text-indigo-400' : 'text-slate-500'}`} />
                  {item.label}
                </span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-mono ${
                    active
                      ? 'bg-indigo-500/25 text-indigo-200'
                      : 'bg-slate-900 text-slate-500'
                  }`}
                >
                  {item.badge}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/80 p-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-300">AI Inference Engine</span>
              <span
                className={`h-2 w-2 rounded-full ${
                  isLive ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-amber-400'
                }`}
              />
            </div>
            <div className="mt-1 text-xs text-slate-400">
              {isLive ? `Gemini Live (${aiStatus?.model})` : 'Deterministic Fallback Active'}
            </div>
            <div className="mt-2 border-t border-slate-800 pt-2 text-[10px] text-slate-500">
              Signals → Score → Outreach → Campaigns → Planner
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
