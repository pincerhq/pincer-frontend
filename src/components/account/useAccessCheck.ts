/**
 * The wait for `GET /api/identity/me` on a screen that needs its answer: how
 * long to wait, and asking again. The answer itself is the session store's;
 * whoever uses this unmounts once it is there.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "@/stores/session";

/** An answer that takes longer than this is treated as a failed one. */
export const ANSWER_TIMEOUT_MS = 10_000;

/** `waiting` for the first answer, `error` once it failed or took too long, `retrying` after `retry()`. */
export type AccessCheckState = "waiting" | "error" | "retrying";

export function useAccessCheck(failed: boolean): { state: AccessCheckState; retry: () => void } {
  const loadIdentity = useSession((s) => s.loadIdentity);
  const [retrying, setRetrying] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  /** The latest retry: an older call that settles late must not end it. */
  const latest = useRef(0);

  const state: AccessCheckState = timedOut ? "error" : retrying ? "retrying" : failed ? "error" : "waiting";

  useEffect(() => {
    if (state === "error") return;
    const timer = setTimeout(() => setTimedOut(true), ANSWER_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [state]);

  const retry = useCallback(() => {
    const call = ++latest.current;
    setTimedOut(false);
    setRetrying(true);
    void loadIdentity().finally(() => {
      if (latest.current === call) setRetrying(false);
    });
  }, [loadIdentity]);

  return { state, retry };
}
