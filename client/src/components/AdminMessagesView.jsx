import React, { useEffect, useState, useCallback } from 'react';
import {
  RefreshCw,
  Mail,
  Check,
  Archive,
  Inbox,
  AlertTriangle,
  RotateCcw
} from 'lucide-react';
import { contactService } from '../services/api';

const FILTER_TABS = [
  { id: 'all', label: 'All' },
  { id: 'new', label: 'New' },
  { id: 'read', label: 'Read' },
  { id: 'archived', label: 'Archived' }
];

const formatDateTime = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const STATUS_LABELS = {
  new: 'New',
  read: 'Read',
  archived: 'Archived'
};

const AdminMessagesView = ({ onUnreadChange }) => {
  const [filter, setFilter] = useState('all');
  const [messages, setMessages] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const syncUnreadCount = useCallback(async () => {
    if (!onUnreadChange) return;
    try {
      const unread = await contactService.list('new');
      onUnreadChange(unread.length);
    } catch {
      // Keep previous count if background check fails
    }
  }, [onUnreadChange]);

  const loadMessages = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await contactService.list(filter);
      setMessages(list);
      setSelectedId((prev) => {
        if (prev && list.some((m) => m._id === prev)) return prev;
        return list[0]?._id || null;
      });
      if (filter === 'all') {
        const unread = list.filter((m) => m.status === 'new').length;
        if (onUnreadChange) onUnreadChange(unread);
      } else if (filter === 'new' && onUnreadChange) {
        onUnreadChange(list.length);
      }
    } catch (err) {
      setError(err.message || 'Failed to load messages');
    } finally {
      setLoading(false);
    }
  }, [filter, onUnreadChange]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  const handleStatusUpdate = async (msg, nextStatus) => {
    if (!msg || msg.status === nextStatus) return;
    setBusyId(msg._id);
    setNotice(null);
    try {
      await contactService.updateStatus(msg._id, nextStatus);
      setMessages((prev) => {
        const updated = prev.map((item) =>
          item._id === msg._id ? { ...item, status: nextStatus } : item
        );
        return filter === 'all' ? updated : updated.filter((item) => item.status === filter);
      });
      setNotice({
        type: 'success',
        text: `Marked message from ${msg.name} as ${STATUS_LABELS[nextStatus].toLowerCase()}.`
      });
      syncUnreadCount();
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Could not update message.' });
    } finally {
      setBusyId(null);
    }
  };

  const selectedMessage = messages.find((m) => m._id === selectedId) || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-paper-line dark:border-ink-rule">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-ink dark:text-[#F2EFE9]">
            Reader messages
          </h1>
          <p className="text-sm text-ink-soft dark:text-[#B8B2A8] mt-1">
            Submissions from the public contact form saved directly for the editorial desk.
          </p>
        </div>

        <button
          type="button"
          onClick={loadMessages}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-sm border border-paper-line dark:border-ink-rule bg-paper-card dark:bg-ink-charcoal text-ink dark:text-[#F2EFE9] hover:border-lapis dark:hover:border-lapis-dark transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <RefreshCw size={14} strokeWidth={1.75} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {/* Filter tabs */}
      <div className="flex items-center gap-1 p-1 bg-paper-tint dark:bg-ink-band border border-paper-line dark:border-ink-rule rounded-sm w-fit">
        {FILTER_TABS.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap ${
                active
                  ? 'bg-paper-card dark:bg-ink-charcoal text-ink dark:text-[#F2EFE9] font-semibold'
                  : 'text-ink-muted dark:text-[#9E988E] hover:text-ink dark:hover:text-[#F2EFE9]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          role="status"
          className={`px-4 py-2.5 text-sm border rounded-sm ${
            notice.type === 'success'
              ? 'border-paper-line dark:border-ink-rule bg-paper-tint dark:bg-ink-charcoal text-ink dark:text-[#F2EFE9]'
              : 'border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 text-red-800 dark:text-red-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      {error ? (
        <div className="bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule p-8 text-center">
          <AlertTriangle className="w-6 h-6 text-red-600 dark:text-red-400 mx-auto mb-2" strokeWidth={1.75} />
          <p className="text-sm text-ink-soft dark:text-[#B8B2A8] mb-4">{error}</p>
          <button
            type="button"
            onClick={loadMessages}
            className="px-4 py-2 text-xs font-semibold rounded-sm bg-lapis text-white dark:bg-lapis-dark dark:text-ink-obsidian"
          >
            Try again
          </button>
        </div>
      ) : loading ? (
        <div className="border border-paper-line dark:border-ink-rule bg-paper-card dark:bg-ink-charcoal divide-y divide-paper-line dark:divide-ink-rule animate-pulse">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-20 px-5 py-4" />
          ))}
        </div>
      ) : messages.length === 0 ? (
        <div className="bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule py-14 px-6 text-center">
          <Inbox className="w-6 h-6 text-ink-muted dark:text-[#9E988E] mx-auto mb-2.5" strokeWidth={1.75} />
          <p className="text-sm font-medium text-ink dark:text-[#F2EFE9]">
            {filter === 'all' ? 'No reader messages yet' : `No ${filter} messages`}
          </p>
          <p className="text-xs text-ink-muted dark:text-[#9E988E] mt-1">
            Messages sent through the Contact page will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 border border-paper-line dark:border-ink-rule bg-paper-card dark:bg-ink-charcoal">
          {/* Message list */}
          <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-paper-line dark:border-ink-rule divide-y divide-paper-line dark:divide-ink-rule max-h-[560px] overflow-y-auto">
            {messages.map((msg) => {
              const selected = msg._id === selectedId;
              const isNew = msg.status === 'new';
              return (
                <button
                  key={msg._id}
                  type="button"
                  onClick={() => setSelectedId(msg._id)}
                  className={`w-full text-left px-4 py-3.5 transition-colors ${
                    selected
                      ? 'bg-paper-tint dark:bg-ink-obsidian/60'
                      : 'hover:bg-paper-tint/50 dark:hover:bg-ink-obsidian/30'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span
                      className={`text-sm truncate ${
                        isNew
                          ? 'font-semibold text-ink dark:text-[#F2EFE9]'
                          : 'font-medium text-ink-soft dark:text-[#C8C2B8]'
                      }`}
                    >
                      {msg.name}
                    </span>
                    <span className="text-[11px] text-ink-muted dark:text-[#9E988E] tabular-nums shrink-0">
                      {formatDateTime(msg.createdAt)}
                    </span>
                  </div>
                  <p className="text-[11px] text-ink-muted dark:text-[#9E988E] mt-0.5 truncate">
                    {STATUS_LABELS[msg.status] || msg.status} · {msg.email}
                  </p>
                  <p className="text-xs text-ink-soft dark:text-[#B8B2A8] mt-1.5 line-clamp-2">
                    {msg.message}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Reading pane */}
          <div className="lg:col-span-7 p-6 flex flex-col justify-between min-h-[320px]">
            {selectedMessage ? (
              <>
                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-paper-line dark:border-ink-rule">
                    <div className="min-w-0">
                      <h2 className="font-display text-xl font-semibold text-ink dark:text-[#F2EFE9]">
                        {selectedMessage.name}
                      </h2>
                      <p className="text-xs text-ink-muted dark:text-[#9E988E] mt-1 tabular-nums">
                        {selectedMessage.email} · {formatDateTime(selectedMessage.createdAt)} ·{' '}
                        {STATUS_LABELS[selectedMessage.status] || selectedMessage.status}
                      </p>
                    </div>
                  </div>

                  <p className="mt-5 text-[15px] leading-[1.7] text-ink-soft dark:text-[#D5CFC6] whitespace-pre-wrap">
                    {selectedMessage.message}
                  </p>
                </div>

                <div className="pt-5 mt-8 border-t border-paper-line dark:border-ink-rule flex flex-wrap items-center gap-2.5">
                  <a
                    href={`mailto:${encodeURIComponent(selectedMessage.email)}?subject=${encodeURIComponent('Re: Your note to NeoPress')}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-sm bg-lapis text-white dark:bg-lapis-dark dark:text-ink-obsidian hover:opacity-90 transition-opacity whitespace-nowrap"
                  >
                    <Mail size={14} strokeWidth={1.75} />
                    Reply by email
                  </a>

                  {selectedMessage.status !== 'read' ? (
                    <button
                      type="button"
                      disabled={busyId === selectedMessage._id}
                      onClick={() => handleStatusUpdate(selectedMessage, 'read')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-sm border border-paper-line dark:border-ink-rule text-ink dark:text-[#F2EFE9] hover:bg-paper-tint dark:hover:bg-ink-obsidian/50 transition-colors whitespace-nowrap disabled:opacity-55"
                    >
                      <Check size={14} strokeWidth={1.75} />
                      Mark read
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === selectedMessage._id}
                      onClick={() => handleStatusUpdate(selectedMessage, 'new')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-sm border border-paper-line dark:border-ink-rule text-ink dark:text-[#F2EFE9] hover:bg-paper-tint dark:hover:bg-ink-obsidian/50 transition-colors whitespace-nowrap disabled:opacity-55"
                    >
                      <RotateCcw size={14} strokeWidth={1.75} />
                      Mark unread
                    </button>
                  )}

                  {selectedMessage.status !== 'archived' && (
                    <button
                      type="button"
                      disabled={busyId === selectedMessage._id}
                      onClick={() => handleStatusUpdate(selectedMessage, 'archived')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-sm border border-paper-line dark:border-ink-rule text-ink-soft dark:text-[#B8B2A8] hover:text-ink dark:hover:text-[#F2EFE9] hover:bg-paper-tint dark:hover:bg-ink-obsidian/50 transition-colors whitespace-nowrap disabled:opacity-55"
                    >
                      <Archive size={14} strokeWidth={1.75} />
                      Archive
                    </button>
                  )}
                </div>
              </>
            ) : (
              <p className="text-sm text-ink-muted dark:text-[#9E988E]">
                Select a message to read and reply.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminMessagesView;
