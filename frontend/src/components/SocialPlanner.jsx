import React, { useState } from 'react';
import { ArrowRight, Calendar, Plus, Trash2, X } from 'lucide-react';
import { api } from '../api';
import { PLANNER_CHANNELS, getChannelBadgeClass, getStatusBadgeClass } from '../utils';

const NEXT_STATUS = {
  Draft: 'Scheduled',
  Scheduled: 'Published',
  Published: 'Draft',
};

export default function SocialPlanner({ posts, onRefresh }) {
  const [channelFilter, setChannelFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [showAdd, setShowAdd] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const today = new Date().toISOString().slice(0, 10);
  const [newPost, setNewPost] = useState({
    channel: 'LinkedIn',
    title: '',
    copy: '',
    scheduled_date: today,
    status: 'Scheduled',
  });

  const filteredPosts = posts.filter((p) => {
    if (channelFilter !== 'All' && p.channel !== channelFilter) return false;
    if (statusFilter !== 'All' && p.status !== statusFilter) return false;
    return true;
  });

  const handleTransition = async (post) => {
    setBusyId(post.id);
    setError('');
    try {
      await api.updatePlannerPost(post.id, { status: NEXT_STATUS[post.status] || 'Scheduled' });
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleDateChange = async (postId, scheduled_date) => {
    try {
      await api.updatePlannerPost(postId, { scheduled_date });
      await onRefresh();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (postId) => {
    try {
      await api.deletePlannerPost(postId);
      await onRefresh();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.createPlannerPost(newPost);
      setShowAdd(false);
      setNewPost({
        channel: 'LinkedIn',
        title: '',
        copy: '',
        scheduled_date: today,
        status: 'Scheduled',
      });
      await onRefresh();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-800/80 bg-slate-900/70 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {['All', ...PLANNER_CHANNELS].map((ch) => (
            <button
              key={ch}
              onClick={() => setChannelFilter(ch)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                channelFilter === ch
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-950 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              {ch}
            </button>
          ))}
          <span className="mx-1 hidden h-4 w-px bg-slate-800 sm:inline-block" />
          {['All', 'Draft', 'Scheduled', 'Published'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                statusFilter === st
                  ? 'border-indigo-500/50 bg-indigo-500/20 text-indigo-200'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <button
          onClick={() => setShowAdd(true)}
          className="inline-flex w-fit shrink-0 items-center justify-center gap-2 self-end rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 lg:self-auto"
        >
          <Plus className="h-4 w-4" />
          Add Post to Queue
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
          {error}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filteredPosts.map((post) => {
          const nextLabel = NEXT_STATUS[post.status] || 'Scheduled';
          return (
            <div
              key={post.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-800/80 bg-slate-900/70 p-4 space-y-3"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getChannelBadgeClass(
                      post.channel
                    )}`}
                  >
                    {post.channel}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getStatusBadgeClass(
                      post.status
                    )}`}
                  >
                    {post.status}
                  </span>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-white">{post.title}</h4>
                  <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-slate-300">
                    {post.copy}
                  </p>
                </div>
              </div>

              <div className="space-y-3 border-t border-slate-800/80 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <Calendar className="h-3.5 w-3.5 text-slate-500" />
                    <input
                      type="date"
                      value={post.scheduled_date}
                      onChange={(e) => handleDateChange(post.id, e.target.value)}
                      className="rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-200 focus:border-indigo-500 focus:outline-none"
                    />
                  </label>
                  {post.campaign_id && (
                    <span className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-medium text-violet-300">
                      Campaign #{post.campaign_id}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <button
                    onClick={() => handleTransition(post)}
                    disabled={busyId === post.id}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600/20 py-1.5 text-xs font-semibold text-indigo-300 transition hover:bg-indigo-600/30"
                  >
                    {post.status}
                    <ArrowRight className="h-3.5 w-3.5" />
                    {nextLabel}
                  </button>
                  <button
                    onClick={() => handleDelete(post.id)}
                    className="rounded-xl border border-slate-800 bg-slate-950 p-1.5 text-slate-500 hover:border-rose-500/40 hover:text-rose-400"
                    title="Delete post"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {filteredPosts.length === 0 && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 py-12 text-center text-sm text-slate-500">
          No scheduled posts match the selected filters.
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Schedule Social Post</h3>
              <button
                onClick={() => setShowAdd(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={newPost.channel}
                  onChange={(e) => setNewPost({ ...newPost, channel: e.target.value })}
                  className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-slate-100"
                >
                  {PLANNER_CHANNELS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={newPost.scheduled_date}
                  onChange={(e) => setNewPost({ ...newPost, scheduled_date: e.target.value })}
                  className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-slate-100"
                />
              </div>
              <input
                required
                placeholder="Post Title *"
                value={newPost.title}
                onChange={(e) => setNewPost({ ...newPost, title: e.target.value })}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-slate-100"
              />
              <textarea
                required
                rows={4}
                placeholder="Channel-ready copy *"
                value={newPost.copy}
                onChange={(e) => setNewPost({ ...newPost, copy: e.target.value })}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-slate-100"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="rounded-xl border border-slate-700 px-4 py-2 text-xs text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                >
                  Save Post
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
