import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import api from '../services/api';
import useSocketEvent from '../hooks/useSocketEvent';
import { useToast } from '../context/ToastContext';
import { timeAgo } from '../utils/format';

const TOAST_KIND = {
  APPROACHING: 'info',
  ARRIVED: 'success',
  TRIP_STARTED: 'info',
  TRIP_ENDED: 'info',
  OVERSPEED: 'warning',
  ROUTE_DEVIATION: 'warning',
  DELAY: 'warning',
  SOS: 'error',
  SYSTEM: 'info',
};

export default function NotificationBell() {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const box = useRef(null);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/notifications');
      setItems(data.notifications);
      setUnread(data.unreadCount);
    } catch (e) {
      /* the bell stays empty if the request fails */
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Live notifications pushed by the server.
  useSocketEvent('notification:new', (n) => {
    setItems((list) => (list.some((x) => x.id === n.id) ? list : [n, ...list].slice(0, 100)));
    setUnread((c) => c + 1);
    toast[TOAST_KIND[n.type] || 'info'](n.title, n.message);
  });

  // Close when clicking outside.
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (box.current && !box.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const markRead = async (n) => {
    if (n.isRead) return;
    setItems((list) => list.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
    setUnread((c) => Math.max(0, c - 1));
    try {
      await api.patch(`/notifications/${n.id}/read`);
    } catch (e) {
      load();
    }
  };

  const markAll = async () => {
    setItems((list) => list.map((x) => ({ ...x, isRead: true })));
    setUnread(0);
    try {
      await api.patch('/notifications/read-all');
    } catch (e) {
      load();
    }
  };

  return (
    <div className="relative" ref={box}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Notifications"
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="card fixed inset-x-3 top-16 z-[1500] overflow-hidden sm:absolute sm:inset-auto sm:right-0 sm:top-12 sm:w-96">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <p className="text-sm font-semibold">Notifications</p>
            <button
              onClick={markAll}
              disabled={unread === 0}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 disabled:opacity-40 dark:text-brand-400"
            >
              <CheckCheck className="h-4 w-4" /> Mark all read
            </button>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                You have no notifications yet.
              </p>
            ) : (
              items.map((n) => (
                <button
                  key={n.id}
                  onClick={() => markRead(n)}
                  className={`flex w-full gap-3 border-b border-slate-100 px-4 py-3 text-left last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/50 ${
                    n.isRead ? '' : 'bg-brand-50/60 dark:bg-brand-950/20'
                  }`}
                >
                  <span
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.isRead ? 'bg-transparent' : 'bg-brand-600'}`}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{n.title}</span>
                    <span className="block text-sm text-slate-500 dark:text-slate-400">{n.message}</span>
                    <span className="mt-1 block text-xs text-slate-400">{timeAgo(n.createdAt)}</span>
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}