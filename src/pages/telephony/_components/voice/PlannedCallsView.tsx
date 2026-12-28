/**
 * The rail's "Planned" screen: the calls the server is holding for later.
 *
 * Every row comes from `GET /api/voice/calls/scheduled` and is cancelled with
 * `DELETE /api/voice/calls/scheduled/{id}` — the backend dials them. The local
 * "call queue" that used to share this page was a localStorage list nothing
 * ever dialed, and it is gone along with the composer tab that filled it.
 */
import { useState } from 'react';
import {
  CalendarClock,
  PhoneOutgoing,
  Trash2,
} from 'lucide-react';
import { PageBody } from '@/components/layout/PageBody';
import { PageHeader } from '@/components/layout/PageHeader';
import { useVoiceT } from '@/i18n/voice';
import { Card } from '@/components/ui/card';
import StartCallModal from '@/pages/telephony/_components/voice/StartCallModal';
import { useCancelScheduledCall, useScheduledCalls } from '@/lib/api/voice';
import { leadTimeLabel, type PlannedCall } from '@/pages/telephony/_lib/planned';

/** The server answers in UTC; a scheduled call is read on a wall clock. */
function fmtWhen(at: string): string {
  const d = new Date(at.includes('T') ? at : at.replace(' ', 'T'));
  return isNaN(d.getTime()) ? at : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function label(entry: PlannedCall): string {
  const who = entry.numbers[0];
  return who?.name || who?.number || 'Unknown';
}

export default function PlannedCallsView() {
  const tNav = useVoiceT('voice-nav');
  const { data: scheduledCalls, isError: scheduledError } = useScheduledCalls();
  const cancelScheduled = useCancelScheduledCall();
  const [composer, setComposer] = useState<{ number: string; name: string; purpose: string } | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);

  // Server-side entries, shown in the same shape the list already renders.
  const scheduled: PlannedCall[] = (scheduledCalls ?? []).map((c) => ({
    id: String(c.id),
    kind: 'scheduled' as const,
    numbers: [{ number: c.target_number, name: c.target_name }],
    purpose: c.purpose,
    at: c.next_run_at,
    created: c.created_at ?? '',
  }));

  const cancel = (entry: PlannedCall) => cancelScheduled.mutate(Number(entry.id));

  const Section = ({
    title,
    icon: Icon,
    items,
    empty,
  }: {
    title: string;
    icon: typeof CalendarClock;
    items: PlannedCall[];
    empty: string;
  }) => (
    <div>
      <p className="plat-eyebrow mb-2.5 flex items-center gap-1.5">
        <Icon className="h-3.5 w-3.5" />
        {title} ({items.length})
      </p>
      {items.length === 0 ? (
        <p className="rounded-[10px] border border-dashed border-[var(--line)] px-4 py-5 text-center text-xs text-[var(--text-5)]">
          {empty}
        </p>
      ) : (
        <Card className="overflow-hidden border-[var(--line-soft)] bg-[var(--paper)]">
          <ul className="text-sm">
              {items.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-col gap-2 border-b border-[var(--line-soft)] px-4 py-3 last:border-b-0 xl:flex-row xl:items-center xl:gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-3">
                      <div
                        className="flex-shrink-0 rounded-[10px] bg-[var(--sand)] p-2"
                      >
                        <CalendarClock className="h-4 w-4 text-[var(--ink)]" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--ink)] xl:truncate">
                          {label(entry)}
                          {entry.at && (
                            <span className="text-xs font-normal text-[var(--brand)] max-xl:block xl:ml-2">
                              {fmtWhen(entry.at)}
                              <span className="ml-1.5 text-[var(--text-5)]">
                                {leadTimeLabel(entry.at)}
                              </span>
                            </span>
                          )}
                        </p>
                        <p className="line-clamp-3 text-xs text-[var(--text-4)] xl:line-clamp-1">{entry.purpose}</p>
                      </div>
                    </div>
                  </div>
                    <div className="flex shrink-0 items-center gap-2 max-xl:pl-11">
                      <button
                        type="button"
                        onClick={() => {
                          const first = entry.numbers[0];
                          setComposer({
                            number: first?.number ?? '',
                            name: first?.name ?? '',
                            purpose: entry.purpose,
                          });
                          setComposerOpen(true);
                        }}
                        className="flex h-7 items-center gap-1.5 rounded-full bg-[var(--brand)] px-2.5 text-xs font-medium text-[var(--on-brand)] hover:bg-[var(--brand-hover)]"
                        title="Open in the composer and dial for real"
                      >
                        <PhoneOutgoing className="h-3 w-3" />
                        Call now instead
                      </button>
                      <button
                        type="button"
                        onClick={() => cancel(entry)}
                        className="flex items-center justify-center rounded-full p-1.5 text-[var(--text-5)] hover:bg-[var(--sand-deep)] max-md:w-11 hover:text-[var(--text-3)]"
                        aria-label="Delete planned entry"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                </li>
              ))}
          </ul>
        </Card>
      )}
    </div>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex flex-1 flex-col overflow-hidden">
        <PageHeader
          band
          crumb="3days.telephony"
          title={tNav('items.planned')}
          description={tNav('pages.planned')}
          actions={
          <button
            type="button"
            onClick={() => {
              setComposer(null);
              setComposerOpen(true);
            }}
            className="flex h-9 items-center gap-1.5 rounded-full bg-[var(--brand)] px-3.5 text-xs font-medium text-[var(--on-brand)] transition-colors hover:bg-[var(--brand-hover)]"
          >
            <PhoneOutgoing className="h-3.5 w-3.5" />
            New call
          </button>
          }
        />

        <PageBody className="space-y-6">
          <Section
            title="Scheduled calls"
            icon={CalendarClock}
            items={scheduled}
            empty="Nothing here — real appointments are booked from the composer's Schedule appointment tab and appear in the call history."
          />
        </PageBody>
      </div>

      {composerOpen && (
        <StartCallModal
          onClose={() => {
            setComposerOpen(false);
          }}
          initialMode="now"
          initialNumber={composer?.number ?? ''}
          initialName={composer?.name ?? ''}
          initialPurpose={composer?.purpose ?? ''}
        />
      )}
    </div>
  );
}
