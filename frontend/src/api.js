const API_BASE = import.meta.env.VITE_API_URL || '';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errData = await res.json();
      message = errData.detail || message;
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(message);
  }
  return res.json();
}

export const api = {
  getHealth: () => request('/api/health'),
  getAnalytics: () => request('/api/analytics'),

  getLeads: ({ search = '', stage = 'All', tier = 'All' } = {}) => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (stage && stage !== 'All') params.set('stage', stage);
    if (tier && tier !== 'All') params.set('tier', tier);
    const qs = params.toString();
    return request(`/api/leads${qs ? `?${qs}` : ''}`);
  },
  createLead: (payload) =>
    request('/api/leads', { method: 'POST', body: JSON.stringify(payload) }),
  updateLead: (id, payload) =>
    request(`/api/leads/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  logLeadEvent: (id, payload) =>
    request(`/api/leads/${id}/events`, { method: 'POST', body: JSON.stringify(payload) }),
  scoreLead: (id) =>
    request(`/api/leads/${id}/score`, { method: 'POST' }),

  getFollowups: ({ leadId, status } = {}) => {
    const params = new URLSearchParams();
    if (leadId) params.set('lead_id', leadId);
    if (status && status !== 'All') params.set('status', status);
    const qs = params.toString();
    return request(`/api/followups${qs ? `?${qs}` : ''}`);
  },
  generateFollowup: (payload) =>
    request('/api/followups/generate', { method: 'POST', body: JSON.stringify(payload) }),
  updateFollowup: (id, payload) =>
    request(`/api/followups/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  getContent: () => request('/api/content'),
  generateContent: (payload) =>
    request('/api/content/generate', { method: 'POST', body: JSON.stringify(payload) }),
  pushContentToPlanner: (id) =>
    request(`/api/content/${id}/to-planner`, { method: 'POST' }),

  getPlannerPosts: ({ channel = 'All', status = 'All' } = {}) => {
    const params = new URLSearchParams();
    if (channel && channel !== 'All') params.set('channel', channel);
    if (status && status !== 'All') params.set('status', status);
    const qs = params.toString();
    return request(`/api/planner${qs ? `?${qs}` : ''}`);
  },
  createPlannerPost: (payload) =>
    request('/api/planner', { method: 'POST', body: JSON.stringify(payload) }),
  updatePlannerPost: (id, payload) =>
    request(`/api/planner/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deletePlannerPost: (id) =>
    request(`/api/planner/${id}`, { method: 'DELETE' }),

  getCampaigns: () => request('/api/campaigns'),
  generateCampaign: (payload) =>
    request('/api/campaigns/generate', { method: 'POST', body: JSON.stringify(payload) }),
};
