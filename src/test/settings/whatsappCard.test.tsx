/**
 * The WhatsApp block of the application settings page against a stubbed
 * backend: the QR code and its countdown, the scan and a later unlink, and
 * what failed polls and refusals show.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { focusManager, onlineManager, QueryClientProvider } from "@tanstack/react-query";
import { WhatsAppCard } from "@/components/settings/WhatsAppCard";
import { clearAuth } from "@/lib/pincerClient";
import { queryClient } from "@/lib/queryClient";
import { useSession } from "@/stores/session";
import { signInAs, testIdentity } from "@/test/identity";
import { json } from "./fixtures/response";

const CODE = "data:image/png;base64,QUJD";
const NEXT = "data:image/png;base64,REVG";
const waiting = { status: 404, message: "Not authorized", code: CODE, ttl: 57 };
const connecting = { status: 202, message: "Connecting", code: null, ttl: null };
const linked = { status: 200, message: "ok", code: null, ttl: null };

/** An HTTP status and a body; "dropped" is a lost connection, "cut off" one lost in the middle of the body, "hangs" never answers. */
type Answer = [status: number, body: unknown] | "dropped" | "cut off" | "hangs";

const fetchMock = vi.fn<typeof fetch>();

/** The backend answers in order; the last answer repeats. */
function answers(...list: Answer[]) {
  let n = 0;
  fetchMock.mockImplementation(async () => {
    const answer = list[Math.min(n++, list.length - 1)];
    if (answer === "dropped") throw new TypeError("Failed to fetch");
    if (answer === "cut off") return new Response('{"status": 2', { headers: { "content-type": "application/json" } });
    if (answer === "hangs") return new Promise<Response>(() => {});
    return json(answer[1], answer[0]);
  });
}

const show = (enabled = true) =>
  render(
    <QueryClientProvider client={queryClient}>
      <WhatsAppCard enabled={enabled} />
    </QueryClientProvider>,
  );
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const code = () => screen.queryByRole("img", { name: "WhatsApp QR code" });
const retry = () => screen.queryByRole("button", { name: "Try again" });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchMock);
  signInAs(testIdentity({ isAdmin: true }));
  useSession.setState({ locale: "en" });
});

afterEach(() => {
  focusManager.setFocused(undefined);
  onlineManager.setOnline(true);
  vi.useRealTimers();
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  queryClient.clear();
  clearAuth();
});

