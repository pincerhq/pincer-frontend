import { setAuth } from "@/lib/pincerClient";
import { useSession, type SessionIdentity } from "@/stores/session";

/**
 * A signed-in identity for tests: Alice, not an admin, with `/api/identity/me`
 * already answered. Override what a test is about.
 */
export function testIdentity(over: Partial<SessionIdentity> = {}): SessionIdentity {
  return { id: "alice", displayName: "Alice", email: null, isAdmin: false, verified: true, failed: false, ...over };
}

/** A stored session on `http://api.test` for `identity`, whose `/api/identity/me` is not asked for. */
export function signInAs(identity: SessionIdentity = testIdentity(), { persist = false } = {}): void {
  const apiUrl = "http://api.test";
  setAuth({ apiUrl, token: "access-1", refreshToken: "refresh-1", expiresAt: Date.now() + 1800_000, userId: identity.id }, { persist });
  // Known before `refresh()` reads the record, so it finds nobody new to load.
  useSession.setState({ apiUrl, identity });
  useSession.getState().refresh();
}
