/**
 * The web chat's call report watches (pincerhq/pincer#303): one per chat that
 * waits for a call's result. See src/lib/callReports.ts for how a chat knows
 * which reports are its own.
 */

import { useEffect, useRef, useState } from 'react';
import {
  getTranscript,
  recordPlacedCalls,
  type ChatTranscript,
  type StoredChatMessage,
  type TranscriptContent,
  updateTranscript,
} from '@/lib/chatTranscripts';
import { awaitedCalls, callReportMessage, fetchMissingReports, watchCallReports, withReports } from '@/lib/callReports';
import type { CallReport } from '@/lib/pincerClient';

/** What the chat shows while it has a call without a result. */
export type CallWait = 'waiting' | 'gave-up';

export interface CallReportWatchOptions {
  /** The signed-in identity whose transcripts are read; null stops everything. */
  ownerId: () => string | null;
  /** Reports `chatId` holds, to show if that chat is open: stored by this page or
   * another tab, and possibly shown already. May be called more than once for a report. */
  onShow: (chatId: string, messages: StoredChatMessage[]) => void;
}

export function useCallReportWatches(options: CallReportWatchOptions) {
  const opts = useRef(options);
  opts.current = options;
  const watches = useRef(new Map<string, AbortController>());
  // A turn still being answered in a chat: its reply is stored when it ends,
  // and a report that came in meanwhile is stored after it, as it is shown.
  const turns = useRef(new Map<string, Promise<void>>());
  const [waits, setWaits] = useState<Record<string, CallWait>>({});

  const setWait = (chatId: string, wait: CallWait | undefined) =>
    setWaits(p => {
      if (p[chatId] === wait) return p;
      const next = { ...p };
      if (wait) next[chatId] = wait;
      else delete next[chatId];
      return next;
    });

  const store = async (chatId: string, reports: CallReport[]) => {
    const owner = opts.current.ownerId();
    if (!owner || !reports.length) return;
    await turns.current.get(chatId);
    try {
      await updateTranscript(owner, chatId, t => withReports(t, reports));
    } catch {
      /* still shown; the next open catches it up again */
    }
    opts.current.onShow(chatId, reports.map(callReportMessage));
  };

  // Reports another tab stored, found by this chat's running watch: shown here
  // too, after a reply still being written. A chat without a watch shows them
  // when it is opened.
  const show = async (chatId: string, messages: StoredChatMessage[]) => {
    await turns.current.get(chatId);
    opts.current.onShow(chatId, messages);
  };

  // (Re)start the watch of a chat. It reads the calls to wait for from the
  // transcript, so a restart picks up a call just placed.
  const watch = (chatId: string) => {
    const owner = opts.current.ownerId();
    if (!owner) return;
    watches.current.get(chatId)?.abort();
    const controller = new AbortController();
    watches.current.set(chatId, controller);
    setWait(chatId, 'waiting');
    void watchCallReports({
      transcript: () => getTranscript(owner, chatId),
      onReports: reports => store(chatId, reports),
      onHeld: messages => void show(chatId, messages),
      signal: controller.signal,
    }).then(end => {
      if (end === 'aborted' || watches.current.get(chatId) !== controller) return;
      watches.current.delete(chatId);
      setWait(chatId, end === 'gave-up' ? 'gave-up' : undefined);
    });
  };

  useEffect(() => {
    const running = watches.current;
    return () => {
      for (const controller of running.values()) controller.abort();
      running.clear();
    };
  }, []);

  return {
    /** Per chat id: a call result still waited for, or given up on. */
    waits,

    /** A turn in `chatId` placed these calls: note them and wait for their reports. */
    async placed(chatId: string, callSids: string[] | undefined) {
      const owner = opts.current.ownerId();
      if (!owner || !callSids?.length) return;
      try {
        await recordPlacedCalls(owner, chatId, callSids);
      } catch {
        return; // nothing to read the calls back from; the reply says it rang
      }
      watch(chatId);
    },

    /** A chat was opened: take the reports that came while it was not watched,
     * and keep waiting for the rest. */
    async opened(t: ChatTranscript) {
      const owner = opts.current.ownerId();
      const before = watches.current.get(t.id);
      let current: TranscriptContent = t;
      try {
        const reports = await fetchMissingReports(t);
        current = withReports(t, reports);
        await store(t.id, reports);
      } catch {
        /* a nicety: the chat opens either way; a watch asks again */
      }
      // A turn may have placed a call meanwhile: decide from the stored transcript.
      const latest = owner ? await getTranscript(owner, t.id).catch(() => null) : null;
      const running = watches.current.get(t.id);
      if (running !== before) return; // a watch started since reads the transcript itself
      if (!awaitedCalls(latest ?? current).length) {
        // A running watch may be in a long wait for a redial: it ends now, and
        // the notice of one that gave up earlier goes.
        running?.abort();
        watches.current.delete(t.id);
        setWait(t.id, undefined);
      } else if (!running) watch(t.id);
    },

    /** A turn starts in `chatId`; reports wait for the returned release. */
    holdReports(chatId: string): () => void {
      let release!: () => void;
      const settled = new Promise<void>(r => (release = r));
      turns.current.set(chatId, settled);
      return () => {
        if (turns.current.get(chatId) === settled) turns.current.delete(chatId);
        release();
      };
    },
  };
}
