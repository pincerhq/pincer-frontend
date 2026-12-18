# Settings

Pincer's runtime settings have two levels a person can change in the UI:

| Level | Who | Route | UI |
|---|---|---|---|
| Application | Admins, in a signed-in session | `GET`/`PATCH /api/settings/app/{namespace}` | Application settings page |
| User | Each identity, for itself | `GET`/`PATCH /api/me/settings/{namespace}` | User settings slide-over |

A third level, env vars, is set by the operator and only shown as a value's source.

## Admin flag

`useSession().identity.isAdmin` (hook: `useIsAdmin()`) comes from `GET /api/identity/me`. It is true only when the answer has `is_admin: true`, `active: true` and `auth_method: "jwt"`: the backend refuses the app routes to an admin's API key. It is `false` until `/me` has answered and after sign-out.

It is separate from `can()` / `ROLE_ACTIONS`. The role is not loaded from the server yet (everyone is `owner`), and an admin is an identity flag, not a role. The backend checks it again on every app settings request; the flag only decides what the UI shows.

## API layer — `src/lib/api/settings.ts`

| Export | What |
|---|---|
| `useSettingsSchema(scope, enabled?)` | `GET /api/settings/schema?scope=app\|user`. `app` answers 403 for non-admins, so pass `enabled = isAdmin`. |
| `useSettings(scope, namespace)` | The view `{namespace, values, inherited, missing}`. |
| `useUpdateSettings(scope, namespace)` | `PATCH`; the answer replaces the cached view. An app save also invalidates the user views of the namespace, since they inherit from it. |
| `namespacesOf(schema)`, `layoutOf(node)` | The namespaces of a schema, and one namespace's fields and collections. A collection is reduced to its default entry (`x-pincer-default-entry`). |
| `fieldAt`, `hasEntry`, `isSecretSet`, `toPatch`, `parseNumber` | Reading a view and building a PATCH body. |
| `parseSettingsError(err)` | `{message, fields}` from a 422: the settings shape `{detail: {message, errors: {path: reason}}}` and FastAPI's `{detail: [...]}`. |

The view's rules:
- `values` maps each field to `{value, source}` (`default`, `env`, `app`, `user`); collections nest by entry id, and only entries with something stored are listed.
- `inherited` is nested the same way and holds what each field falls back to without the view's own value. Its collections also list the default entry before it exists. A backend that does not send `inherited` still works: a field not set in the view's scope already shows what it inherits.
- A stored secret reads `{set: true}`. In a PATCH, `""` keeps it and `null` clears it.
- `null` resets a field; `{accounts: {primary: null}}` removes the entry.

The responses are untyped in the contract, so these types are hand-written.

## Form renderer — `src/components/settings/`

- `SettingsSection` — one `AccordionItem` per namespace. It loads its view, shows "needs setup" while `missing` is not empty or a collection has no entry, and holds the form.
- `SettingsForm` — the fields drawn from the schema, on `react-hook-form`:
  - `boolean` → switch, `integer` → number input with the schema's bounds (checked before sending), `string` → text, `writeOnly` → password input ("stored", Clear).
  - A field set in the form's scope shows its value, "Set here" and Reset. Any other field shows its inherited value as the placeholder and its source. After Reset it shows what it will fall back to.
  - Save sends only real changes: a value typed back to what the field already is, or a switch toggled back, is no change.
  - When the view is fetched again, typed values stay and untouched fields follow the new view.
  - Removing a collection entry asks first.
  - Refusals show on their field; ones that belong to no field show above Save.

## Labels — `voice-settings`

`src/i18n/locales/{de,en}/voice/settings.json`, keyed by the schema's `x-pincer-key`:

- `namespaces.<scope>.<namespace>.{title,description}`
- `fields.<key>.{label,hint}` (an entry field's key has `*` for the id: `fields.tools.email.accounts.*.username`)
- `collections.<namespace>.<collection>.{title,empty,remove,removeTitle,removeBody}`

A new backend namespace shows up without code changes. Until its labels are added, the schema's `title` and `description` are shown.