describe("WhatsAppCard", () => {
  it("shows the QR code and counts down to the next one", async () => {
    answers([200, waiting], "hangs");
    show();
    await pass(100);
    expect(new URL(String(fetchMock.mock.calls[0][0])).pathname).toBe("/api/settings/channels/whatsapp");
    expect(code()).toHaveAttribute("src", CODE);
    expect(screen.getByRole("status")).toHaveTextContent("No account linked yet.");
    expect(screen.getByText("New code in 57 s")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Open WhatsApp on the phone Pincer should use",
      "Go to Settings → Linked devices → Link a device",
      "Scan this code",
    ]);
    await pass(2_000);
    expect(screen.getByText("New code in 55 s")).toBeInTheDocument();
  });

  it("follows new codes, then the scan, the login and a later unlink", async () => {
    answers([200, waiting], [200, { ...waiting, code: NEXT, ttl: 20 }], [200, connecting], [200, linked], [200, waiting]);
    show();
    await pass(100);
    await pass(3_100);
    expect(code()).toHaveAttribute("src", NEXT);
    await pass(3_100);
    expect(screen.getByRole("status")).toHaveTextContent("Linked, connecting …");
    expect(code()).toBeNull();
    await pass(3_100);
    expect(screen.getByRole("status")).toHaveTextContent(/^Linked$/);
    await pass(15_100);
    expect(code()).toBeInTheDocument();
  });

  it("keeps the code through a dropped poll", async () => {
    answers([200, waiting], "dropped", [200, { ...waiting, code: NEXT }]);
    show();
    await pass(100);
    await pass(3_100);
    expect(code()).toHaveAttribute("src", CODE);
    await pass(3_100);
    expect(code()).toHaveAttribute("src", NEXT);
  });

  it("says so when several polls in a row fail, and recovers by itself", async () => {
    answers([200, waiting], "dropped", "dropped", "dropped", [200, waiting]);
    show();
    await pass(100);
    await pass(6_100);
    expect(code()).toBeInTheDocument();
    await pass(3_000);
    expect(code()).toBeNull();
    expect(retry()).toBeInTheDocument();
    await pass(3_100);
    expect(code()).toBeInTheDocument();
    expect(retry()).toBeNull();
  });

  it("takes an expired code away, although the next request hangs", async () => {
    answers([200, { ...waiting, ttl: 5 }], "hangs");
    show();
    await pass(100);
    expect(code()).toBeInTheDocument();
    await pass(5_000);
    expect(code()).toBeNull();
    expect(screen.getByText("Getting a new code …")).toBeInTheDocument();
  });

  it("drops an expired code at the first failed poll", async () => {
    answers([200, { ...waiting, ttl: 2 }], "dropped");
    show();
    await pass(100);
    await pass(3_100);
    expect(code()).toBeNull();
    expect(retry()).toBeInTheDocument();
  });

  it("does not say Linked for long while the backend is unreachable", async () => {
    answers([200, linked], "dropped");
    show();
    await pass(100);
    await pass(30_100);
    expect(screen.getByText("Linked")).toBeInTheDocument();
    await pass(15_100);
    expect(screen.queryByText("Linked")).toBeNull();
    expect(retry()).toBeInTheDocument();
  });

  it("counts an answer that is cut off as a missed poll", async () => {
    answers([200, linked], "cut off");
    show();
    await pass(100);
    await pass(30_100);
    expect(screen.getByText("Linked")).toBeInTheDocument();
    await pass(15_100);
    expect(screen.queryByText("Linked")).toBeNull();
    expect(retry()).toBeInTheDocument();
  });

  it("offers a retry when the first answer is cut off", async () => {
    answers("cut off");
    show();
    await pass(100);
    expect(screen.getByRole("alert")).not.toBeEmptyDOMElement();
    expect(retry()).toBeInTheDocument();
  });

  it.each([408, 429, 500, 502, 504, 520, 524])("keeps the code through one %i on the way to the backend", async (status) => {
    answers([200, waiting], [status, null], [200, { ...waiting, code: NEXT }]);
    show();
    await pass(100);
    await pass(3_100);
    expect(code()).toHaveAttribute("src", CODE);
    await pass(3_100);
    expect(code()).toHaveAttribute("src", NEXT);
  });

  it("shows that a code is on its way when there is none yet", async () => {
    answers([200, { ...waiting, code: null, ttl: null }], [200, { ...waiting, code: null }], [200, waiting]);
    show();
    await pass(100);
    expect(screen.getByText("Getting a new code …")).toBeInTheDocument();
    await pass(3_100);
    expect(screen.getByText("Getting a new code …")).toBeInTheDocument();
    await pass(3_100);
    expect(code()).toHaveAttribute("src", CODE);
  });

  it("takes the code away the moment it expires, between two ticks", async () => {
    answers([200, { ...waiting, ttl: 2.5 }], "hangs");
    show();
    await pass(0);
    await pass(2_450);
    expect(code()).toBeInTheDocument();
    await pass(100);
    expect(code()).toBeNull();
  });

  it("asks for nothing in a hidden tab, and keeps the code through one failure on return", async () => {
    answers([200, waiting], "dropped", [200, { ...waiting, code: NEXT }]);
    show();
    await pass(100);
    act(() => focusManager.setFocused(false));
    await pass(20_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    act(() => focusManager.setFocused(true));
    await pass(100);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(code()).toHaveAttribute("src", CODE);
    await pass(3_100);
    expect(code()).toHaveAttribute("src", NEXT);
  });

  it("keeps the code through one request that is slow to fail", async () => {
    let fail = () => {};
    answers([200, waiting]);
    show();
    await pass(100);
    fetchMock.mockImplementation(() => new Promise<Response>((_, reject) => (fail = () => reject(new TypeError("Failed to fetch")))));
    await pass(20_000);
    fail();
    await pass(100);
    expect(code()).toBeInTheDocument();
    expect(screen.getByText("New code in 37 s")).toBeInTheDocument();
  });

  it.each<[string, object]>([
    ["Linked", linked],
    ["the code", { ...waiting, ttl: 20 }],
  ])("does not bring %s back when the retry after a refusal is dropped", async (_name, before) => {
    answers([200, before], [503, { detail: "login failed" }], "dropped");
    show();
    await pass(100);
    await pass(15_100);
    expect(screen.getByRole("alert")).toHaveTextContent("login failed");
    fireEvent.click(retry()!);
    await pass(100);
    expect(screen.getByRole("alert")).toHaveTextContent(/Could not reach/);
    expect(screen.queryByText("Linked")).toBeNull();
    expect(code()).toBeNull();
  });

  it("notices that the browser is offline", async () => {
    answers([200, linked], "dropped");
    show();
    await pass(100);
    act(() => onlineManager.setOnline(false));
    await pass(45_100);
    expect(screen.queryByText("Linked")).toBeNull();
    // The retry answers, too: it does not wait for the network.
    fireEvent.click(retry()!);
    await pass(100);
    expect(retry()).toHaveAttribute("aria-disabled", "false");
  });

  it("does not show the code of an earlier visit", async () => {
    answers([200, waiting], "hangs");
    const { unmount } = show();
    await pass(100);
    unmount();
    await pass(100);
    show();
    await pass(600);
    expect(code()).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("Loading …");
  });

  it("keeps the error up while it asks again on its own", async () => {
    answers("dropped", "hangs");
    show();
    await pass(100);
    const alert = screen.getByRole("alert");
    await pass(3_100);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("alert")).toBe(alert);
  });

  it.each([
    [401, "No authenticated identity", /needs an admin who is signed in/],
    [403, "This action requires an admin identity", /needs an admin who is signed in/],
    [409, "WhatsApp is not enabled (PINCER_WHATSAPP_ENABLED)", /WhatsApp is not enabled/],
  ])("explains a %i once, without a retry", async (status, detail, text) => {
    answers([status, { detail }]);
    show();
    await pass(100);
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(retry()).toBeNull();
    await pass(30_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    [404, "Not Found"],
    [409, "WhatsApp is not enabled"],
  ])("keeps to a %i when the request on return to the tab is dropped", async (status, detail) => {
    answers([status, { detail }], "dropped");
    const { container } = show();
    await pass(3_000);
    const before = container.innerHTML;
    act(() => focusManager.setFocused(false));
    act(() => focusManager.setFocused(true));
    await pass(30_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(container.innerHTML).toBe(before);
  });

  it.each([
    [403, /needs an admin/],
    [409, /WhatsApp is not enabled/],
  ])("announces a change from Linked to a %i", async (status, text) => {
    answers([200, linked], [status, { detail: "WhatsApp is not enabled" }]);
    show();
    await pass(100);
    const region = screen.getByRole("status");
    await pass(15_100);
    expect(screen.getByRole("status")).toBe(region);
    expect(region).toHaveTextContent(text);
  });

  it("shows why there is no code, and asks again on request, keeping the focus", async () => {
    const answer: ((r: Response) => void)[] = [];
    fetchMock.mockImplementation(() => new Promise<Response>((resolve) => answer.push(resolve)));
    show();
    await pass(0);
    answer[0](json({ detail: "client_outdated: upgrade neonize" }, 503));
    await pass(30_000);
    expect(screen.getByRole("alert")).toHaveTextContent("client_outdated: upgrade neonize");
    expect(answer).toHaveLength(1);

    const button = retry()!;
    button.focus();
    fireEvent.click(button);
    await pass(100);
    expect(answer).toHaveLength(2);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute("aria-disabled", "true");

    answer[1](json({ detail: "still outdated" }, 503));
    await pass(100);
    expect(screen.getByRole("alert")).toHaveTextContent("still outdated");
    expect(button).toHaveFocus();

    fireEvent.click(button);
    await pass(100);
    answer[2](json(waiting));
    await pass(100);
    expect(code()).toBeInTheDocument();
  });

  it("is not there on a backend without the route", async () => {
    answers([404, { detail: "Not Found" }]);
    const { container } = show();
    // Nor does it flash up while the answer is on its way.
    expect(container).toBeEmptyDOMElement();
    await pass(30_000);
    expect(container).toBeEmptyDOMElement();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("asks for nothing when not enabled", async () => {
    answers([200, waiting]);
    const { container } = show(false);
    await pass(10_000);
    expect(container).toBeEmptyDOMElement();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
