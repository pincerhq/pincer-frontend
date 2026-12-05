/**
 * Pincer keys a signed-in conversation on the identity and ignores
 * `X-Pincer-User`, so a chat of its own is a `conversation_id` on the request:
 * the page's chats send their own, and call summaries and company-brain
 * questions a new one per request.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearAuth, fetchCallReports, sendChat, setAuth, streamChat } from "@/lib/pincerClient";
import { awaitedCalls, fetchMissingReports, nextWatchStep, watchCallReports, withReports, type WatchClock } from "@/lib/callReports";
import type { ChatTranscript } from "@/lib/chatTranscripts";
import { generateCallSummary } from "@/lib/api/voice";
import { askCompanyBrain } from "@/lib/api/company";

const CONV = "33333333-3333-4333-8333-333333333333";
const reply = () =>
  new Response(JSON.stringify({ reply: "ok" }), { status: 200, headers: { "content-type": "application/json" } });

describe("chat conversation ids", () => {
  const fetchMock = vi.fn<typeof fetch>();
  const lastBody = () => JSON.parse(fetchMock.mock.calls.at(-1)![1]!.body as string);
  const lastHeaders = () => fetchMock.mock.calls.at(-1)![1]!.headers as Record<string, string>;

  beforeEach(() => {
    localStorage.clear();
    setAuth({
      apiUrl: "http://api.test",
      token: "secret-token",
      refreshToken: "refresh-1",
      expiresAt: Date.now() + 10 * 60_000,
      userId: "alice",
    });
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => reply());
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    clearAuth();
    vi.unstubAllGlobals();
  });

  it("sends the conversation id on both chat endpoints, and none without one", async () => {
    await sendChat("hi");
    expect(lastBody()).toEqual({ text: "hi" });

    await sendChat("hi", CONV);
    expect(lastBody()).toEqual({ text: "hi", conversation_id: CONV });

    for await (const _ of streamChat("hi", undefined, CONV)) {
      /* drain */
    }
    expect(lastBody()).toEqual({ text: "hi", conversation_id: CONV });
  });

  it("keeps call summaries and company-brain requests out of the person's memory", async () => {
    await generateCallSummary("transcript");
    expect(lastBody().memory).toBe(false);

    await askCompanyBrain("what is our refund policy?");
    expect(lastBody().memory).toBe(false);
  });

  it("runs every call summary and company-brain request in a new conversation", async () => {
    await generateCallSummary("transcript");
    const summary = lastBody().conversation_id;
    expect(summary).toMatch(/^[0-9a-f-]{36}$/);
    expect(lastHeaders()["X-Pincer-User"]).not.toMatch(/call-summarizer/);

    await generateCallSummary("another transcript");
    expect(lastBody().conversation_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(lastBody().conversation_id).not.toBe(summary);

    await askCompanyBrain("what is our refund policy?");
    const brain = lastBody().conversation_id;
    await askCompanyBrain("what is our refund policy?");
    expect(lastBody().conversation_id).not.toBe(brain);
    expect([summary, brain]).not.toContain(lastBody().conversation_id);
  });
});

