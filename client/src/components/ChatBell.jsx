import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useChatSocket } from '../hooks/useChatSocket';

/**
 * Navbar chat icon with a live unread badge. Updates in real-time via the
 * socket, and re-fetches the count on window focus as a belt-and-braces
 * defense against missed events.
 */
export default function ChatBell() {
  const [unread, setUnread] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const data = await api('/chat/unread');
      setUnread(data.unread || 0);
    } catch {
      // Silent — the badge is non-critical.
    }
  }, []);

  useEffect(() => {
    refresh();
    const onFocus = () => refresh();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refresh]);

  useChatSocket('message:new', refresh);
  useChatSocket('thread:read', refresh);

  return (
    <Link to="/messages" className="nav-link fontInter position-relative" title="Messages">
      <i className="bi bi-chat-left-text-fill"></i>
      {unread > 0 && (
        <span
          className="position-absolute translate-middle badge rounded-pill bg-danger"
          style={{ top: '8px', right: '-2px', fontSize: '0.65rem' }}
        >
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </Link>
  );
}
