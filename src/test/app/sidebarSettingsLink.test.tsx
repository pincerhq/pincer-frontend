/**
 * The application settings link in the platform sidebar: right after
 * Integrations, for admins only, in the session's language.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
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
