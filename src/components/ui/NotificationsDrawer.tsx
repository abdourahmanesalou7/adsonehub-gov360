import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
import type { ActiveSessionContext, AppView, PlatformNotification } from '../../types/domain';
import {
  fetchNotifications,
  markAllNotificationsReadApi,
  markNotificationReadApi,
} from '../../lib/api';

interface NotificationsDrawerProps {
  ctx: ActiveSessionContext;
  onNavigate: (view: AppView) => void;
}

export function NotificationsDrawer({ ctx, onNavigate }: NotificationsDrawerProps) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<PlatformNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  const load = () => {
    fetchNotifications(ctx)
      .then((res) => {
        setItems(res.notifications);
        setUnread(res.unreadCount);
      })
      .catch(() => {
        // Silent background refresh failure
      });
  };

  useEffect(() => {
    load();
    const id = window.setInterval(load, 25000);
    return () => window.clearInterval(id);
  }, [ctx.role, ctx.ministryId, ctx.authenticated]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener('mousedown', onOutside);
    }
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  const handleMarkOne = async (item: PlatformNotification) => {
    if (!item.read) {
      await markNotificationReadApi(ctx, item.id).catch(() => {});
      setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, read: true } : n)));
      setUnread((u) => Math.max(0, u - 1));
    }
    setOpen(false);
    onNavigate(item.targetView);
  };

  const handleMarkAll = async () => {
    await markAllNotificationsReadApi(ctx).catch(() => {});
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnread(0);
  };

  const iconFor = (severity: PlatformNotification['severity']) => {
    if (severity === 'success') return <CircleCheck className="w-4 h-4 text-[#0E8A4E] shrink-0" />;
    if (severity === 'warning') return <TriangleAlert className="w-4 h-4 text-[#C24A00] shrink-0" />;
    if (severity === 'alert') return <CircleAlert className="w-4 h-4 text-[#991B1B] shrink-0" />;
    return <Info className="w-4 h-4 text-[#0B3D26] shrink-0" />;
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) load();
        }}
        aria-label="Notifications administratives"
        className="relative p-2 text-[#0B3D26] hover:text-[#E05A00] transition-colors rounded-sm cursor-pointer"
      >
        <Bell className="w-4 h-4" />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 bg-[#E05A00] text-white text-[10px] font-mono font-bold rounded-full flex items-center justify-center tabular-nums">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[340px] sm:w-[380px] bg-white border border-[#DCE4DF] shadow-xl rounded-sm z-50 overflow-hidden animate-gov-in">
          <div className="h-[2px] w-full niger-tricolor-rule" aria-hidden="true" />
          <div className="px-4 py-3 border-b border-[#EEF3F0] flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#0B3D26]">Notifications persistantes</p>
              <p className="text-[10px] text-[#5C6F65]">
                {unread} non lue(s) · {items.length} au total
              </p>
            </div>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAll()}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0E8A4E] hover:text-[#0B3D26] cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Tout lire
              </button>
            )}
          </div>

          <div className="max-h-[360px] overflow-y-auto divide-y divide-[#EEF3F0]">
            {items.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#5C6F65]">
                Aucune notification pour votre profil.
              </div>
            ) : (
              items.slice(0, 15).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleMarkOne(item)}
                  className={`w-full text-left px-4 py-3 flex items-start gap-2.5 hover:bg-[#F7FAF8] transition-colors cursor-pointer ${
                    item.read ? 'bg-white' : 'bg-[#E6F4EC]/35'
                  }`}
                >
                  <div className="mt-0.5">{iconFor(item.severity)}</div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#0B3D26] truncate">{item.title}</p>
                      {!item.read && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#E05A00] shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-[#41544A] leading-snug">{item.message}</p>
                    <p className="text-[10px] font-mono text-[#7D8F85] tabular-nums">
                      {item.timestamp}
                      {item.referenceCode ? ` · ${item.referenceCode}` : ''}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
