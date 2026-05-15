import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useChatSocket } from '../hooks/useChatSocket';

function initials(name = '') {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase() || '').join('') || '?';
}

function timeAgo(date) {
  if (!date) return '';
  const d = new Date(date);
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d`;
  return d.toLocaleDateString();
}

export default function ChatInbox() {
  const [threads, setThreads] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      const data = await api('/chat/threads');
      setThreads(data.threads);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Live updates: when a new message lands anywhere, reload the inbox so
  // ordering, previews, and unread badges stay correct.
  useChatSocket('message:new', useCallback(() => { load(); }, [load]));
  useChatSocket('thread:read', useCallback(() => { load(); }, [load]));

  if (error) return <div className="page-container"><div className="alert alert-danger">{error}</div></div>;
  if (!threads) return <div className="page-container"><p className="text-muted">Loading…</p></div>;

  return (
    <div className="page-container" style={{ maxWidth: 820 }}>
      <h1 className="section-title fontInter mb-1">Messages</h1>
      <p className="section-sub mb-4">Chat with seekers and helpers about specific orders.</p>

      {threads.length === 0 ? (
        <div className="bg-white border rounded-3 p-5 text-center">
          <div style={{ fontSize: 44 }}>💬</div>
          <h4 className="mt-3 mb-1">No conversations yet</h4>
          <p className="text-muted mb-0">
            When someone bids on your order — or when you bid on someone else's —
            you'll be able to chat with them here.
          </p>
        </div>
      ) : (
        <div className="chat-inbox">
          {threads.map((t) => (
            <Link key={t.id} to={`/messages/${t.id}`} className={`chat-inbox-row ${t.unread > 0 ? 'unread' : ''}`}>
              <div className="chat-avatar">
                {t.other.avatarUrl
                  ? <img src={t.other.avatarUrl} alt={t.other.name} />
                  : <span>{initials(t.other.name)}</span>}
              </div>
              <div className="chat-inbox-body">
                <div className="d-flex justify-content-between align-items-baseline gap-2">
                  <div className="chat-inbox-name">{t.other.name}</div>
                  <div className="chat-inbox-time">{timeAgo(t.lastMessageAt)}</div>
                </div>
                {t.order && (
                  <div className="chat-inbox-order">
                    re: {t.order.title}
                  </div>
                )}
                <div className="d-flex justify-content-between align-items-center gap-2">
                  <div className="chat-inbox-preview">
                    {t.lastMessageText
                      ? <>{t.lastMessageMine && <span className="text-muted">You: </span>}{t.lastMessageText}</>
                      : <span className="text-muted fst-italic">No messages yet</span>}
                  </div>
                  {t.unread > 0 && <span className="chat-inbox-badge">{t.unread}</span>}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
