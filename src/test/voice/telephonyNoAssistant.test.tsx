/**
 * Telephony's "Assistant" entry only re-mounted the regular Chat page at
 * /telephony/assistant — a duplicate of the sidebar's Chat that read as a
 * no-op from inside Telephony. It is gone from the submenu, and old
 * links to it land on /chat.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { useSession } from '@/stores/session';
import { NAV_GROUPS } from '@/pages/telephony/_components/sidebar/telephonyNav';
import { ROUTES, TELEPHONY_STATIC_PATHS } from '@/pages/telephony/_lib/routes';
import App from '@/App';

const allItems = () => NAV_GROUPS.flatMap((g) => g.items);

describe('no telephony Assistant entry', () => {
  beforeEach(() => {
    useSession.getState().setLocale('en');
  });

  it('is not in the telephony nav model', () => {
    expect(allItems().map((i) => i.key)).not.toContain('assistant');
    expect(allItems().map((i) => i.path)).not.toContain('/telephony/assistant');
  });

  it('is not a telephony route any more', () => {
    expect(Object.keys(ROUTES)).not.toContain('ASSISTANT');
    expect(TELEPHONY_STATIC_PATHS).not.toContain('/telephony/assistant');
  });

  it('sends old /telephony/assistant links to /chat', async () => {
    window.history.pushState({}, '', '/telephony/assistant');
    render(<App />);
    // Signed out, /chat itself goes on to the platform login, keeping /chat as the return target.
    await waitFor(() => expect(window.location.pathname).toBe('/login'));
    expect(new URLSearchParams(window.location.search).get('returnTo')).toBe('/chat');
  });
});
