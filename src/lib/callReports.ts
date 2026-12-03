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
// Counted for each call from when it was placed, or from its redial.
const POLL_LIMIT_MS = 30 * 60_000;
// While only redials are waited for. Not just once they are due: that is the
// server's clock, and ours may be behind.
const REDIAL_POLL_MS = 5 * 60_000;
// The server stamps reports with its clock; asking from a little earlier than
// ours keeps a skewed clock from hiding one. Ids make the overlap harmless.
const CLOCK_SLACK_MS = 5 * 60_000;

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

/** `iso` moved back by the clock slack, for a `since`. */
export function sinceWithSlack(iso: string): string {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? iso : new Date(t - CLOCK_SLACK_MS).toISOString();
}

/** The call a chat noted when it was placed: the first dial, for a redial too. */
const placedSid = (report: CallReport) => report.first_call_sid || report.call_sid;

/**
 * A transcript with `reports` (oldest first) added: their messages, and whether
 * each call is dialled again. Reports it already holds are skipped, so a late
 * tab can't bring back a redial that has reported since.
 */
export function withReports(t: TranscriptContent | undefined, reports: CallReport[]): TranscriptContent {
  const messages = t?.messages.slice() ?? [];
  const calls = (t?.calls ?? []).map(c => ({ ...c }));
  const stored = new Set(messages.map(m => m.id));
  for (const r of reports) {
    const message = callReportMessage(r);
    if (stored.has(message.id)) continue;
    stored.add(message.id);
    messages.push(message);
    let call = calls.find(c => c.callSid === placedSid(r));
    if (!call) {
      if (!r.redial_at) continue;
      call = { callSid: placedSid(r), at: r.created_at || new Date().toISOString() };
      calls.push(call);
    }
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
 */
export async function fetchMissingReports(t: ChatTranscript): Promise<CallReport[]> {
  const awaited = awaitedCalls(t);
  if (!t.conversationId && !awaited.length) return [];
  const from = t.conversationId
    ? t.createdAt
    : awaited.reduce((min, c) => (c.at < min ? c.at : min), awaited[0].at);
  const reports = await fetchCallReports(t.conversationId, sinceWithSlack(from));
  const stored = new Set(t.messages.map(m => m.id));
  const placed = new Set((t.calls ?? []).map(c => c.callSid));
  return reports.filter(
    r => !stored.has(callReportId(r.call_sid)) && (t.conversationId !== undefined || placed.has(placedSid(r))),
  );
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

/** An ISO time in ms; 0 when there is none or it is unreadable. */
const ms = (iso?: string) => Date.parse(iso ?? '') || 0;

/**
 * Poll until the chat holds the reports of all the calls it placed, the limit
 * has passed for each of those left, or `signal` aborts. A failed request is
 * retried on the next tick: a deploy restarting Pincer is exactly when a
 * report is waited for.
 *
 * A computer may sleep through any of the waits, so the watch only gives up
 * once the server has answered after the last one (or has not for `limitMs`).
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
  let answered = true;
  let expiredAt: number | undefined;
  for (;;) {
    const t = await read();
    if (signal.aborted) return 'aborted';
    const held = t?.messages.filter(m => isCallReport(m.id) && !seen.has(m.id)) ?? [];
    if (held.length) {
      held.forEach(m => seen.add(m.id));
      onHeld?.(held);
    }
    const awaited = t ? awaitedCalls(t) : [];
    if (!awaited.length) return 'done';

    const time = now();
    const live = awaited.filter(c => time - Math.max(ms(c.at), ms(c.redialAt)) < limitMs);
    if (live.length) expiredAt = undefined;
    else {
      expiredAt ??= time;
      if (answered || time - expiredAt >= limitMs) return 'gave-up';
    }
    // Calls past their limit don't keep the fast poll going.
    const untilDue = live.length ? Math.min(...live.map(c => ms(c.redialAt))) - time : 0;
    await wait(untilDue > 0 ? Math.min(untilDue, REDIAL_POLL_MS) : intervalMs, signal);
    if (signal.aborted) return 'aborted';
    answered = false;
    try {
      const current = await read();
      const fresh = current ? await fetchMissingReports(current) : [];
      if (signal.aborted) return 'aborted';
      answered = true;
      if (fresh.length) await onReports(fresh);
    } catch {
      /* asked again on the next tick */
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
