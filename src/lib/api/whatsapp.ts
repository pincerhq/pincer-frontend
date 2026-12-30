/**
 * The WhatsApp account Pincer is linked to, for the application settings page.
 *
 *   GET /api/settings/channels/whatsapp   admin, signed-in session only
 *
 * The request succeeds in every state of the link: the body's own `status`
 * says 200 (connected), 202 (connecting) or 404 (no account: `code` is the QR
 * code to scan, good for `ttl` seconds). Without an account, asking starts a
 * pairing, so only a page that shows the code may poll it. An HTTP error means
 * the backend could not say: 409 WhatsApp does not run, 503 it cannot be
 * linked right now, 404 the backend predates the route.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { REFETCH_INTERVALS } from "@/lib/constants";
import { isConnected } from "@/lib/pincerClient";
import { ApiError, request, type Schema } from "./client";

const queryKey = ["settings", "channels", "whatsapp"] as const;

/** This many polls in a row without an answer, and the last answer no longer counts. */
const MAX_MISSED_POLLS = 3;

/** `expiresAt` is on this browser's clock, counted from when the code arrived. */
export type WhatsAppLink = { state: "linked" } | { state: "connecting" } | { state: "unlinked"; code: string | null; expiresAt: number };

/** What the polls so far say: the last link while it still counts, and why the last poll failed. */
interface PollResult {
  link: WhatsAppLink | null;
  error: ApiError | null;
  /** Failed polls since the last answer. */
  missed: number;
}

function linkOf(wire: Schema<"WhatsAppAuthorizationOut">): WhatsAppLink {
  if (wire.status === 200) return { state: "linked" };
  if (wire.status === 202) return { state: "connecting" };
  return { state: "unlinked", code: wire.code ?? null, expiresAt: Date.now() + (wire.ttl ?? 0) * 1000 };
}

/**
 * No answer from the backend itself: a dropped connection, a timeout, a rate
 * limit, a proxy's error (Cloudflare has its own, 520 and up). Not 503: that
 * is the backend saying why the account cannot be linked now.
 */
function isTransient({ status }: ApiError): boolean {
  return [0, 408, 429].includes(status) || (status >= 500 && status !== 503);
}

/** A refusal that asking again does not change: not an admin, no such route, WhatsApp does not run. */
export function isFinal({ status }: ApiError): boolean {
  return [401, 403, 404, 409].includes(status);
}

/** A miss says nothing new, so the last link stands for a while. A refusal ends it for good. */
function afterFailure(last: PollResult | undefined, error: ApiError): PollResult {
  // The page asks again when it gets the focus back: a miss then does not undo the refusal.
  if (last?.error && isFinal(last.error) && isTransient(error)) return last;
  const missed = (last?.missed ?? 0) + 1;
  const link = last?.link ?? null;
  const expired = link?.state === "unlinked" && Date.now() >= link.expiresAt;
  const stands = isTransient(error) && missed < MAX_MISSED_POLLS && !expired;
  return { link: stands ? link : null, error, missed };
}

/**
 * The state of the link, polled until the backend refuses. `link` is what to
 * show; without one, `error` says why (neither: no answer yet).
 *
 * A failed poll is a result here, not a query error: what it changes depends
 * on the polls before it, and the query would forget its error on every retry.
 */
export function useWhatsAppLink(enabled: boolean) {
  const qc = useQueryClient();
  const { data, refetch } = useQuery<PollResult>({
    queryKey,
    queryFn: async () => {
      try {
        const link = linkOf(await request<Schema<"WhatsAppAuthorizationOut">>("/api/settings/channels/whatsapp"));
        return { link, error: null, missed: 0 };
      } catch (err) {
        // Not an `ApiError`: the connection dropped in the middle of the body.
        const error = err instanceof ApiError ? err : new ApiError(err instanceof Error ? err.message : String(err), 0);
        return afterFailure(qc.getQueryData<PollResult>(queryKey), error);
      }
    },
    enabled: enabled && isConnected(),
    retry: false,
    // A code is only good for seconds: never show one from an earlier visit.
    gcTime: 0,
    // Offline, a poll must fail, not wait: "linked" would stay up unchecked.
    networkMode: "always",
    refetchInterval: ({ state: { data: last } }) => {
      if (last?.error && !isTransient(last.error)) return false;
      return last?.link?.state === "linked" ? REFETCH_INTERVALS.WHATSAPP_LINKED : REFETCH_INTERVALS.WHATSAPP_PAIRING;
    },
  });
  const link = data?.link ?? null;
  return { link, error: link ? null : (data?.error ?? null), refetch };
}
