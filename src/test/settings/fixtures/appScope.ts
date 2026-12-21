/**
 * The application scope (`/api/settings/app/{namespace}`) as a small stateful
 * fake, shared by the unit tests and the e2e mock backend: what each field
 * falls back to, a PATCH applied to what is stored, and the view answered.
 */
import type { MailboxField } from "./mailbox";

/** What each app field falls back to when nothing is stored: its env or default value. */
export const APP_FALLBACK: Record<string, Record<string, MailboxField>> = {
  "system.mail": {
    smtp_host: { value: "", source: "default" },
    smtp_port: { value: 587, source: "default" },
    smtp_allow_insecure: { value: false, source: "default" },
    username: { value: "", source: "default" },
    password: { value: { set: false }, source: "default" },
    from_addr: { value: "", source: "default" },
  },
  "tools.email": {
    imap_host: { value: "imap.env.example.com", source: "env" },
    imap_port: { value: 993, source: "default" },
    imap_allow_insecure: { value: false, source: "default" },
    smtp_host: { value: "", source: "default" },
    smtp_port: { value: 587, source: "default" },
    smtp_allow_insecure: { value: false, source: "default" },
    use_system_mailbox: { value: false, source: "default" },
  },
};

/** What the system sender needs before it can send. */
const SYSTEM_MAIL_REQUIRED = ["smtp_host", "username", "password"];

/** The stored app values, one record per namespace. */
export type AppStore = Record<string, Record<string, MailboxField>>;

export const emptyAppStore = (): AppStore => Object.fromEntries(Object.keys(APP_FALLBACK).map((ns) => [ns, {}]));

/** Apply a PATCH body: `null` falls back, a secret is stored as `{set: true}`. */
export function applyAppPatch(store: AppStore, ns: string, body: Record<string, unknown>): void {
  for (const [field, value] of Object.entries(body)) {
    if (value === null) delete store[ns][field];
    else store[ns][field] = { value: field === "password" ? { set: true } : value, source: "app" };
  }
}

/** The view the backend answers for a namespace. */
export function appViewOf(store: AppStore, ns: string) {
  return {
    namespace: ns,
    values: { ...APP_FALLBACK[ns], ...store[ns] },
    inherited: APP_FALLBACK[ns],
    missing: ns === "system.mail" ? SYSTEM_MAIL_REQUIRED.filter((f) => !store[ns][f]) : [],
  };
}
