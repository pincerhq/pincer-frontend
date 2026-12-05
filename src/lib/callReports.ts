/**
 * Phone call reports in the web chat (pincerhq/pincer#303).
 *
 * When the agent places a call, the tool only says it is ringing; the outcome
 * comes minutes later. Telegram and WhatsApp get it pushed, but web chat is
 * request/response, so the page asks `/api/chat/call-reports` for it.
 *
 * A turn that placed a call names its SID (the `make_phone_call` tool `done`
 * frame, or `call_sids` of a non-streamed reply). The chat notes it in its
 * transcript (`calls`), and waits for that report: every few seconds while
 * the page is open, and once more whenever the chat is opened. A refused or
 * failed dial names no SID, so nothing waits for it.
 *
 * An appointment call nobody answered is redialled on its own, under a new SID.
 * Its report then says when (`redial_at`), and the redial's report names the
 * first dial (`first_call_sid`), so the chat keeps waiting on the call it noted
 * until a report announces no further attempt.
 *
 * A report is stored in the transcript as an assistant message with the id
 * `call-report-<call_sid>`. `withReports` adds each id once, so a report polled
 * twice, or by two tabs, is still shown once.
 */

import { fetchCallReports, type CallReport } from '@/lib/pincerClient';
import type { ChatTranscript, PlacedCall, StoredChatMessage, TranscriptContent } from '@/lib/chatTranscripts';

export const CALL_TOOL = 'make_phone_call';
export const CALL_REPORT_PREFIX = 'call-report-';
const POLL_MS = 5_000;
// Counted for each call from when it was placed, or from its redial. The server
// keeps a redial announced until the redial could no longer report: its due time
// plus PINCER_VOICE_MAX_CALL_DURATION plus 10 min, 30 min with the defaults. A
// longer call setting outlasts this, and the chat then says the result has not
// arrived until it is opened again. Nothing ties the two numbers together.
const POLL_LIMIT_MS = 30 * 60_000;
// The slow poll: while only redials are waited for, and while a server that
// is down is retried after the limit. Redials are polled before they are due
// too, because "due" is the server's clock and ours may be behind; the result
// then shows at most this late. 5 min is a few requests per redial (one is
// usually 30 min away) and a delay short next to the wait for the redial.
const SLOW_POLL_MS = 5 * 60_000;
// The server stamps reports with its clock; asking from a little earlier than
// ours keeps a skewed clock from hiding one. Ids make the overlap harmless.
const CLOCK_SLACK_MS = 5 * 60_000;
// A call noted before chats followed redials has no `reportedAt`, and its report
// may be stored without the redial it announced. Its reports are read again
// while a redial could still follow it: a booking's redials end within hours.
const UNFOLLOWED_CALL_MS = 24 * 60 * 60_000;

export const callReportId = (callSid: string) => `${CALL_REPORT_PREFIX}${callSid}`;
export const isCallReport = (messageId: string) => messageId.startsWith(CALL_REPORT_PREFIX);

export function callReportMessage(report: CallReport): StoredChatMessage {
  return {
    id: callReportId(report.call_sid),
    role: 'assistant',
    text: report.text,
    at: report.reported_at || report.created_at || new Date().toISOString(),
  };
}

/** An ISO time in ms; 0 when there is none or it is unreadable. */
const isoMs = (iso?: string) => Date.parse(iso ?? '') || 0;

/** The call a chat noted when it was placed: the first dial, for a redial too.
 * `||`: a first dial's `first_call_sid` may be '' rather than its own SID. */
const placedSid = (report: CallReport) => report.first_call_sid || report.call_sid;

/** `iso` moved back by the clock slack, for a `since`. */
export function sinceWithSlack(iso: string): string {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? iso : new Date(t - CLOCK_SLACK_MS).toISOString();
}

/** A call stored before chats followed redials, recent enough for one to be pending. */
function isUnfollowed(c: PlacedCall, now = Date.now()): boolean {
  return !c.reportedAt && now - isoMs(c.at) < UNFOLLOWED_CALL_MS;
}

/**
 * A transcript with `reports` added: their messages, and whether each call is
 * dialled again. A call follows its newest report only, so neither a late tab
 * nor the order the reports come in can bring back a redial that has reported
 * since. A report it already holds adds nothing, except to a call that has
 * followed none yet (stored before chats followed redials): that call learns
 * the redial its report announced.
 */
export function withReports(t: TranscriptContent | undefined, reports: CallReport[]): TranscriptContent {
  const messages = t?.messages.slice() ?? [];
  const calls = (t?.calls ?? []).map(c => ({ ...c }));
  const stored = new Set(messages.map(m => m.id));
  for (const r of reports) {
    const message = callReportMessage(r);
    let call = calls.find(c => c.callSid === placedSid(r));
    if (stored.has(message.id)) {
      if (!call || call.reportedAt) continue;
    } else {
      stored.add(message.id);
      messages.push(message);
    }
    if (!call) {
      if (!r.redial_at) continue;
      call = { callSid: placedSid(r), at: r.created_at || new Date().toISOString() };
      calls.push(call);
    }
    const reportedAt = r.reported_at || message.at;
    if (call.reportedAt && reportedAt < call.reportedAt) continue;
    call.reportedAt = reportedAt;
    if (r.redial_at) call.redialAt = r.redial_at;
    else delete call.redialAt;
  }
  return { messages, calls };
}

/** The calls `t` placed whose report, or whose redial's, it does not hold yet. */
export function awaitedCalls(t: TranscriptContent): PlacedCall[] {
  const stored = new Set(t.messages.map(m => m.id));
  return (t.calls ?? []).filter(c => c.redialAt || !stored.has(callReportId(c.callSid)));
}

