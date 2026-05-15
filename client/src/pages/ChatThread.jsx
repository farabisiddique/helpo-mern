import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { useChatSocket } from '../hooks/useChatSocket';

function initials(name = '') {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase() || '').join('') || '?';
}

function sameDay(a, b) {
  const da = new Date(a);
  const db = new Date(b);
  return da.toDateString() === db.toDateString();
}

function dayLabel(d) {
  const date = new Date(d);
  const today = new Date();
  const yesterday = new Date(); yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  const diffDays = Math.floor((Date.now() - date.getTime()) / 86400000);
  if (diffDays < 7) return date.toLocaleDateString(undefined, { weekday: 'long' });
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: diffDays > 365 ? 'numeric' : undefined });
}

function timeLabel(d) {
  return new Date(d).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export default function ChatThread() {
  const { id } = useParams();
  const { user } = useAuth();
  const myId = user?.id;

  const [thread, setThread] = useState(null);
  const [messages, setMessages] = useState([]);
  const [error, setError] = useState(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  const listRef = useRef(null);
  const inputRef = useRef(null);

  const scrollToBottom = useCallback(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  // Load thread + initial messages.
  useEffect(() => {
    let cancelled = false;
    setThread(null);
    setMessages([]);
    setError(null);

    Promise.all([
      api(`/chat/threads/${id}`),
      api(`/chat/threads/${id}/messages?limit=100`),
    ])
      .then(([t, m]) => {
        if (cancelled) return;
        setThread(t.thread);
        setMessages(m.messages);
        // Mark this thread as read.
        api(`/chat/threads/${id}/read`, { method: 'POST' }).catch(() => {});
      })
      .catch((err) => !cancelled && setError(err.message));

    return () => { cancelled = true; };
  }, [id]);

  // Auto-scroll on new messages or initial load.
  useEffect(() => {
    requestAnimationFrame(scrollToBottom);
  }, [messages.length, scrollToBottom]);

  // Focus input when the thread loads.
  useEffect(() => {
    if (thread) inputRef.current?.focus();
  }, [thread]);

  // Real-time: new message arrived. If it's for this thread, append it; if
  // from the other side, mark read so our unread doesn't grow on the server.
  useChatSocket('message:new', useCallback((payload) => {
    if (payload.threadId !== id) return;
    setMessages((prev) => {
      // De-dupe: the sender already added optimistically.
      if (prev.some((m) => String(m._id) === String(payload.message._id))) return prev;
      return [...prev, payload.message];
    });
    if (String(payload.message.senderId) !== String(myId)) {
      api(`/chat/threads/${id}/read`, { method: 'POST' }).catch(() => {});
    }
  }, [id, myId]));

  async function send(e) {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setText('');
    try {
      const res = await api(`/chat/threads/${id}/messages`, {
        method: 'POST',
        body: { text: body },
      });
      // On localhost the socket emit can land before the HTTP response, so
      // dedupe here too — both paths converge on the same Message._id.
      setMessages((prev) => {
        if (prev.some((m) => String(m._id) === String(res.message._id))) return prev;
        return [...prev, res.message];
      });
    } catch (err) {
      setText(body); // restore so the user can retry
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  function onKeyDown(e) {
    // Enter sends, Shift+Enter inserts a newline.
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send(e);
    }
  }

  if (error && !thread) return <div className="page-container"><div className="alert alert-danger">{error}</div></div>;
  if (!thread) return <div className="page-container"><p className="text-muted">Loading…</p></div>;

  const other = thread.other;

  return (
    <div className="page-container chat-thread-page" style={{ maxWidth: 820 }}>
      <div className="chat-thread-shell">
        <header className="chat-thread-header">
          <Link to="/messages" className="chat-back-btn" title="Back to inbox">
            <i className="bi bi-arrow-left"></i>
          </Link>
          <Link to={`/users/${other.id}`} className="chat-avatar">
            {other.avatarUrl ? <img src={other.avatarUrl} alt={other.name} /> : <span>{initials(other.name)}</span>}
          </Link>
          <div className="flex-grow-1 min-w-0">
            <Link to={`/users/${other.id}`} className="chat-thread-name">{other.name}</Link>
            {other.designation && <div className="chat-thread-sub">{other.designation}</div>}
          </div>
          {thread.order && (
            <Link to={`/orders/${thread.order._id || thread.order.id}`} className="chat-thread-order-pill" title="Open order">
              <i className="bi bi-link-45deg"></i> {thread.order.title}
            </Link>
          )}
        </header>

        <div ref={listRef} className="chat-thread-list">
          {messages.length === 0 ? (
            <div className="chat-empty">
              <div style={{ fontSize: 36 }}>👋</div>
              <p className="text-muted mt-2 mb-0">Say hi to {other.name.split(' ')[0]}.</p>
            </div>
          ) : (
            messages.map((m, i) => {
              const mine = String(m.senderId) === String(myId);
              const prev = messages[i - 1];
              const showDay = !prev || !sameDay(prev.createdAt, m.createdAt);
              return (
                <div key={m._id}>
                  {showDay && <div className="chat-day-divider"><span>{dayLabel(m.createdAt)}</span></div>}
                  <div className={`chat-bubble-row ${mine ? 'mine' : 'theirs'}`}>
                    {!mine && (
                      <div className="chat-avatar small">
                        {other.avatarUrl ? <img src={other.avatarUrl} alt="" /> : <span>{initials(other.name)}</span>}
                      </div>
                    )}
                    <div className={`chat-bubble ${mine ? 'mine' : 'theirs'}`}>
                      <div className="chat-bubble-text">{m.text}</div>
                      <div className="chat-bubble-time">{timeLabel(m.createdAt)}</div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <form onSubmit={send} className="chat-thread-input">
          <textarea
            ref={inputRef}
            className="chat-input-field"
            placeholder={`Message ${other.name}…`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            rows={1}
            maxLength={5000}
          />
          <button
            type="submit"
            disabled={!text.trim() || sending}
            className="chat-send-btn"
            title="Send (Enter)"
          >
            <i className="bi bi-send-fill"></i>
          </button>
        </form>
        {error && <div className="alert alert-danger py-2 mt-2 mb-0">{error}</div>}
      </div>
    </div>
  );
}
