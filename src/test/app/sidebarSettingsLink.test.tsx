/**
 * The application settings link in the platform sidebar: right after
 * Integrations, for admins only, in the session's language, which the
 * sidebar's own Language picker shows and changes.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppSidebar } from '@/components/dashboard/AppSidebar';
import { SidebarProvider } from '@/components/ui/sidebar';
import { useSession } from '@/stores/session';
import { testIdentity } from '@/test/identity';

function renderSidebar() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <SidebarProvider>
          <AppSidebar />
        </SidebarProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  localStorage.removeItem('voice.locale');
  useSession.setState({ locale: 'en', identity: testIdentity({ isAdmin: true }) });
});

describe('Settings in the platform sidebar', () => {
  it.each([
    ['en', 'Integrations', 'Settings'],
    ['de', 'Integrationen', 'Einstellungen'],
  ] as const)('sits right after Integrations for an admin (%s)', (locale, before, name) => {
    useSession.setState({ locale });
    renderSidebar();
    const links = screen.getAllByRole('link').map((l) => l.textContent?.trim());
    expect(links[links.indexOf(before) + 1]).toBe(name);
    expect(screen.getByRole('link', { name })).toHaveAttribute('href', '/settings');
  });

  it.each([
    ['a non-admin', testIdentity()],
    ['an identity whose admin flag is not known yet', testIdentity({ verified: false })],
  ])('is not shown to %s', (_name, identity) => {
    useSession.setState({ identity });
    renderSidebar();
    expect(screen.getByRole('link', { name: 'Integrations' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull();
  });
});

describe('Language picker in the platform sidebar', () => {
  it('shows the session language, and choosing another one changes the links', async () => {
    useSession.setState({ locale: 'de' });
    const user = userEvent.setup();
    renderSidebar();

    await user.click(screen.getByRole('button', { name: /alice/i }));
    const picker = await screen.findByRole('menuitem', { name: /Sprache/ });
    expect(picker).toHaveTextContent('Deutsch');
    picker.focus();
    await user.keyboard('{ArrowRight}');
    expect(await screen.findByRole('menuitemradio', { name: 'Deutsch' })).toBeChecked();
    // Only what the app is translated into.
    expect(screen.getAllByRole('menuitemradio').map((o) => o.textContent)).toEqual(['Deutsch', 'Englisch']);

    screen.getByRole('menuitemradio', { name: 'Englisch' }).focus();
    await user.keyboard('{Enter}');

    await waitFor(() => expect(screen.getByRole('link', { name: 'Integrations' })).toBeInTheDocument());
    expect(useSession.getState().locale).toBe('en');
    expect(localStorage.getItem('voice.locale')).toBe('en');
  });
});
