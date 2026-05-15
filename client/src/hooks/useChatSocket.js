import { useEffect } from 'react';
import { getSocket } from '../lib/socket';
import { useAuth } from '../auth/AuthContext';

/**
 * Subscribe to a socket event for the duration of a component's lifetime.
 *   useChatSocket('message:new', (payload) => { ... });
 *
 * Returns nothing; cleanup happens on unmount.
 */
export function useChatSocket(event, handler) {
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return undefined;
    const s = getSocket();
    if (!s) return undefined;
    s.on(event, handler);
    return () => {
      s.off(event, handler);
    };
  }, [event, handler, user]);
}
