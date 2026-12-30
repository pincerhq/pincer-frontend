# Settings

Pincer's runtime settings have two levels a person can change in the UI:

| Level | Who | Route | UI |
|---|---|---|---|
| Application | Admins, in a signed-in session | `GET`/`PATCH /api/settings/app/{namespace}` | Application settings page at `/settings` (`AppSettingsPage`) |
| User | Each identity, for itself | `GET`/`PATCH /api/me/settings/{namespace}` | "My settings" slide-over (`SettingsPanel`) |

A third level, env vars, is set by the operator and only shown as a value's source.

Both screens build on the same groundwork: the admin flag, the API layer and the form renderer below.

## Application settings page — `src/pages/settings/AppSettingsPage.tsx`

**Link.** "Settings" / "Einstellungen" sits in the platform sidebar right after Integrations (the phone's sidebar sheet too), shown only when `useIsAdmin()` is true.

**Route.** `/settings` is a lazy route inside the signed-in layout route (`ProtectedRoute` around `AppShell`, in `App.tsx`). The route wraps the page in `AdminRoute` (`src/components/AdminRoute.tsx`), itself lazy: it needs the voice translations, which stay out of the platform entry. It reads `useAdminAccess()`:

| Access | When | Shows |
|---|---|---|
| `pending` | `/me` has not answered for this identity yet | "Checking your access …"; nothing is requested |
| `unavailable` | `/me` failed and has never answered for this identity (or took longer than 10 s, a limit of the route) | an error with Try again and a link to the dashboard (`AccessCheck`, `useAccessCheck` and `AccessError` in `src/components/account/`, `RetryNotice` in `src/components/settings/`); it stays up, with focus on the button, while a retry runs |
| `denied` | `/me` answered: not an admin | redirect to `/dashboard` |
| `admin` | `/me` answered: an admin | the page |

An admin who opens `/settings` directly is never bounced before `/me` answers. If the flag is withdrawn while the page is open (the refocus reload), the page redirects.

**WhatsApp.** On top of the sections, `WhatsAppCard` links the WhatsApp account Pincer uses. It does not wait for the settings schema and shows even if that cannot be loaded.

| Backend | Shows |
|---|---|
| no account linked | the QR code, a countdown to the next one, the steps to scan it |
| scanned, not connected yet | "Linked, connecting …" |
| connected | "Linked" |
| 409: WhatsApp is not enabled, or this process does not run it | the server's sentence, no retry |
| 401 / 403 | that a signed-in admin is needed |
| 503 and other errors | the server's sentence and Try again |
| 404: a backend without the route | no card (it appears only once there is an answer, or after half a second) |

It asks every 3 s while a scan or the login is awaited, every 15 s once connected (the phone may unlink Pincer), and stops when the backend refuses. A request that never got the backend's own answer (dropped, cut off, offline, a proxy's error) keeps what is shown until three in a row fail; after a refusal the earlier state never comes back. An expired code is taken away even when no new one arrives. Without an account, asking starts a pairing, so only an admin's open page asks.

**Sections.** One accordion item per namespace in `GET /api/settings/schema?scope=app`, all open:
- **System mail** (`system.mail`): the instance's own sender for invitations and alerts: SMTP host and port, "Allow insecure connection (SMTP)", username, password (write-only), from address.
- **Email tools** (`tools.email`): the IMAP and SMTP host and port and "Allow insecure connection" (one switch per protocol) every mailbox inherits, and the "Use the system mailbox as a fallback" switch. Its hint says it is temporary, and that while it is on, identities without a complete mailbox of their own share the system mailbox.

**"Allow insecure connection"** sits right after its port, here and in "My settings". It is off by default and its hint says it is not recommended: while it is on and the secure connection fails, Pincer connects without checking the certificate, or unencrypted.

Each field shows its source (default, env, set here) and the env vars that can set it. Reset returns it to the env or default value. A save replaces the cached view and makes the user views fetch again, so a change applies without a reload.

The page follows the session locale through `voice-settings` (`page.*`), and so do the platform sidebar's links, through `voice-nav` (`apps.*`). The Language picker in the platform sidebar's user menu sets that locale (`setLocale`).

