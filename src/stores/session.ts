/**
 * Owner-app session (FE-BINDING: "Session store"; FE-ADR-003 phase 1).
 *
 * zustand holds only session/UI state: the backend connection, the tenant
 * (null until C3), the role (`owner` in phase 1), the per-browser user id,
 * the owner app's locale and where to return after a re-login. Server state
 * stays in TanStack Query, and is dropped whenever the signed-in identity
 * changes: the cache must never show one person another's calls.
 *
 * Sign-in is an identity's name or email plus password against
 * `POST /api/auth/login`. The token pair lives in memory + sessionStorage;
 * "remember this device" moves it to localStorage. Both are cleared on
 * logout. This store is the single source of truth for "is someone signed
 * in" — the route guards read `connected`, nothing else.
 *
 * When the session is lost (`onAuthLost` in pincerClient: an invalid token or
 * a rejected refresh) the store disconnects and records the current path as
 * `returnTo`, so the auth guard can send the person to the login and the
 * login can bring them back. `safeReturnTo` rejects a return path that is not
 * a same-origin path or that carries a credential.
 */
import { create } from "zustand";
import {
  AUTH_STORAGE_KEY,
  authFromTokenPair,
  clearAuth,
  dropMemoryAuth,
  endSession,
  getAuth,
  getUserId,
  isAuthPersisted,
  normalizeApiUrl,
  onAuthLost,
  setAuth,
  type PincerAuth,
} from "@/lib/pincerClient";
import { authApi, isAdminIdentity } from "@/lib/api/auth";
import { queryClient } from "@/lib/queryClient";
import { setTenantId } from "@/lib/api/tenant";
import i18n from "@/i18n";
import { env } from "@/lib/env";

export type VoiceLocale = "de" | "en";

/** The languages the app is translated into, as every language picker offers them. */
export const LOCALES: VoiceLocale[] = ["en", "de"];

/** Phase 1: everyone is the owner. Phase 2 (C3) adds `staff`. */
/** C3 roles: `owner`, `staff` (wire `viewer`), `admin` (operator acting as owner, impersonation audited). */
export type Role = "owner" | "staff" | "admin";

/**
 * Actions the UI gates on. Nav rows and buttons ask `can()` from day one so
 * C3's roles need no refactor — only this table changes.
 */
export type OwnerAction =
  | "view_full_number"
  | "copy_full_number"
  | "view_transcript_full"
  | "change_settings"
  | "view_costs"
  | "manage_team"
  | "start_call"
  | "handle_attention"
  | "add_knowledge"
  | "view_reports"
  | "start_campaign"
  | "erase_data";

const ROLE_ACTIONS: Record<Role, ReadonlySet<OwnerAction>> = {
  owner: new Set<OwnerAction>([
    "view_full_number",
    "copy_full_number",
    "view_transcript_full",
    "change_settings",
    "view_costs",
    "manage_team",
    "start_call",
    "handle_attention",
    "add_knowledge",
    "view_reports",
    "start_campaign",
    "erase_data",
  ]),
  staff: new Set<OwnerAction>(["start_call", "handle_attention", "add_knowledge", "view_reports"]),
  admin: new Set<OwnerAction>([
    "view_full_number",
    "copy_full_number",
    "view_transcript_full",
    "change_settings",
    "view_costs",
    "manage_team",
    "start_call",
    "handle_attention",
    "add_knowledge",
    "view_reports",
    "start_campaign",
    "erase_data",
  ]),
};

const LOCALE_KEY = "voice.locale";
const RETURN_TO_KEY = "voice.returnTo";
/** Flags of the old browser-side login; nothing reads them any more. */
const LEGACY_KEYS = ["isAuthenticated", "userEmail"];

/** The wire role names C3 uses → the app's. */
export function roleFromWire(raw: string | null | undefined): Role | null {
  const k = (raw ?? "").toLowerCase();
  if (k === "owner" || k === "admin") return k;
  if (k === "viewer" || k === "staff") return "staff";
  return null;
}

export function canRole(role: Role | null, action: OwnerAction): boolean {
  if (!role) return false;
  return ROLE_ACTIONS[role].has(action);
}

export type DisconnectReason = "unauthorized" | "user";

export interface LoginInput {
  /** Identity name or email. */
  identifier: string;
  password: string;
  remember?: boolean;
  /** Defaults to `VITE_PINCER_API_URL`, else the page origin. */
  apiUrl?: string;
}