describe("call reports", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    setAuth({
      apiUrl: "http://api.test",
      token: "secret-token",
      refreshToken: "refresh-1",
      expiresAt: Date.now() + 10 * 60_000,
      userId: "alice",
    });
    fetchMock.mockReset();
    fetchMock.mockImplementation(
      async () => new Response("[]", { status: 200, headers: { "content-type": "application/json" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    clearAuth();
    vi.unstubAllGlobals();
  });

  it("asks for the reports of one conversation, or of the main one without an id", async () => {
    await fetchCallReports(CONV, "2026-11-02T10:00:00.000Z");
    const url = new URL(String(fetchMock.mock.calls.at(-1)![0]));
    expect(url.pathname).toBe("/api/chat/call-reports");
    expect(url.searchParams.get("conversation_id")).toBe(CONV);
    expect(url.searchParams.get("since")).toBe("2026-11-02T10:00:00.000Z");

    await fetchCallReports();
    const bare = new URL(String(fetchMock.mock.calls.at(-1)![0]));
    expect(bare.search).toBe("");
  });

  const respond = (body: unknown) =>
    new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  const report = (callSid: string) => ({
    call_sid: callSid,
    first_call_sid: callSid,
    outcome: "busy",
    text: `report ${callSid}`,
    created_at: "",
    reported_at: "",
  });
  const chat = (over: Partial<ChatTranscript> = {}): ChatTranscript => ({
    id: "chat",
    ownerId: "alice",
    createdAt: "2026-11-02T09:00:00.000Z",
    updatedAt: "2026-11-02T09:00:00.000Z",
    messages: [],
    calls: [{ callSid: "CA1", at: new Date().toISOString() }],
    ...over,
  });
  // A watch over a transcript the test holds; stored reports land in it.
  const watch = (t: ChatTranscript, extra: Partial<Parameters<typeof watchCallReports>[0]> = {}) =>
    watchCallReports({
      transcript: async () => t,
      onReports: async reports => {
        t.messages.push(...reports.map(r => ({ id: `call-report-${r.call_sid}`, role: "assistant" as const, text: r.text, at: "" })));
      },
      signal: new AbortController().signal,
      intervalMs: 1,
      ...extra,
    });

  it("polls until the awaited report arrives, then stops", async () => {
    const answers = [[], [report("CA1")]];
    fetchMock.mockImplementation(async () => respond(answers.shift() ?? [report("CA1")]));
    const t = chat({ conversationId: CONV });
    expect(await watch(t)).toBe("done");
    expect(t.messages.map(m => m.id)).toEqual(["call-report-CA1"]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("counts a report stored by someone else as arrived", async () => {
    const t = chat({ conversationId: CONV });
    const end = watch(t, {
      onReports: async () => {
        throw new Error("nothing is left for this watch to store");
      },
    });
    t.messages.push({ id: "call-report-CA1", role: "assistant", text: "stored by a catch-up", at: "" });
    expect(await end).toBe("done");
  });

  it("gives up once the limit has passed since the latest awaited call", async () => {
    const t = chat({
      conversationId: CONV,
      calls: [
        { callSid: "CA1", at: "2026-11-02T10:00:00.000Z" },
        { callSid: "CA2", at: "2026-11-02T10:20:00.000Z" },
      ],
    });
    // 29 minutes after the latest call: still waiting, one more poll.
    let now = Date.parse("2026-11-02T10:49:00.000Z");
    fetchMock.mockImplementation(async () => {
      now += 2 * 60_000;
      return respond([]);
    });
    expect(await watch(t, { now: () => now })).toBe("gave-up");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  // Stores as the page does: the redial state along with the message.
  const storing = (t: ChatTranscript) => async (reports: Parameters<typeof withReports>[1]) => {
    Object.assign(t, withReports(t, reports));
  };

  it("waits through a redial without polling before it is due", async () => {
    vi.useFakeTimers({ now: Date.parse("2026-12-03T10:00:00.000Z") });
    try {
      const start = Date.now();
      const asked: number[] = [];
      const missed = { ...report("CA1"), first_call_sid: "CA1", redial_at: new Date(start + 60_000).toISOString() };
      const answered = { ...report("CA2"), first_call_sid: "CA1", redial_at: null };
      fetchMock.mockImplementation(async () => {
        asked.push(Date.now());
        return respond(asked.length === 1 ? [missed] : [missed, answered]);
      });
      const t = chat({ calls: [{ callSid: "CA1", at: new Date(start).toISOString() }] });
      const end = watch(t, { onReports: storing(t) });

      await vi.advanceTimersByTimeAsync(59_000);
      expect(asked).toEqual([start + 1]);
      await vi.advanceTimersByTimeAsync(2_000);
      expect(await end).toBe("done");
      expect(asked).toEqual([start + 1, start + 60_000]);
      expect(t.messages.map(m => m.id)).toEqual(["call-report-CA1", "call-report-CA2"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("stops waiting when the redial could not be placed", async () => {
    const refused = { ...report("redial-t1-2"), outcome: "failed", first_call_sid: "CA1", redial_at: null };
    fetchMock.mockImplementation(async () => respond([refused]));
    const t = chat({
      messages: [{ id: "call-report-CA1", role: "assistant", text: "missed", at: "" }],
      calls: [{ callSid: "CA1", at: new Date().toISOString(), redialAt: new Date().toISOString() }],
    });
    expect(await watch(t, { onReports: storing(t) })).toBe("done");
    expect(t.messages.at(-1)?.id).toBe("call-report-redial-t1-2");
  });

  it("asks once more after sleeping through the redial, until the server answers", async () => {
    const start = Date.now();
    let slept = 0;
    const t = chat({
      messages: [{ id: "call-report-CA1", role: "assistant", text: "missed", at: "" }],
      calls: [{ callSid: "CA1", at: new Date(start).toISOString(), redialAt: new Date(start + 30).toISOString() }],
    });
    fetchMock.mockImplementation(async () => {
      // Hours have passed, and the network is not back for the first request.
      if (!slept) {
        slept = 3 * 60 * 60_000;
        throw new TypeError("Failed to fetch");
      }
      return respond([{ ...report("CA2"), first_call_sid: "CA1", redial_at: null }]);
    });
    expect(await watch(t, { onReports: storing(t), now: () => Date.now() + slept })).toBe("done");
    expect(t.messages.at(-1)?.id).toBe("call-report-CA2");
  });

  it("does not poll fast for a call past its limit while a redial is waited for", async () => {
    vi.useFakeTimers({ now: Date.parse("2026-12-03T10:00:00.000Z") });
    try {
      const controller = new AbortController();
      const t = chat({
        calls: [
          { callSid: "CA_lost", at: "2026-11-02T10:00:00.000Z" },
          { callSid: "CA1", at: new Date().toISOString(), redialAt: new Date(Date.now() + 60_000).toISOString() },
        ],
      });
      const end = watch(t, { signal: controller.signal });
      await vi.advanceTimersByTimeAsync(59_000);
      expect(fetchMock).not.toHaveBeenCalled();
      controller.abort();
      expect(await end).toBe("aborted");
    } finally {
      vi.useRealTimers();
    }
  });

  describe("what a watch does next", () => {
    const limits = { intervalMs: 5_000, limitMs: 30 * 60_000 };
    const T = Date.parse("2026-12-03T12:00:00.000Z");
    const expired = [{ callSid: "CA1", at: "2026-12-03T10:00:00.000Z", redialAt: "2026-12-03T10:10:00.000Z" }];

    it("never gives up without the server's answer since the limit passed", () => {
      // Offline from the start: only an answer counts, not the time.
      const first = nextWatchStep(expired, T, {}, limits);
      expect(first).toEqual({ waitMs: 5_000, clock: { expiredAt: T } });
      // An answer from before the limit passed (the computer slept since).
      const asleep = nextWatchStep(expired, T, { answeredAt: T - 60_000 }, limits);
      expect(asleep).toEqual({ waitMs: 5_000, clock: { answeredAt: T - 60_000, expiredAt: T } });
      expect(nextWatchStep(expired, T + 6_000, { expiredAt: T, askedAt: T + 5_000, answeredAt: T + 5_500 }, limits))
        .toEqual({ end: "gave-up" });
    });

    it("retries a server that does not answer slowly, and only for the limit", () => {
      let clock: WatchClock = { expiredAt: T };
      const waits: number[] = [];
      for (let now = T; ; ) {
        const step = nextWatchStep(expired, now, clock, limits);
        if ("end" in step) {
          expect(step.end).toBe("gave-up");
          break;
        }
        waits.push(step.waitMs);
        now += step.waitMs;
        clock = { ...step.clock, askedAt: now }; // the request fails: no answeredAt
      }
      expect(waits).toEqual([5_000, 300_000, 300_000, 300_000, 300_000, 300_000, 300_000]);
    });

    it("counts a call's limit from its redial, not from the first dial", () => {
      const redialled = [{ callSid: "CA1", at: "2026-12-03T10:00:00.000Z", redialAt: "2026-12-03T10:30:00.000Z" }];
      const at = (hhmm: string) => Date.parse(`2026-12-03T${hhmm}:00.000Z`);
      // Past the first dial's limit (10:30), within the redial's (11:00): still live.
      expect(nextWatchStep(redialled, at("10:45"), { answeredAt: at("10:44") }, limits)).toEqual({
        waitMs: 5_000,
        clock: { answeredAt: at("10:44"), expiredAt: undefined },
      });
      expect(nextWatchStep(redialled, at("11:00"), { answeredAt: at("11:00") }, limits)).toEqual({ end: "gave-up" });
    });

    it("keeps waiting for a live call, and ends when nothing is awaited", () => {
      const live = [{ callSid: "CA2", at: new Date(T - 60_000).toISOString() }];
      expect(nextWatchStep([...expired, ...live], T, { expiredAt: T - 1 }, limits)).toEqual({
        waitMs: 5_000,
        clock: { expiredAt: undefined },
      });
      expect(nextWatchStep([], T, {}, limits)).toEqual({ end: "done" });
    });
  });

  it("hands over each report the transcript holds once, whoever stored it", async () => {
    const held: string[] = [];
    const t = chat();
    const end = watch(t, { onHeld: messages => held.push(...messages.map(m => m.id)) });
    t.messages.push({ id: "call-report-CA1", role: "assistant", text: "stored by another tab", at: "" });
    expect(await end).toBe("done");
    expect(held).toEqual(["call-report-CA1"]);
  });

  it("counts the limit from the redial, not from the first call", async () => {
    const t = chat({
      messages: [{ id: "call-report-CA1", role: "assistant", text: "missed", at: "" }],
      calls: [{ callSid: "CA1", at: "2026-12-03T10:00:00.000Z", redialAt: "2026-12-03T10:30:00.000Z" }],
    });
    // Past the first dial's limit already; the redial's ends at 11:00.
    let now = Date.parse("2026-12-03T10:45:00.000Z");
    fetchMock.mockImplementation(async () => {
      now += 2 * 60_000;
      return respond([]);
    });
    expect(await watch(t, { now: () => now })).toBe("gave-up");
    expect(now).toBe(Date.parse("2026-12-03T11:01:00.000Z")); // the first answer after 11:00
    expect(fetchMock).toHaveBeenCalledTimes(8);
  });

  it("does not take a transcript it could not read for the server's answer", async () => {
    vi.useFakeTimers({ now: Date.parse("2026-12-03T12:00:00.000Z") });
    try {
      // Past its limit, and every read before a request fails: the server is never asked.
      const t = chat({ calls: [{ callSid: "CA1", at: "2026-12-03T10:00:00.000Z" }] });
      let reads = 0;
      const end = watchCallReports({
        transcript: async () => (reads++ % 2 ? null : t),
        onReports: async () => {},
        signal: new AbortController().signal,
        intervalMs: 1,
      });
      let settled = false;
      void end.then(() => (settled = true));
      await vi.advanceTimersByTimeAsync(29 * 60_000);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(2 * 60_000);
      expect(await end).toBe("gave-up"); // after the limit without an answer, as a server that is down
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not bring a redial back from a report stored earlier", () => {
    const missed = { ...report("CA1"), redial_at: "2026-12-03T10:30:00.000Z" };
    const calls = [{ callSid: "CA1", at: "2026-12-03T10:00:00.000Z" }];
    const first = withReports({ messages: [], calls }, [missed]);
    expect(first.calls?.[0].redialAt).toBe(missed.redial_at);
    const settled = withReports(first, [{ ...report("CA2"), first_call_sid: "CA1", redial_at: null }]);
    expect(settled.calls?.[0].redialAt).toBeUndefined();
    expect(withReports(settled, [missed])).toEqual(settled);
  });

  it("follows the newest report of a call, whatever order its reports come in", () => {
    const calls = [{ callSid: "CA1", at: "2026-12-03T10:00:00.000Z" }];
    const missed = {
      ...report("CA1"),
      first_call_sid: "CA1",
      reported_at: "2026-12-03T10:01:00.000Z",
      redial_at: "2026-12-03T10:30:00.000Z",
    };
    const answered = { ...report("CA2"), first_call_sid: "CA1", reported_at: "2026-12-03T10:32:00.000Z", redial_at: null };
    const reversed = withReports({ messages: [], calls }, [answered, missed]);
    const inOrder = withReports(withReports({ messages: [], calls }, [missed]), [answered]);
    expect(awaitedCalls(reversed)).toEqual([]);
    expect(reversed.calls).toEqual(inOrder.calls);
  });

  it("recovers the redial a report stored before chats followed redials announced", async () => {
    const at = new Date(Date.now() - 60 * 60_000).toISOString();
    const missed = { ...report("CA1"), reported_at: at, redial_at: new Date(Date.now() + 60_000).toISOString() };
    fetchMock.mockImplementation(async () => respond([missed]));
    for (const conversationId of [CONV, undefined]) {
      // Stored by the old page: the message, and a call that never followed a report.
      const t = chat({
        conversationId,
        messages: [{ id: "call-report-CA1", role: "assistant", text: missed.text, at }],
        calls: [{ callSid: "CA1", at }],
      });
      expect(awaitedCalls(t)).toEqual([]);
      const fetched = await fetchMissingReports(t);
      expect(fetched).toEqual([missed]);
      const next = withReports(t, fetched);
      expect(next.messages).toHaveLength(1);
      expect(awaitedCalls(next)).toEqual([{ callSid: "CA1", at, reportedAt: at, redialAt: missed.redial_at }]);
      // Followed now: the stored report is not asked for again.
      expect(await fetchMissingReports({ ...t, ...next })).toEqual([]);
    }
  });

  it("takes a first dial whose first_call_sid is empty as its own", async () => {
    fetchMock.mockImplementation(async () => respond([{ ...report("CA1"), first_call_sid: "" }]));
    expect((await fetchMissingReports(chat())).map(r => r.call_sid)).toEqual(["CA1"]);
  });

  it("takes a redial's report on the main conversation by its first call", async () => {
    const redial = (sid: string, first: string) => ({ ...report(sid), first_call_sid: first });
    fetchMock.mockImplementation(async () => respond([redial("CA2", "CA1"), redial("CA8", "CA7")]));
    expect((await fetchMissingReports(chat())).map(r => r.call_sid)).toEqual(["CA2"]);
  });

  it("takes only the calls it placed on the main web conversation, and asks nothing without one", async () => {
    fetchMock.mockImplementation(async () => respond([report("CA1"), report("CA9")]));
    const t = chat({ calls: [{ callSid: "CA1", at: "2026-11-02T10:00:00.000Z" }] });
    expect((await fetchMissingReports(t)).map(r => r.call_sid)).toEqual(["CA1"]);
    const url = new URL(String(fetchMock.mock.calls.at(-1)![0]));
    expect(url.searchParams.get("conversation_id")).toBeNull();
    expect(url.searchParams.get("since")).toBe("2026-11-02T09:55:00.000Z");

    fetchMock.mockClear();
    expect(await fetchMissingReports(chat({ calls: undefined }))).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("takes every new report of a conversation of its own", async () => {
    fetchMock.mockImplementation(async () => respond([report("CA1"), report("CA9")]));
    const t = chat({
      conversationId: CONV,
      messages: [{ id: "call-report-CA1", role: "assistant", text: "stored", at: "" }],
      calls: [{ callSid: "CA1", at: new Date().toISOString(), reportedAt: new Date().toISOString() }],
    });
    expect((await fetchMissingReports(t)).map(r => r.call_sid)).toEqual(["CA9"]);
    const url = new URL(String(fetchMock.mock.calls.at(-1)![0]));
    expect(url.searchParams.get("since")).toBe("2026-11-02T08:55:00.000Z");
  });
});
