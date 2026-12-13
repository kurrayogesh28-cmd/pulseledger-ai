import React, { useCallback, useEffect, useState } from 'react';
import { Menu, RefreshCw } from 'lucide-react';
import { api } from './api';
import AnalyticsDashboard from './components/AnalyticsDashboard';
import CampaignGenerator from './components/CampaignGenerator';
import ContentStudio from './components/ContentStudio';
import FollowupAssistant from './components/FollowupAssistant';
import LeadPipeline from './components/LeadPipeline';
import LeadScoringView from './components/LeadScoringView';
import Sidebar, { NAV_ITEMS } from './components/Sidebar';
import SocialPlanner from './components/SocialPlanner';

export default function App() {
  const [activeView, setActiveView] = useState('analytics');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [preselectedLeadId, setPreselectedLeadId] = useState(null);

  const [aiStatus, setAiStatus] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [leads, setLeads] = useState([]);
  const [followups, setFollowups] = useState([]);
  const [contentItems, setContentItems] = useState([]);
  const [plannerPosts, setPlannerPosts] = useState([]);
  const [campaigns, setCampaigns] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [apiError, setApiError] = useState('');

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    setApiError('');
    try {
      const [healthRes, analyticsRes, leadsRes, followupsRes, contentRes, plannerRes, campaignsRes] =
        await Promise.all([
          api.getHealth(),
          api.getAnalytics(),
          api.getLeads(),
          api.getFollowups(),
          api.getContent(),
          api.getPlannerPosts(),
          api.getCampaigns(),
        ]);
      setAiStatus(healthRes.ai);
      setAnalytics(analyticsRes);
      setLeads(leadsRes.leads || []);
      setFollowups(followupsRes.followups || []);
      setContentItems(contentRes.items || []);
      setPlannerPosts(plannerRes.posts || []);
      setCampaigns(campaignsRes.campaigns || []);
    } catch (err) {
      setApiError(err.message || 'Unable to connect to PulseLedger API backend.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const handleOpenFollowup = (leadId) => {
    setPreselectedLeadId(leadId);
    setActiveView('followups');
  };

  const activeNav = NAV_ITEMS.find((n) => n.id === activeView) || NAV_ITEMS[0];

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      <Sidebar
        activeView={activeView}
        onNavigate={setActiveView}
        aiStatus={aiStatus}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-800/80 bg-slate-950/90 px-4 backdrop-blur md:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-800 p-2 text-slate-300 hover:bg-slate-900 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white">{activeNav.label}</h1>
              <p className="hidden text-xs text-slate-400 sm:block">
                PulseLedger AI · Live Signal-to-Revenue Automation
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`hidden items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium sm:inline-flex ${
                aiStatus?.mode === 'live_gemini'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  aiStatus?.mode === 'live_gemini' ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              {aiStatus?.mode === 'live_gemini'
                ? `Gemini (${aiStatus.model})`
                : 'Graceful AI Fallback'}
            </span>
            <button
              onClick={refreshAll}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-700"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Sync
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6">
          {apiError && (
            <div className="mb-5 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
              Backend connection notice: {apiError} — ensure FastAPI is running on port 8000.
            </div>
          )}

          {loading ? (
            <div className="flex h-72 items-center justify-center text-sm text-slate-400">
              Initializing PulseLedger AI workspace...
            </div>
          ) : (
            <>
              {activeView === 'analytics' && (
                <AnalyticsDashboard
                  analytics={analytics}
                  onNavigate={setActiveView}
                  onSelectLeadForFollowup={handleOpenFollowup}
                />
              )}
              {activeView === 'leads' && (
                <LeadPipeline
                  leads={leads}
                  onRefresh={refreshAll}
                  onOpenFollowup={handleOpenFollowup}
                />
              )}
              {activeView === 'scoring' && (
                <LeadScoringView
                  leads={leads}
                  onRefresh={refreshAll}
                  onOpenFollowup={handleOpenFollowup}
                />
              )}
              {activeView === 'followups' && (
                <FollowupAssistant
                  leads={leads}
                  followups={followups}
                  preselectedLeadId={preselectedLeadId}
                  onRefresh={refreshAll}
                />
              )}
              {activeView === 'content' && (
                <ContentStudio
                  items={contentItems}
                  onRefresh={refreshAll}
                  onOpenPlanner={() => setActiveView('planner')}
                />
              )}
              {activeView === 'planner' && (
                <SocialPlanner posts={plannerPosts} onRefresh={refreshAll} />
              )}
              {activeView === 'campaigns' && (
                <CampaignGenerator
                  campaigns={campaigns}
                  onRefresh={refreshAll}
                  onOpenPlanner={() => setActiveView('planner')}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
