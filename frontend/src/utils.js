export const STAGES = ['New', 'Qualified', 'Proposal', 'Won', 'Lost'];
export const TIERS = ['Hot', 'Warm', 'Cold'];
export const EVENT_TYPES = [
  { value: 'demo_request', label: 'Demo Request', delta: '+28' },
  { value: 'reply_positive', label: 'Positive Reply', delta: '+24' },
  { value: 'proposal_opened', label: 'Proposal Opened', delta: '+22' },
  { value: 'pricing_view', label: 'Pricing View', delta: '+15' },
  { value: 'email_open', label: 'Email Open', delta: '+8' },
  { value: 'stall', label: 'Deal Stall', delta: '-14' },
];
export const PLANNER_CHANNELS = ['LinkedIn', 'X', 'Instagram', 'YouTube Shorts'];
export const FOLLOWUP_CHANNELS = ['Email', 'WhatsApp', 'LinkedIn'];

export function formatCurrency(value) {
  const num = Number(value || 0);
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatRelativeTime(isoString) {
  if (!isoString) return '—';
  const hasTz = /[zZ]|[+-]\d{2}:?\d{2}$/.test(isoString);
  const date = new Date(hasTz ? isoString : `${isoString}Z`);
  const diffMs = Math.max(0, Date.now() - date.getTime());
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

export function getTierBadgeClass(tier) {
  switch (tier) {
    case 'Hot':
      return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
    case 'Warm':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    default:
      return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
  }
}

export function getStageBadgeClass(stage) {
  switch (stage) {
    case 'Won':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    case 'Proposal':
      return 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30';
    case 'Qualified':
      return 'bg-violet-500/15 text-violet-300 border-violet-500/30';
    case 'Lost':
      return 'bg-slate-700/40 text-slate-400 border-slate-700';
    default:
      return 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30';
  }
}

export function getStatusBadgeClass(status) {
  switch (status) {
    case 'Published':
    case 'Sent':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    case 'Scheduled':
      return 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30';
    default:
      return 'bg-slate-800 text-slate-300 border-slate-700';
  }
}

export function getChannelBadgeClass(channel) {
  switch (channel) {
    case 'LinkedIn':
      return 'bg-blue-500/15 text-blue-300 border-blue-500/30';
    case 'X':
      return 'bg-slate-700/60 text-slate-200 border-slate-600';
    case 'Instagram':
      return 'bg-pink-500/15 text-pink-300 border-pink-500/30';
    case 'YouTube Shorts':
      return 'bg-red-500/15 text-red-300 border-red-500/30';
    case 'WhatsApp':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    default:
      return 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30';
  }
}
