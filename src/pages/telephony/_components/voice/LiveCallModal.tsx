/**
 * One call while it is happening. The rail is ordered by urgency rather than by
 * data model: approvals waiting on you, live signals, the booking in progress,
 * what the agent has already done, then who is on the other end.
 *
 * REAL: header facts from /api/voice/active, transcript and actions polled from
 * /api/voice/calls/{sid} every 2s, approvals over the v3 stream, model switch
 * applied to the agent's next turn.
 *
 * Controls show only what the backend serves: listen-in where the call has a
 * media fork, End call where `hang_up` is declared. Whisper has no endpoint.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  CalendarClock,
  Check,
  ClipboardCopy,
  Cpu,
  ShieldQuestion,
  Zap,
} from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import {
  useAddToBlocklist,
  useCallHistoryAll,
  isApprovalClosed,
  useDecideApproval,
  useHangUpFailure,
  useLiveCallDetail,
  useLiveCalls,
  useMessages,
  usePendingApprovals,
  useUpdateVoiceConfig,
  useVoiceConfig,
  useVoiceStatus,
  type ActiveCall,
  type ApprovalState,
  type CallOutcome,
  type CallSummary,
} from '@/lib/api/voice';
import { useCapabilities } from '@/lib/capabilities';
import { LanguageSwitchDivider, LanguageFlag } from '@/pages/telephony/_components/voice/CallChips';
import AppointmentPanel from '@/pages/telephony/_components/voice/AppointmentPanel';
import CallActionsTimeline from '@/pages/telephony/_components/voice/CallActionsTimeline';
import { parseOutcome } from '@/pages/telephony/_components/voice/CallOutcomePanel';
import PlatSelect from '@/pages/telephony/_components/shared/PlatSelect';
import {
  lineDelivery,
  lineDeliveryReason,
  CHIP_TONE_CLASS,
  fmtCostUsd,
  fmtMs,
  intentMeta,
  languageNative,
  latencyTone,
  outcomeTone,
  humanizeCode,
  parseLanguageSwitch,
} from '@/pages/telephony/_lib/voiceMeta';
import DeliveryMarker from './DeliveryMarker';
import { msRemaining } from '@/components/voice/ApprovalCard';
import { useClaimCallApprovals } from '@/components/voice/approvalFocus';
import EndCallButton from '@/components/voice/EndCallButton';
import ListenIn from '@/components/voice/listen/ListenIn';
import { useIsMobile } from '@/hooks/use-mobile';
import { PaneSwitch } from '@/pages/telephony/_components/shared/PaneSwitch';
import { useCallPanes, type CallPane } from '@/pages/telephony/_lib/callPanes';
import { PHONE_DIALOG } from '@/pages/telephony/_lib/phoneDialog';
import { cn } from '@/lib/utils';

function fmtDuration(s: number) {
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

function fmtTime(ts: string) {
  const d = new Date(ts);
  return isNaN(d.getTime()) ? ts : d.toLocaleTimeString();
}

/** Rail section: eyebrow, body, same rhythm throughout. */
function Section({
  title,
  hint,
  children,
  tone = 'plain',
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
  tone?: 'plain' | 'urgent';
}) {
  return (
    <section
      className={cn(
        'rounded-[12px] border p-3',
        tone === 'urgent'
          ? 'border-amber-300 bg-amber-50/70'
          : 'border-[var(--line-soft)] bg-[var(--paper)]',
      )}
    >
      <div className="mb-2 flex items-baseline gap-2">
        <p className="plat-eyebrow">{title}</p>
        {hint && <span className="text-[10px] text-[var(--text-5)]">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

function Signal({ label, value, title }: { label: string; value: React.ReactNode; title?: string }) {
  return (
    <div title={title}>
      <p className="text-[10px] uppercase tracking-[0.12em] text-[var(--text-5)]">{label}</p>
      <p className="mt-0.5 text-[13px] font-medium text-[var(--ink)]">{value}</p>
    </div>
  );
}

// ── Approvals waiting on this call ───────────────────────────────────

function LiveApprovals({ callSid }: { callSid: string }) {
  // While this is mounted the floating card stands down for this call.
  useClaimCallApprovals(callSid);
  const { approvals } = usePendingApprovals();
  const decide = useDecideApproval();
  const [settled, setSettled] = useState<Record<string, ApprovalState>>({});
  const [busy, setBusy] = useState<Record<string, 'approve' | 'deny'>>({});
  const [, force] = useState(0);

  const mine = approvals.filter((a) => a.call_sid === callSid);

  // Tick the countdown while a row is on screen.
  useEffect(() => {
    if (!mine.length) return;
    const t = setInterval(() => force((n) => n + 1), 1_000);
    return () => clearInterval(t);
  }, [mine.length]);

  if (!mine.length) return null;

  const onDecide = (id: string, decision: 'approve' | 'deny') => {
    setBusy((b) => ({ ...b, [id]: decision }));
    decide.mutate(
      { id, decision },
      {
        onSuccess: (out) => setSettled((s) => ({ ...s, [id]: out.state })),
        onError: (err) =>
          isApprovalClosed(err)
            ? setSettled((s) => ({ ...s, [id]: 'expired' }))
            : setBusy(({ [id]: _drop, ...rest }) => rest),
      },
    );
  };

  return (
    <Section title="Waiting on you" hint="the caller is holding" tone="urgent">
      <div className="space-y-2">
        {mine.map((a) => {
          const state = settled[a.id];
          const seconds = Math.ceil(msRemaining(a.expires_at) / 1000);
          return (
            <div key={a.id} data-testid="live-approval" className="rounded-[10px] bg-[var(--paper)] p-2.5">
              <div className="flex items-start gap-2">
                <ShieldQuestion className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                <p className="min-w-0 flex-1 text-xs font-medium text-[var(--ink)]">{a.summary}</p>
                {!state && (
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-amber-700">{seconds}s</span>
                )}
              </div>
              <p className="mt-1 pl-5 font-mono text-[10px] text-[var(--text-5)]">{a.tool_name}</p>
              {state ? (
                <p className="mt-1.5 pl-5 text-[11px] font-medium text-[var(--text-3)]">{state}</p>
              ) : (
                <div className="mt-2 flex gap-1.5 pl-5">
                  <button
                    type="button"
                    disabled={!!busy[a.id]}
                    onClick={() => onDecide(a.id, 'approve')}
                    className="rounded-full bg-[var(--brand)] hover:bg-[var(--brand-hover)] px-3 py-1 text-[11px] font-semibold text-[var(--on-brand)] disabled:opacity-40"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={!!busy[a.id]}
                    onClick={() => onDecide(a.id, 'deny')}
                    className="rounded-full border border-[var(--line)] px-3 py-1 text-[11px] font-semibold text-[var(--text-2)] disabled:opacity-40"
                  >
                    Deny
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Section>
  );
}

// ── Outcome extracted so far ─────────────────────────────────────────

function OutcomeSoFar({ outcome }: { outcome: CallOutcome }) {
  return (
    <Section title="Outcome so far" hint="updated as the agent extracts it">
      <span
        className={cn(
          'inline-block rounded-full border px-2 py-0.5 text-[10px] font-medium',
          CHIP_TONE_CLASS[outcomeTone(outcome.outcome)],
        )}
      >
        {humanizeCode(outcome.outcome)}
      </span>
      {outcome.task_result && (
        <p className="mt-2 text-xs leading-relaxed text-[var(--text-2)]">{outcome.task_result}</p>
      )}
      {!!outcome.key_facts?.length && (
        <ul className="mt-2 space-y-1">
          {outcome.key_facts.map((f, i) => (
            <li key={i} className="flex gap-1.5 text-[11px] text-[var(--text-3)]">
              <span className="text-[var(--text-5)]">·</span>
              {f}
            </li>
          ))}
        </ul>
      )}
      {!!outcome.commitments?.length && (
        <div className="mt-2 border-t border-[var(--line-soft)] pt-2">
          <p className="mb-1 text-[10px] uppercase tracking-[0.12em] text-[var(--text-5)]">Promised</p>
          {outcome.commitments.map((c, i) => (
            <p key={i} className="text-[11px] text-[var(--text-3)]">
              <span className="font-medium text-[var(--text-2)]">{c.who || 'someone'}</span> — {c.what}
              {c.when ? ` (${c.when})` : ''}
            </p>
          ))}
        </div>
      )}
    </Section>
  );
}

// ── Who is on the other end ──────────────────────────────────────────

function CallerContext({ number, callSid }: { number: string; callSid: string }) {
  const { calls } = useCallHistoryAll();
  const { data: messages } = useMessages({ limit: 50 });
  const block = useAddToBlocklist();
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [copied, setCopied] = useState(false);

  const previous = useMemo(
    () =>
      calls.filter(
        (c: CallSummary) =>
          c.call_sid !== callSid && (c.from_number === number || c.to_number === number),
      ),
    [calls, number, callSid],
  );
  const last = previous[0];
  const fromThisCaller = (messages?.messages ?? []).filter((m) => m.caller_number === number);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(number);
      setCopied(true);
      setTimeout(() => setCopied(false), 1_500);
    } catch {
      /* clipboard blocked; the number is on screen anyway */
    }
  };

  return (
    <Section title="This caller">
      <p className="font-mono text-xs text-[var(--ink)]">{number}</p>

      <div className="mt-2 space-y-1 text-[11px] text-[var(--text-4)]">
        <p>
          {previous.length
            ? `${previous.length} previous call${previous.length === 1 ? '' : 's'}`
            : 'First call from this number'}
          {last?.outcome?.outcome ? ` · last: ${humanizeCode(last.outcome.outcome)}` : ''}
        </p>
        {fromThisCaller.length > 0 && (
          <p>
            {fromThisCaller.length} message{fromThisCaller.length === 1 ? '' : 's'} in the inbox
          </p>
        )}
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={copy}
          className="flex items-center gap-1 rounded-full border border-[var(--line)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-3)] hover:border-[var(--ink)] hover:text-[var(--ink)]"
        >
          {copied ? <Check className="h-3 w-3" /> : <ClipboardCopy className="h-3 w-3" />}
          {copied ? 'Copied' : 'Copy number'}
        </button>

        {confirmBlock ? (
          <>
            <button
              type="button"
              onClick={() => {
                block.mutate({ number, reason: 'blocked during a live call' });
                setConfirmBlock(false);
              }}
              className="rounded-full bg-[var(--bad-fill)] px-2.5 py-1 text-[11px] font-semibold text-[var(--on-bad-fill)]"
            >
              Block for good
            </button>
            <button
              type="button"
              onClick={() => setConfirmBlock(false)}
              className="text-[11px] text-[var(--text-5)] hover:text-[var(--ink)]"
            >
              Cancel
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmBlock(true)}
            title="Blocks future calls from this number — it does not end this one"
            className="flex items-center gap-1 rounded-full border border-[var(--line)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-3)] hover:border-[var(--bad-fg)] hover:text-[var(--bad-fg)]"
          >
            <Ban className="h-3 w-3" />
            {block.isSuccess ? 'Blocked' : 'Block caller'}
          </button>
        )}
      </div>
    </Section>
  );
}

// ── The modal ────────────────────────────────────────────────────────

export default function LiveCallModal({
  call: picked,
  onClose,
}: {
  /** The call as it was in the list it was opened from. */
  call: ActiveCall;
  onClose: () => void;
}) {
  // The call as of the last poll that listed it. Once a successful poll no
  // longer lists it, it has ended, for good; a failed poll proves nothing.
  const { calls: liveCalls } = useLiveCalls();
  const polled = liveCalls?.find((c) => c.call_sid === picked.call_sid);
  const [tracked, setTracked] = useState({ call: picked, gone: false });
  if (!tracked.gone && liveCalls) {
    if (!polled) setTracked({ call: tracked.call, gone: true });
    else if (polled !== tracked.call) setTracked({ call: polled, gone: false });
  }
  const call = tracked.call;

  const caps = useCapabilities();
  const hangUpDeclared = caps.isDeclared('call_controls') && caps.isDeclared('hang_up');
  const hangUpFailed = useHangUpFailure(call.call_sid);
  const { data: detail } = useLiveCallDetail(call.call_sid);
  const { data: status } = useVoiceStatus();
  const { data: cfg } = useVoiceConfig();
  const updateModel = useUpdateVoiceConfig();
  const feedRef = useRef<HTMLDivElement>(null);
  const [copiedTranscript, setCopiedTranscript] = useState(false);
  const lineCount = detail?.transcript.length ?? 0;
  // Either signal is enough: the active list drops the call, or its detail gets an end time.
  const isEnded = tracked.gone || !!detail?.ended_at;
  const showListenIn = !isEnded && !!call.listen_available;
  // After a rejected hang-up the caller may still be on the line: keep the retry.
  const showEndCall = hangUpDeclared && (!isEnded || !!hangUpFailed);


  const isMobile = useIsMobile();
  const [pane, setPane] = useState<CallPane>('transcript');
  const callPanes = useCallPanes();

  /**
   * Follow the conversation, but only while the reader is already at the
   * bottom: yanking the view back mid-call is how you lose the line you were
   * reading, and this transcript grows every few seconds. Where the reader is
   * comes from their scrolling, not from the feed's size: behind the phone's
   * other pane it has none, and lines still arrive.
   */
  const following = useRef(true);
  const onFeedScroll = () => {
    const el = feedRef.current;
    if (!el || el.clientHeight === 0) return;
    following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
  };
  useEffect(() => {
    const el = feedRef.current;
    if (el && following.current) el.scrollTop = el.scrollHeight;
  }, [lineCount, pane]);

  const who = call.target_name || call.target_number || call.caller_number;
  const peer = call.direction === 'outbound' ? call.target_number : call.caller_number;

  // The language in use: a mid-call switch wins over the call's own.
  const currentLanguage = useMemo(() => {
    const switches = (detail?.transcript ?? []).map(parseLanguageSwitch).filter(Boolean);
    return switches.length ? switches[switches.length - 1]!.to : detail?.language ?? null;
  }, [detail]);

  const outcome = useMemo(() => {
    for (const a of [...(detail?.actions ?? [])].reverse()) {
      const parsed = parseOutcome(a);
      if (parsed) return parsed;
    }
    return null;
  }, [detail]);

  const toolActions = useMemo(
    () => (detail?.actions ?? []).filter((a) => !parseOutcome(a)),
    [detail],
  );

  const lastTurn = detail?.latency?.per_turn?.at(-1);
  const latencyMs = lastTurn?.total_ms ?? detail?.latency?.p50_ms ?? null;

  const copyTranscript = async () => {
    const text = (detail?.transcript ?? [])
      .map((t) => `[${fmtTime(t.timestamp)}] ${t.speaker}: ${t.text}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTranscript(true);
      setTimeout(() => setCopiedTranscript(false), 1_500);
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        data-testid="live-call-modal"
        className={cn('flex h-[92vh] w-[96vw] max-w-[1440px] flex-col gap-0 overflow-hidden p-0 sm:max-w-[1440px]', PHONE_DIALOG)}
      >
        {/* Header — live facts */}
        <div className="border-b border-[var(--line-soft)] px-4 py-3 md:px-6 md:py-4">
          <DialogTitle className="flex pr-10 flex-wrap items-center gap-2.5 text-base font-semibold text-[var(--ink)]">
            {call.direction === 'outbound' ? (
              <ArrowUpRight className="h-4 w-4 text-[var(--text-5)]" />
            ) : (
              <ArrowDownLeft className="h-4 w-4 text-[var(--text-5)]" />
            )}
            {who}
            {isEnded ? (
              <span className="flex items-center gap-1.5 rounded-full bg-[var(--sand)] px-2.5 py-1 text-xs font-semibold text-[var(--text-3)]">
                ended · {fmtDuration(detail?.ended_at ? detail.duration_seconds : call.duration_seconds)}
              </span>
            ) : (
              <span className="flex items-center gap-1.5 rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-700">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-green-500" />
                live · {fmtDuration(call.duration_seconds)}
              </span>
            )}
            {currentLanguage && <LanguageFlag language={currentLanguage} />}
            {detail?.inbound_intent && (
              <span
                title={intentMeta(detail.inbound_intent)?.title}
                className={cn(
                  'rounded-full border px-2 py-0.5 text-[10px] font-medium',
                  CHIP_TONE_CLASS[intentMeta(detail.inbound_intent)?.tone ?? 'grey'],
                )}
              >
                {intentMeta(detail.inbound_intent)?.label}
              </span>
            )}
          </DialogTitle>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-4)]">
            <span className="max-w-lg truncate" title={call.purpose}>
              <span className="text-[var(--text-5)]">Purpose:</span> {call.purpose}
            </span>
            <span className="font-mono">{peer}</span>
            <span>{call.engine}</span>
            {status?.consent_mode && (
              <span title="Recording/consent mode configured on the server">
                consent: {status.consent_mode}
              </span>
            )}
            <span className="font-mono text-[var(--text-5)]">{call.call_sid}</span>
          </div>
        </div>

        {/* A caller on hold is never behind a pane: the floating approval card
            stands down while this window is open. */}
        {isMobile && (
          <div className="shrink-0 px-4 py-3 empty:hidden">
            <LiveApprovals callSid={call.call_sid} />
          </div>
        )}
        <PaneSwitch {...callPanes} value={pane} onChange={setPane} />

        {/* Body: transcript + the rail that matters while it is talking */}
        <div className="flex min-h-0 flex-1">
          <div ref={feedRef} onScroll={onFeedScroll} data-testid="live-feed" className={cn('min-w-0 flex-1 overflow-y-auto overflow-x-hidden px-4 py-4 md:px-6', pane !== 'transcript' && 'max-md:hidden')}>
            <p className="plat-eyebrow mb-3">Live transcript</p>
            {!detail || detail.transcript.length === 0 ? (
              <div className="flex items-center gap-2 text-sm text-[var(--text-5)]">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-green-500" />
                Waiting for the first finalized line…
              </div>
            ) : (
              <div className="space-y-2.5">
                {detail.transcript.map((t, i) => {
                  const sw = parseLanguageSwitch(t);
                  if (sw) return <LanguageSwitchDivider key={i} sw={sw} />;
                  return (
                    <div key={i} className="flex items-start gap-x-3 max-md:flex-wrap">
                      <span className="w-[64px] shrink-0 pt-0.5 font-mono text-[10px] text-[var(--text-5)]">
                        {fmtTime(t.timestamp)}
                      </span>
                      <span
                        className={cn(
                          'w-14 shrink-0 pt-0.5 text-[10px] font-semibold uppercase tracking-wide',
                          t.speaker === 'agent' ? 'text-[var(--brand)]' : 'text-[var(--text-4)]',
                        )}
                      >
                        {t.speaker}
                      </span>
                      <span
                        className={cn(
                          'min-w-0 flex-1 text-sm leading-relaxed max-md:basis-full',
                          t.speaker === 'agent' ? 'text-[var(--text-2)]' : 'text-[var(--ink)]',
                        )}
                      >
                        {t.text}
                        <DeliveryMarker delivery={lineDelivery(t)} reason={lineDeliveryReason(t)} className="ml-2" />
                      </span>
                    </div>
                  );
                })}
                <div className="flex items-center gap-2 pt-1 text-xs text-[var(--text-5)]">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-green-500" />
                  listening…
                </div>
              </div>
            )}
          </div>

          <aside
            className={cn(
              'w-full space-y-3 overflow-y-auto overflow-x-hidden border-[var(--line-soft)] bg-[color:color-mix(in_srgb,var(--ink)_1.5%,transparent)] p-4 md:w-[380px] md:shrink-0 md:border-l',
              pane !== 'details' && 'max-md:hidden',
            )}
          >
            {!isMobile && <LiveApprovals callSid={call.call_sid} />}

            <Section title="Live signals">
              <div className="grid grid-cols-2 gap-3">
                <Signal
                  label="Turn latency"
                  title="Last turn, or the call's median when the last turn is not timed yet"
                  value={
                    latencyMs == null ? (
                      '—'
                    ) : (
                      <span
                        className={cn(
                          'rounded-full border px-1.5 py-0.5 text-[11px]',
                          CHIP_TONE_CLASS[latencyTone(latencyMs)],
                        )}
                      >
                        {fmtMs(latencyMs)}
                      </span>
                    )
                  }
                />
                <Signal label="Turns" value={detail?.latency?.turns ?? lineCount} />
                <Signal
                  label="Cost so far"
                  value={detail?.cost_total_usd != null ? fmtCostUsd(detail.cost_total_usd) : '—'}
                />
                <Signal
                  label="Language"
                  value={currentLanguage ? languageNative(currentLanguage) : '—'}
                />
              </div>

              {cfg && (
                <div className="mt-3 border-t border-[var(--line-soft)] pt-2.5">
                  <p className="mb-1 flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-[var(--text-5)]">
                    <Cpu className="h-3 w-3" />
                    Model answering
                  </p>
                  <PlatSelect
                    value={cfg.voice_turn_model}
                    onChange={(v) => updateModel.mutate(v)}
                    disabled={updateModel.isPending}
                    ariaLabel="Model answering live voice turns"
                    className="h-8 text-xs"
                  >
                    {cfg.choices.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </PlatSelect>
                  <p className="mt-1 flex items-center gap-1 text-[10px] text-[var(--text-5)]">
                    <Zap className="h-3 w-3" />
                    Applies from the agent's next turn
                  </p>
                </div>
              )}
            </Section>

            {detail?.appointment && (
              <Section title="Booking in progress" hint="live">
                <AppointmentPanel appointment={detail.appointment} />
              </Section>
            )}

            {outcome && <OutcomeSoFar outcome={outcome} />}

            <Section title="Actions so far" hint={toolActions.length ? `${toolActions.length}` : undefined}>
              {!toolActions.length ? (
                <p className="text-xs text-[var(--text-5)]">No tool calls yet.</p>
              ) : (
                <CallActionsTimeline actions={toolActions} compact heading={false} />
              )}
            </Section>

            {peer && <CallerContext number={peer} callSid={call.call_sid} />}
          </aside>
        </div>

        {/* What works, and what visibly does not */}
        <div className="border-t border-[var(--line-soft)]">
          <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 md:px-6">
            <button
              type="button"
              onClick={copyTranscript}
              disabled={!lineCount}
              className="flex items-center gap-1.5 rounded-full border border-[var(--line)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-3)] transition-colors hover:border-[var(--ink)] hover:text-[var(--ink)] disabled:opacity-40"
            >
              {copiedTranscript ? <Check className="h-3.5 w-3.5" /> : <ClipboardCopy className="h-3.5 w-3.5" />}
              {copiedTranscript ? 'Copied' : 'Copy transcript'}
            </button>
            {detail?.appointment && (
              <span className="flex items-center gap-1.5 text-[11px] text-[var(--text-4)]">
                <CalendarClock className="h-3.5 w-3.5" />
                booking: {humanizeCode(detail.appointment.status)}
              </span>
            )}
          </div>

          {(showListenIn || showEndCall) && (
            <div className="flex flex-wrap items-center gap-3 border-t border-[var(--line-soft)] px-4 py-3 md:px-6">
              {showListenIn && <ListenIn call={call} />}
              <EndCallButton callSid={call.call_sid} live={!isEnded} />
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