/** Who is signed in, from `GET /api/identity/me`. */
export interface SessionIdentity {
  id: string;
  displayName: string | null;
  email: string | null;
  /**
   * May read and change the application settings. False until
   * `GET /api/identity/me` says otherwise; the backend checks it again on
   * every settings request, so this only decides what the UI shows.
   */
  isAdmin: boolean;
  /**
   * `GET /api/identity/me` has answered for this identity at least once, so
   * `isAdmin` is known rather than assumed. False until the first answer (and
   * while the first one keeps failing). A later reload that fails keeps the
   * last answer, so it stays true.
   */
  verified: boolean;
  /**
   * The last `GET /api/identity/me` failed and none has answered for this
   * identity yet: a screen that needs the answer shows an error, not a wait.
   */
  failed: boolean;
}

/** Who is signed in before `GET /api/identity/me` has answered: the id only, no admin rights. */
function emptyIdentity(id: string): SessionIdentity {
  return { id, displayName: null, email: null, isAdmin: false, verified: false, failed: false };
}

export interface SessionState {
  apiUrl: string | null;
  connected: boolean;
  remembered: boolean;
  tenantId: string | null;
  tenantName: string | null;
  role: Role | null;
  /** C3 §3.5: an instance admin acting inside this tenant (banner + audit). */
  impersonating: boolean;
  userId: string;
  locale: VoiceLocale;
  returnTo: string | null;
  lastDisconnect: DisconnectReason | null;
  /** Null until `/api/identity/me` answered (and when it could not). */
  identity: SessionIdentity | null;

  /** Sign in with name/email + password, then store the session. Throws ApiError. */
  login(input: LoginInput): Promise<void>;
  /** Change the password and store the token pair that replaces the current one. Throws ApiError. */
  changePassword(currentPassword: string, newPassword: string): Promise<void>;
  /** Clear the session here, and end it on the server (best effort, not awaited). */
  logout(): void;
  disconnect(reason?: DisconnectReason): void;
  can(action: OwnerAction): boolean;
  setTenant(id: string | null): void;
  setRole(role: Role | null): void;
  /** Phase 2 session facts from `POST /api/auth/session` (or `/api/status.tenancy`). */
  setSessionInfo(info: { tenantId: string | null; tenantName?: string | null; role: Role | null; impersonating?: boolean }): void;
  setLocale(locale: VoiceLocale): void;
  setReturnTo(path: string | null): void;
  /** Re-read the persisted connection (after another tab or the login page changed it). */
  refresh(): void;
  /** Load `identity` from `/api/identity/me`. Best effort: never throws. */
  loadIdentity(): Promise<void>;
}

/** German unless the browser (or an explicit choice) says English. */
export function resolveVoiceLocale(language: string | undefined = i18n.language): VoiceLocale {
  try {
    const stored = localStorage.getItem(LOCALE_KEY);
    if (stored === "de" || stored === "en") return stored;
  } catch {
    /* storage unavailable */
  }
  return language?.toLowerCase().startsWith("en") ? "en" : "de";
}

function readReturnTo(): string | null {
  try {
    return sessionStorage.getItem(RETURN_TO_KEY);
  } catch {
    return null;
  }
}

function writeReturnTo(path: string | null) {
  try {
    if (path) sessionStorage.setItem(RETURN_TO_KEY, path);
    else sessionStorage.removeItem(RETURN_TO_KEY);
  } catch {
    /* storage unavailable */
  }
}