The page's frame is `PlatformShell` (`src/components/dashboard/PlatformShell.tsx`): phone menu bar, crumb, title, description and an optional action, inside the main menu's frame (`src/components/layout/AppShell.tsx`). Tasks and Integrations use it too.

## User settings panel — `src/components/account/SettingsPanel.tsx`

**Entry points.** "My settings" / "Meine Einstellungen" is the last item before logout in the user menu at the foot of the main menu (`AppSidebar`), which every page has; on a phone it is in the menu drawer, in the block the user button opens (`MobileAccountMenu`). Both draw the items of `useAccountMenu`, which also holds the panels.

The admin's application settings page keeps the plain name "Settings", so the two never share a label. `LazySettingsPanel` loads the panel (and the form library) on first open, so it stays out of the owner app's initial bundle. If it cannot be loaded (a tab older than the last deploy, no network), a toast asks to reload the page, and the next open tries again.

**Shell.** `AccountSheet`, shared with the Profile panel: a right-side sheet, `sm:max-w-md`, paper background, `plat-display` header.

**Sections.** One accordion item per namespace in `GET /api/settings/schema?scope=user`. The first one starts open. The schema is asked for only while the panel is open, and only namespaces it lists are requested, so an admin-only namespace such as `system.mail` never is. There are three states: loading, a load error, and "nothing to set up yet" for an empty schema.

**Email today.** One section, the identity's own mailbox (`tools.email` → `accounts.primary`):
- The IMAP and SMTP host and port show the application's values as placeholders until the user sets their own.
- "Allow insecure connection" (IMAP and SMTP) shows the application's value until the user sets their own; they can turn it on or off for their mailbox. The application's value applies even when the user set their own server; "Keep off" stores off as their own, so a later change by an admin does not reach them.
- Username and password are the user's own and never inherited. The password is write-only and reads "stored" once saved.
- The sender address is optional.
- The section shows "needs setup" while the backend reports a field of the mailbox missing. With no mailbox at all, the backend reports nothing missing; the section says there is no mailbox yet instead.
- "Remove mailbox" asks first, then deletes the entry (`{accounts: {primary: null}}`).

**Late answers.** The sheet's content unmounts when the panel closes, and every form, typed value and field error goes with it. A save that answers after a close only updates the query cache. The reopened panel starts from that view and never shows the old form's error. The panel sends no request of its own, so unlike Profile it keeps no count of closings.

## Admin flag

`useSession().identity.isAdmin` (hook: `useIsAdmin()`) comes from `GET /api/identity/me`. It is true only when the answer has `is_admin: true`, `active: true` and `auth_method: "jwt"`: the backend refuses the app routes to an admin's API key. It is `false` until `/me` has answered and after sign-out. `identity.verified` says whether `/me` has answered for this identity at least once, so "not an admin" and "not known yet" are told apart: `useAdminAccess()` is `pending`, `unavailable` (`identity.failed`: the last try failed and none has answered yet), `admin` or `denied`. This is a deliberate extension of the plain flag: with `isAdmin` alone, an admin who opens `/settings` directly would be sent away before `/me` answers. A later reload that fails keeps the last answer. Every sign-in starts from "not known".

- A failed `/me` never fails a sign-in. It is asked again after 30 s, and when the tab gets focus back or the browser comes back online.
- When another tab signs in as someone else, or on another backend, `/me` is asked at once: the window may stay visible, so no refocus would do it.
- On refocus, an answer older than 5 min is asked again too, so a changed admin flag shows up without a reload.

It is separate from `can()` / `ROLE_ACTIONS`. The role is not loaded from the server yet (everyone is `owner`), and an admin is an identity flag, not a role. The backend checks it again on every app settings request; the flag only decides what the UI shows. The application settings page gates on it (above).

## API layer — `src/lib/api/settings.ts`

