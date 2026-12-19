import type { SessionIdentity } from "@/stores/session";

/**
 * A signed-in identity for tests: Alice, not an admin, with `/api/identity/me`
 * already answered. Override what a test is about.
 */
export function testIdentity(over: Partial<SessionIdentity> = {}): SessionIdentity {
  return { id: "alice", displayName: "Alice", email: null, isAdmin: false, verified: true, ...over };
}
