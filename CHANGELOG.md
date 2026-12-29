# Changelog — 3days.ai owner app

The owner-facing version of this file is the "Was ist neu" page in the app (`src/content/changelog.ts`).

## Unreleased

- Application settings: a WhatsApp block above the email settings links the account Pincer uses. It shows the QR code to scan and follows the scan until the account is connected.
- Lists shown as cards (calls, company documents; on phones the operations view) can be sorted, and a call's card shows its appointment and "needs you" marks.
- On phones the live transcript goes on following the call after a look at the details; the call form's button stays in view beside the contact list, and an answer from the server that belongs to the form brings the form back; the operations view counts its active filters.
- The content of Telephony and Company Brain pages has one greatest width. Messages, Memory and the operations view keep using the whole page.
- On phones the user menu is part of the menu drawer: a tap on the user button at the bottom grows its block upwards over the main menu, as wide as the drawer, with every account action in it; another tap closes it. On wider windows it stays a pop-up.
- With the main menu collapsed, the user button is a full circle again, and its hover and focus marks follow that shape.
- The user menu lists English before German and starts the themes with System, the default. "My settings" is its last item before logout.
- Telephony, Company Brain, Tasks and Integrations pages share one header: same title size, margins and place for actions. Page titles are the menu's own labels, so they follow the chosen language and always match the entry that was clicked; the line below them is translated too.
- A call's page has its name, facts and actions in that header instead of a card of its own.
- Company Brain's Memory page puts its keys above the editor below 1280 px; on a phone the editor had been about 100 px wide.
- Telephony on phones: an opened message replaces the list, with an arrow back. The call windows, the call form and the assign and merge windows fill the screen; transcript and details take turns, and an approval a caller is waiting for stays above both. The operations view and its threads show cards instead of wide tables, and tapping a call opens its transcript. The call list keeps period and search in view and puts the other filters in a sheet that counts them.
- Touch targets of 44 px and the 16 px page margin now apply up to 767 px, where the phone layout ends. Fields no longer make iPhones zoom in.
- Lists with a card layout (calls, company documents) use it up to 1279 px, where a table beside two menus was cut off. The overview's cards stand below one another up to the same width, and their labels are no longer cut off.
- "Open call" in a message opens that call; it led to the overview. With "Unread only" on, a message no longer closes itself once it counts as read.
- Telephony, Company Brain and the chat's history share one submenu column beside the main menu. Only the main menu collapses; Telephony's own collapse button and second user menu are gone.
- On phones every page has the same menu button. The menu drills down: an entry with a submenu slides to it, and the arrow at the top left slides back to the main menu. On a Telephony or Company Brain page it opens on that submenu. This replaces Telephony's bottom tabs and "More" sheet, and gives Company Brain pages the full width of the screen. A mark on the button shows that a call is live or waits for approval.
- The main menu stays in place while pages change, and stays collapsed or expanded across pages and reloads. A button at its top collapses it, also from the keyboard; clicking the logo no longer does. On windows narrower than 1024 px it starts as icons, so the page keeps its room.
- Chat history is a column of its own beside the left menu, like the Company Brain column, and stays when the menu is collapsed. It runs the full window height, shows its scrollbar whenever there are more chats than fit, and groups chats under Today, Yesterday, Last week and Earlier, with Current Chat pinned on top. A calendar icon filters it to last week, last month, one day or a period. At phone width it opens from the top bar as a slide-over.
- "My settings" in every user menu: a slide-over where each identity sets up its own mailbox for the email tools. The company mail server shows as inherited until the user sets their own; the password is write-only; the section shows "needs setup" until the mailbox is complete.
- Settings, for admins only, right after Integrations: the application settings at `/settings` — the instance's system mail sender and the company mail server every mailbox inherits, with the temporary system-mailbox switch. Each field shows its source and env vars; Reset returns it to the env or default value. Others do not see the link and are sent from `/settings` to the dashboard.
- "Allow insecure connection" for IMAP and SMTP, on the application settings page and in "My settings": off by default, with a hint that it is not recommended. In "My settings", an inherited switch has "Keep on" / "Keep off", which saves the value shown as the user's own.
- The platform sidebar's links follow the chosen language, like the telephony app's links to the same pages. Its Language picker now sets that language, and offers the two the app is translated into: German and English.

## 1.0.0 — 2026-09-07 (GA v2 frontend gate, FE10)

- Every owner surface real or hidden behind a capability flag; `count-mocks` = 0 in the voice app; the "Noch nicht" matrix lists what waits for the backend (`src/content/not-yet.ts`).
- Team & Rollen (C3), Branchenvorlagen (as drafts), Website-Widget 1.0.0 (`packages/widget`, ≤ 40 KB gz, size gate in CI).
- Route-level code splitting for every view; bundle budget script (`npm run check:bundle`).
- New e2e gates: GA scenario, mobile, privacy-network, roles, network flake, error boundary; axe on every route.
- Rollback: the previous static build stays deployable (`dist/` is immutable per version; the widget is pinnable as `w.<version>.js`).