/** Only same-origin paths are worth returning to; never a URL with a token in it. */
export function safeReturnTo(path: string | null | undefined): string | null {
  // Browsers read a backslash as a slash, so "/\host" is another origin too.
  if (!path || !path.startsWith("/") || path.includes("\\")) return null;
  try {
    if (new URL(path, window.location.origin).origin !== window.location.origin) return null;
  } catch {
    return null;
  }
  if (/[?&#](t|token|access_token|key)=/i.test(path)) return null;
  return path;
}

/** The backend this deployment talks to when the login does not say otherwise. */
export function defaultApiUrl(): string {
  const configured = env("VITE_PINCER_API_URL");
  if (configured) return normalizeApiUrl(configured);
  if (typeof window !== "undefined" && window.location?.origin) return normalizeApiUrl(window.location.origin);
  return "";
}

/**
 * Where to go after signing in: `?returnTo=` when it is a safe same-origin
 * path, else the path recorded when the session was lost, else `fallback`.
 */
export function resolveReturnTo(fallback: string): string {
  const fromQuery =
    typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("returnTo") : null;
  return safeReturnTo(fromQuery) ?? useSession.getState().returnTo ?? fallback;
}

function purgeLegacyFlags() {
  for (const kind of ["local", "session"] as const) {
    try {
      const storage = kind === "local" ? localStorage : sessionStorage;
      for (const key of LEGACY_KEYS) storage.removeItem(key);
    } catch {
      /* storage unavailable */
    }
  }
}

/** A failed `GET /api/identity/me` is asked again after this long. */
const IDENTITY_RETRY_MS = 30_000;
/** On refocus, an answer older than this is asked again. */
const IDENTITY_STALE_MS = 5 * 60_000;
/** When `/api/identity/me` last answered (0: not yet, or signed out). */
let identityLoadedAt = 0;
let identityRetry: ReturnType<typeof setTimeout> | null = null;

function cancelIdentityRetry(): void {
  if (identityRetry !== null) clearTimeout(identityRetry);
  identityRetry = null;
}

/** Forget the last answer: the next identity is loaded afresh. */
function forgetIdentityLoad(): void {
  cancelIdentityRetry();
  identityLoadedAt = 0;
}

/** Whose session it is: a user id means nothing without the backend it belongs to. */
interface SessionKey {
  apiUrl: string | null;
  userId: string | null;
}

/** The key of a stored session record. */
const keyOf = (auth: PincerAuth | null): SessionKey => ({ apiUrl: auth?.apiUrl ?? null, userId: auth?.userId ?? null });

/** The key of the session this store shows. */
const shownKey = (s: Pick<SessionState, "apiUrl" | "identity">): SessionKey => ({ apiUrl: s.apiUrl, userId: s.identity?.id ?? null });

/** The same person on the same backend; two signed-out sides are no session at all. */
function isSameSession(a: SessionKey, b: SessionKey): boolean {
  return a.userId !== null && a.userId === b.userId && a.apiUrl === b.apiUrl;
}

export const useSession = create<SessionState>((set, get) => {
  const auth = getAuth();
  return {
    apiUrl: auth?.apiUrl ?? null,
    connected: auth !== null,
    remembered: isAuthPersisted(),
    tenantId: null,
    tenantName: null,
    role: auth ? "owner" : null,
    impersonating: false,
    userId: getUserId(),
    locale: resolveVoiceLocale(),
    returnTo: safeReturnTo(readReturnTo()),
    lastDisconnect: null,
    identity: auth ? emptyIdentity(auth.userId) : null,

    async login({ identifier, password, remember = false, apiUrl }) {
      const url = normalizeApiUrl((apiUrl ?? "").trim() || defaultApiUrl());
      // Nothing is stored before the server accepted the credentials, so a
      // failed attempt leaves whatever session there was untouched.
      const pair = await authApi.login(url, identifier.trim(), password);
      // Signing in over someone else's session: what they loaded is not this person's.
      const auth = authFromTokenPair(url, pair);
      if (!isSameSession(keyOf(auth), shownKey(get()))) queryClient.clear();
      setAuth(auth, { persist: remember });
      forgetIdentityLoad();
      set({
        apiUrl: url,
        connected: true,
        remembered: remember,
        role: "owner",
        lastDisconnect: null,
        identity: emptyIdentity(pair.pincer_user_id),
      });
      await get().loadIdentity();
    },

    async changePassword(currentPassword, newPassword) {
      const before = getAuth();
      // Nothing is stored on failure: the old pair is still the valid one.
      const pair = await authApi.changePassword(currentPassword, newPassword);
      const auth = getAuth();
      // Signed out, or signed in as someone else, while this was in the air.
      // Storing the pair would undo that, and it must not stay live either.
      if (!auth || auth.userId !== before?.userId) {
        if (before) void endSession(authFromTokenPair(before.apiUrl, pair));
        return;
      }
      // Back where the old pair was: a session-only tab stays session-only.
      setAuth(authFromTokenPair(auth.apiUrl, pair), { persist: isAuthPersisted() });
    },

    logout() {
      const auth = getAuth();
      forgetIdentityLoad();
      clearAuth();
      queryClient.clear();
      writeReturnTo(null);
      set({ apiUrl: null, connected: false, remembered: false, role: null, tenantId: null, tenantName: null, impersonating: false, returnTo: null, lastDisconnect: "user", identity: null });
      setTenantId(null);
      if (auth) void authApi.logout(auth);
    },

    disconnect(reason = "user") {
      const here = typeof window !== "undefined" ? window.location.pathname + window.location.search : "";
      const returnTo = reason === "unauthorized" ? safeReturnTo(here) : null;
      forgetIdentityLoad();
      clearAuth();
      queryClient.clear();
      writeReturnTo(returnTo);
      set({ apiUrl: null, connected: false, remembered: false, role: null, lastDisconnect: reason, returnTo, identity: null });
    },

    can(action) {
      return canRole(get().role, action);
    },

    setTenant(id) {
      setTenantId(id);
      set({ tenantId: id });
    },

    setRole(role) {
      set({ role });
    },

    setSessionInfo(info) {
      setTenantId(info.tenantId);
      set({ tenantId: info.tenantId, tenantName: info.tenantName ?? null, role: info.role ?? get().role, impersonating: Boolean(info.impersonating) });
    },

    setLocale(locale) {
      try {
        localStorage.setItem(LOCALE_KEY, locale);
      } catch {
        /* storage unavailable */
      }
      set({ locale });
    },

    setReturnTo(path) {
      const safe = safeReturnTo(path);
      writeReturnTo(safe);
      set({ returnTo: safe });
    },

    refresh() {
      const current = getAuth();
      const previous = get().identity;
      const same = isSameSession(shownKey(get()), keyOf(current));
      // Another tab signed out or signed in as someone else: the cache is the
      // previous identity's. Mounted views start over with the new one's data.
      if (!current) queryClient.clear();
      else if (previous && !same) void queryClient.resetQueries();
      // Someone else, or no one: the last `/me` answer was not theirs.
      if (!same) forgetIdentityLoad();
      set({
        apiUrl: current?.apiUrl ?? null,
        connected: current !== null,
        remembered: isAuthPersisted(),
        role: current ? (get().role ?? "owner") : null,
        lastDisconnect: current !== null ? null : get().lastDisconnect,
        identity: !current ? null : same ? previous : emptyIdentity(current.userId),
      });
      // This window may stay visible, so no refocus would ask for the new one.
      if (current && !same) void get().loadIdentity();
    },

    async loadIdentity() {
      const asked = getAuth();
      if (!asked) return;
      const { userId } = asked;
      try {
        const me = await authApi.me();
        // Signed out, or signed in as someone else, while this was in the air.
        if (!isSameSession(keyOf(asked), keyOf(getAuth()))) return;
        set({
          identity: {
            id: me.pincer_user_id ?? userId,
            displayName: me.display_name ?? null,
            email: me.email ?? null,
            isAdmin: isAdminIdentity(me),
            verified: true,
            failed: false,
          },
        });
        identityLoadedAt = Date.now();
        cancelIdentityRetry();
      } catch {
        // Never fail a sign-in on it, but do not settle for it either: the
        // admin flag comes from here, so ask again in a while (and on refocus).
        if (!isSameSession(keyOf(asked), keyOf(getAuth()))) return;
        const identity = get().identity;
        if (identity && !identity.verified) set({ identity: { ...identity, failed: true } });
        if (identityRetry !== null) return;
        identityRetry = setTimeout(() => {
          identityRetry = null;
          if (isSameSession(keyOf(asked), keyOf(getAuth()))) void get().loadIdentity();
        }, IDENTITY_RETRY_MS);
      }
    },
  };
});

/** Reload who is signed in when the last answer is old or failed: a role change shows up without a reload. */
function refreshIdentityIfStale(): void {
  const state = useSession.getState();
  if (!state.connected) return;
  if (identityRetry === null && Date.now() - identityLoadedAt < IDENTITY_STALE_MS) return;
  cancelIdentityRetry();
  void state.loadIdentity();
}

/** Whether the signed-in identity may see the application settings. */
export function useIsAdmin(): boolean {
  return useSession((s) => s.identity?.isAdmin === true);
}

/** What is known of the admin flag: `pending` until `/api/identity/me` has answered, `unavailable` once it failed instead. */
export type AdminAccess = "pending" | "unavailable" | "admin" | "denied";

/** For a route that only admins may open: wait while `pending`, offer a retry on `unavailable`, turn away on `denied`. */
export function useAdminAccess(): AdminAccess {
  return useSession((s) => {
    if (s.identity?.verified) return s.identity.isAdmin ? "admin" : "denied";
    return s.identity?.failed ? "unavailable" : "pending";
  });
}

/** Identifies the session on screen: changes when someone else, or another backend, takes over. */
export function useSessionKey(): string {
  return useSession((s) => `${s.apiUrl ?? ""} ${s.identity?.id ?? ""}`);
}

/** Hook form of `can()` that re-renders when the role changes. */
export function useCan(action: OwnerAction): boolean {
  return useSession((s) => canRole(s.role, action));
}

// One subscription for the life of the app: a lost session logs out.
onAuthLost(() => {
  if (useSession.getState().connected) useSession.getState().disconnect("unauthorized");
});

purgeLegacyFlags();

if (typeof window !== "undefined") {
  // Another tab signed in, refreshed its tokens or signed out: the copy in
  // memory is stale, so read the record again. Fires for localStorage only —
  // a session-only tab keeps its own record.
  window.addEventListener("storage", (e) => {
    if (e.key !== null && e.key !== AUTH_STORAGE_KEY) return;
    dropMemoryAuth();
    useSession.getState().refresh();
  });
  // Back to the tab, or back online: an old or failed identity answer is asked again.
  window.addEventListener("focus", refreshIdentityIfStale);
  window.addEventListener("online", refreshIdentityIfStale);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refreshIdentityIfStale();
  });
}

if (useSession.getState().connected) void useSession.getState().loadIdentity();
