/**
 * The identity's mailbox (`tools.email` → `accounts.primary`) as the backend
 * describes it, shared by the unit tests and the e2e mock backend.
 */

/** One field of a view: its value and where it comes from. */
export type MailboxField = { value: unknown; source: string };

/** What a new mailbox inherits: the company server, nothing of its own. */
export const EMPTY_MAILBOX: Record<string, MailboxField> = {
  imap_host: { value: "imap.example.com", source: "app" },
  imap_port: { value: 993, source: "default" },
  imap_allow_insecure: { value: false, source: "default" },
  smtp_host: { value: "smtp.example.com", source: "app" },
  smtp_port: { value: 587, source: "default" },
  smtp_allow_insecure: { value: false, source: "default" },
  username: { value: "", source: "default" },
  password: { value: { set: false }, source: "default" },
  from_addr: { value: "", source: "default" },
};

/**
 * The backend's `missing` for a mailbox: username and password until the
 * user sets them. No mailbox at all reports nothing missing.
 */
export function missingOf(primary: Record<string, MailboxField> | null): string[] {
  if (!primary) return [];
  return ["username", "password"].filter((f) => primary[f].source !== "user").map((f) => `accounts.primary.${f}`);
}