| Export | What |
|---|---|
| `useSettingsSchema(scope, enabled?)` | `GET /api/settings/schema?scope=app\|user`. `app` answers 403 for non-admins, so pass `enabled = isAdmin`. |
| `useSettings(scope, namespace)` | The view `{namespace, values, inherited, missing}`. |
| `useUpdateSettings(scope, namespace)` | `PATCH`; the answer replaces the cached view. An app save also invalidates the user views of the namespace, since they inherit from it. |
| `settingsKeys` | The query keys: `["settings", "schema", scope]`, `["settings", scope, namespace]`. |
| `namespacesOf(schema)`, `layoutOf(node)` | The namespaces of a schema, and one namespace's fields and collections. A collection is reduced to its default entry (`x-pincer-default-entry`); one without any entry id to edit is listed in `unsupported`, shown as a notice and warned about in development. A nullable field (`anyOf` with `null`) reads as its other branch. |
| `fieldAt`, `hasEntry`, `isSecretSet`, `toPatch`, `parseNumber` | Reading a view and building a PATCH body. |
| `parseSettingsError(err)` | `{message, fields}` from a 422: the settings shape `{detail: {message, errors: {path: reason}}}` and FastAPI's `{detail: [...]}`. |

The view's rules:
- `values` maps each field to `{value, source}` (`default`, `env`, `app`, `user`); collections nest by entry id, and only entries with something stored are listed.
- `inherited` is nested the same way and holds what each field falls back to when its own value in the view's scope is reset. Its collections also list the default entry before it exists.
- A stored secret reads `{set: true}`. In a PATCH, `""` keeps it and `null` clears it.
- `null` resets a field; `{accounts: {primary: null}}` removes the entry.

The responses are untyped in the contract, so these types are hand-written.

The WhatsApp link has its own module, `src/lib/api/whatsapp.ts`: `useWhatsAppLink(enabled)` polls `GET /api/settings/channels/whatsapp`, whose type comes from the contract. It returns the `link` to show (`linked`, `connecting`, or `unlinked` with the code and when it expires) or the `error`, and decides what a failed poll changes. The poll intervals are in `src/lib/constants.ts`.

**Backend dependency.** `inherited` needs a backend whose settings views send it. Without it the form still works: a field not set in the view's scope shows what it inherits (its value in the view is exactly that). What is lost is the placeholder of a field set in the view's scope (what Reset brings back), and, before a collection entry exists, the server it would inherit: the schema default is shown instead.

## Form renderer — `src/components/settings/`

- `SettingsSections` — every namespace of a scope as an accordion, with the loading, error and empty lines. The page and the panel both use it and pass its texts. With `enabled={false}` it asks for nothing and shows nothing cached; the page passes `useIsAdmin()`.
- `SettingsSection` — one `AccordionItem` per namespace. It loads its view on mount, open or not, so a closed section can show "needs setup" while the backend's `missing` is not empty. The content stays mounted while closed, so typed values survive collapsing it.
- `useSettingsForm` — the form's state on `react-hook-form`: each field's state in the view, marks, what Save would send, the save.
- `SettingsForm` — the view:
  - `boolean` → switch; `integer` / `number` → text input with a numeric keyboard, checked against the schema's kind and bounds before sending; `string` → text; `writeOnly` → password input ("stored", Clear).
  - A field set in the form's scope shows its value, "Set here" and Reset. Any other field shows its inherited value as the placeholder and its source. After Reset it shows what it will fall back to.
  - Clearing a text field set in this scope resets it. "Leave empty" stores an empty value over an inherited one.
  - An inherited switch has "Keep on" / "Keep off" in the user scope: it stores the value shown as the user's own, since there is nothing to toggle.
  - Save sends only real changes: a value typed back to what the field already is, or a switch toggled back, is no change.
  - When the view is fetched again, typed values stay and untouched fields follow the new view. After a save, a field edited again while the request ran keeps what was typed.
  - Removing a collection entry asks first; other fields keep what was typed.
  - Refusals show on their field (and are referenced by its `aria-describedby`); ones that belong to no field show above Save. Reset, Clear and Leave empty name their field for screen readers.

## Labels — `voice-settings`

`src/i18n/locales/{de,en}/voice/settings.json`, keyed by the schema's `x-pincer-key`:

- `namespaces.<scope>.<namespace>.{title,description}`
- `fields.<key>.{label,hint}` (an entry field's key has `*` for the id: `fields.tools.email.accounts.*.username`)
- `collections.<namespace>.<collection>.{title,empty,remove,removeTitle,removeBody}`

A new backend namespace shows up without code changes. Until its labels are added, the schema's `title` and `description` are shown.
