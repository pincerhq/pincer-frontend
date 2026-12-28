import type { ReactNode } from 'react';
import {
  useLiveCalls,
  usePendingApprovals,
  useScheduledCalls,
  useThreads,
  useUnreadMessageCount,
  useVoiceConnected,
} from '@/lib/api/voice';
import { useVoiceT } from '@/i18n/voice';

function LiveBadge({ count, label }: { count: number; label: string }) {
  if (count === 0) return null;
  return (
    <span className="relative flex h-4 w-4 shrink-0 items-center justify-center" role="status" aria-label={label}>
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--ok-halo)] opacity-75" />
      <span className="relative inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[var(--ok-fill)] text-[9px] font-bold leading-none text-[var(--on-ok-fill)]">
        {count}
      </span>
    </span>
  );
}

function AmberBadge({ count, label }: { count: number; label: string }) {
  if (count === 0) return null;
  return (
    <span
      className="flex h-4 min-w-[1rem] shrink-0 items-center justify-center rounded-full bg-[var(--warn-fill)] px-1 text-[9px] font-bold leading-none text-[var(--on-warn-fill)]"
      aria-label={label}
    >
      {count}
    </span>
  );
}

/** The badge of a telephony menu entry, by its key. */
export function useNavBadges(): (key: string) => ReactNode {
  const t = useVoiceT('voice-nav');
  const connected = useVoiceConnected();
  const { calls: activeCalls } = useLiveCalls();
  const liveCount = activeCalls?.length ?? 0;
  const { approvals } = usePendingApprovals();
  const pendingCount = approvals.length;
  const unreadMessages = useUnreadMessageCount();
  const { data: scheduledCalls } = useScheduledCalls();
  const plannedCount = scheduledCalls?.length ?? 0;
  // S14 §4: open matters with something past due — same query the history uses.
  const { data: threadPage } = useThreads({ status: ['open'], expiredOnly: true });
  const overdueThreads = threadPage?.threads ?? [];
  const overdueTitle =
    overdueThreads.length > 0
      ? t('badges.pastDue', { subjects: overdueThreads.slice(0, 3).map((th) => th.subject).join(', ') }) +
        (overdueThreads.length > 3 ? t('badges.pastDueMore', { count: overdueThreads.length - 3 }) : '')
      : undefined;

  return (key) => {
    if (!connected) return undefined;
    switch (key) {
      case 'calls':
        return overdueThreads.length > 0 ? (
          <span title={overdueTitle}>
            <AmberBadge count={overdueThreads.length} label={overdueTitle ?? ''} />
          </span>
        ) : undefined;
      case 'live':
        return liveCount > 0 ? <LiveBadge count={liveCount} label={t('badges.liveCalls', { count: liveCount })} /> : undefined;
      case 'pending':
        return pendingCount > 0 ? <AmberBadge count={pendingCount} label={t('badges.pending', { count: pendingCount })} /> : undefined;
      case 'messages':
        return unreadMessages > 0 ? <AmberBadge count={unreadMessages} label={t('badges.unread', { count: unreadMessages })} /> : undefined;
      case 'planned':
        return plannedCount > 0 ? <AmberBadge count={plannedCount} label={t('badges.planned', { count: plannedCount })} /> : undefined;
      default:
        return undefined;
    }
  };
}