/**
 * One request for the reports `t` lacks. A chat with a conversation of its own
 * owns every report there, including calls placed before chats noted them. The
 * identity's main web conversation is shared by older chats, so on it a chat
 * takes only the calls it placed, and asks nothing when it waits for none.
 *
 * A stored report comes back too for a call stored before chats followed
 * redials, so `withReports` can recover the redial it announced.
 */
export async function fetchMissingReports(t: ChatTranscript): Promise<CallReport[]> {
  const asked = [...awaitedCalls(t), ...(t.calls ?? []).filter(c => isUnfollowed(c))];
  if (!t.conversationId && !asked.length) return [];
  const from = t.conversationId ? t.createdAt : asked.reduce((min, c) => (c.at < min ? c.at : min), asked[0].at);
  const reports = await fetchCallReports(t.conversationId, sinceWithSlack(from));
  const stored = new Set(t.messages.map(m => m.id));
  const calls = new Map((t.calls ?? []).map(c => [c.callSid, c]));
  return reports.filter(r => {
    const call = calls.get(placedSid(r));
    if (!t.conversationId && !call) return false;
    return !stored.has(callReportId(r.call_sid)) || (call !== undefined && isUnfollowed(call));
  });
}

export interface WatchOptions {
  /** The chat's transcript, read again on every tick: what it already holds,
   * however it got there (this watch, a catch-up, another tab), is not waited for. */
  transcript: () => Promise<ChatTranscript | null>;
  /** Stores the reports the chat lacks. */
  onReports: (reports: CallReport[]) => Promise<void>;
  /** Report messages the transcript turned out to hold: another tab may have
   * stored them, and this page has not shown them yet. */
  onHeld?: (messages: StoredChatMessage[]) => void;
  signal: AbortSignal;
  intervalMs?: number;
  limitMs?: number;
  now?: () => number;
}

/** Why a watch ended: every awaited report is stored, the limit passed, or it was stopped. */
export type WatchEnd = 'done' | 'gave-up' | 'aborted';

/** When a watch last did what: the times (ms) `nextWatchStep` decides from. */
export interface WatchClock {
  /** Since when every awaited call is past its limit. */
  expiredAt?: number;
  /** The last request for reports was sent. */
  askedAt?: number;
  /** The server last answered one. */
  answeredAt?: number;
}

export type WatchStep = { end: 'done' | 'gave-up' } | { waitMs: number; clock: WatchClock };

/**
 * What a watch does next, from the calls still awaited and when it last asked.
 *
 * - Nothing awaited: done.
 * - A call within its limit: poll, but slowly while it is only waiting for a
 *   redial that is not due yet. A call past its limit does not keep the fast
 *   poll going.
 * - Every call past its limit: give up once the server has answered since then.
 *   An answer from before does not count, so a watch never gives up without
 *   asking, nor because the computer slept through the limit. A server that
 *   does not answer is retried slowly, and given up on after `limitMs` more.
 */
export function nextWatchStep(
  awaited: PlacedCall[],
  now: number,
  clock: WatchClock,
  { intervalMs, limitMs }: { intervalMs: number; limitMs: number },
): WatchStep {
  if (!awaited.length) return { end: 'done' };
  const live = awaited.filter(c => now - Math.max(isoMs(c.at), isoMs(c.redialAt)) < limitMs);
  if (live.length) {
    const untilDue = Math.min(...live.map(c => isoMs(c.redialAt))) - now;
    return {
      waitMs: untilDue > 0 ? Math.min(untilDue, SLOW_POLL_MS) : intervalMs,
      clock: { ...clock, expiredAt: undefined },
    };
  }
  const expiredAt = clock.expiredAt ?? now;
  if ((clock.answeredAt ?? -Infinity) >= expiredAt || now - expiredAt >= limitMs) return { end: 'gave-up' };
  const askedSince = (clock.askedAt ?? -Infinity) >= expiredAt;
  return { waitMs: askedSince ? Math.min(SLOW_POLL_MS, limitMs) : intervalMs, clock: { ...clock, expiredAt } };
}

/**
 * Poll until the chat holds the reports of all the calls it placed, the limit
 * has passed for each of those left, or `signal` aborts. A failed request is
 * retried: a deploy restarting Pincer is exactly when a report is waited for.
 * `nextWatchStep` decides how long to wait and when to give up.
 */
export async function watchCallReports({
  transcript,
  onReports,
  onHeld,
  signal,
  intervalMs = POLL_MS,
  limitMs = POLL_LIMIT_MS,
  now = Date.now,
}: WatchOptions): Promise<WatchEnd> {
  const read = () => transcript().catch(() => null);
  const seen = new Set<string>();
  let clock: WatchClock = {};
  for (;;) {
    const t = await read();
    if (signal.aborted) return 'aborted';
    const held = t?.messages.filter(m => isCallReport(m.id) && !seen.has(m.id)) ?? [];
    if (held.length) {
      held.forEach(m => seen.add(m.id));
      onHeld?.(held);
    }
    const step = nextWatchStep(t ? awaitedCalls(t) : [], now(), clock, { intervalMs, limitMs });
    if ('end' in step) return step.end;
    clock = step.clock;
    await wait(step.waitMs, signal);
    if (signal.aborted) return 'aborted';
    clock = { ...clock, askedAt: now() };
    try {
      const current = await read();
      if (!current) continue; // nothing was asked, so nothing was answered
      const fresh = await fetchMissingReports(current);
      if (signal.aborted) return 'aborted';
      clock = { ...clock, answeredAt: now() };
      if (fresh.length) await onReports(fresh);
    } catch {
      /* asked again after the next wait */
    }
  }
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise(resolve => {
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    }
    signal.addEventListener('abort', done);
  });
}
