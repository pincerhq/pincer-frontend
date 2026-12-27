/**
 * The phone menu drills down: a main entry with a submenu slides to it, and
 * the arrow at the top left slides back. It opens on the level of the page.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import AppShell from '@/components/layout/AppShell';
import { MobileMenuBar } from '@/components/dashboard/MobileMenuBar';
import { queryClient } from '@/lib/queryClient';
import { useSession } from '@/stores/session';
import { testIdentity } from '@/test/identity';

const originalWidth = window.innerWidth;
const setWidth = (value: number) => Object.defineProperty(window, 'innerWidth', { configurable: true, value });

function Page() {
  return (
    <>
      <MobileMenuBar />
      <p data-testid="path">{useLocation().pathname}</p>
    </>
  );
}

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="*" element={<Page />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

const path = () => screen.getByTestId('path').textContent;
const level = (drawer: HTMLElement) => drawer.querySelector('[data-level]')?.getAttribute('data-level');

async function open(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Open menu' }));
  return screen.findByRole('dialog');
}

beforeEach(() => {
  setWidth(375);
  useSession.setState({ locale: 'en', identity: testIdentity() });
});

afterEach(() => {
  setWidth(originalWidth);
  queryClient.clear();
});

describe('phone menu', () => {
  it('opens on the main menu on a page without a submenu', async () => {
    const user = userEvent.setup();
    renderAt('/tasks');
    const drawer = await open(user);
    expect(level(drawer)).toBe('main');
    expect(within(drawer).getByRole('link', { name: 'Tasks' })).toHaveAttribute('aria-current', 'page');
    expect(within(drawer).queryByRole('button', { name: 'Back to the main menu' })).not.toBeInTheDocument();
  });

  it.each([
    ['/telephony/messages', 'Telephony', 'Messages'],
    ['/telephony/threads/t-1', 'Telephony', 'Calls'],
    ['/company-brain/memory', 'Company', 'Memory'],
  ])('opens on the submenu on %s', async (at, section, entry) => {
    const user = userEvent.setup();
    renderAt(at);
    const drawer = await open(user);
    expect(level(drawer)).toBe('section');
    const nav = within(drawer).getByRole('navigation', { name: section });
    expect(within(nav).getByRole('link', { name: entry })).toHaveAttribute('aria-current', 'page');
    expect(within(drawer).queryByRole('link', { name: 'Dashboard' })).not.toBeInTheDocument();
  });

  it('slides to a submenu without leaving the page, then back to the same entry', async () => {
    const user = userEvent.setup();
    renderAt('/tasks');
    const drawer = await open(user);
    await user.click(within(drawer).getByRole('button', { name: 'Telephony' }));
    expect(level(drawer)).toBe('section');
    expect(path()).toBe('/tasks');
    const back = within(drawer).getByRole('button', { name: 'Back to the main menu' });
    expect(back).toHaveFocus();

    await user.click(back);
    expect(level(drawer)).toBe('main');
    expect(path()).toBe('/tasks');
    expect(within(drawer).getByRole('button', { name: 'Telephony' })).toHaveFocus();
  });

  it('only the arrow is a button in the submenu header, not the name', async () => {
    const user = userEvent.setup();
    renderAt('/telephony');
    const drawer = await open(user);
    const name = within(drawer).getByText('Telephony', { selector: 'p' });
    expect(name.closest('button, a')).toBeNull();
    await user.click(name);
    expect(level(drawer)).toBe('section');
    expect(name.parentElement!.querySelectorAll('button, a')).toHaveLength(1);
  });

  it('opens the chosen submenu entry and closes', async () => {
    const user = userEvent.setup();
    renderAt('/tasks');
    const drawer = await open(user);
    await user.click(within(drawer).getByRole('button', { name: 'Company' }));
    await user.click(within(drawer).getByRole('link', { name: 'Documents' }));
    expect(path()).toBe('/company-brain/documents');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('keeps the account menu on both levels', async () => {
    const user = userEvent.setup();
    renderAt('/telephony');
    const drawer = await open(user);
    expect(within(drawer).getByRole('button', { name: /alice/i })).toBeInTheDocument();
    await user.click(within(drawer).getByRole('button', { name: 'Back to the main menu' }));
    expect(within(drawer).getByRole('button', { name: /alice/i })).toBeInTheDocument();
  });

  it('offers Settings to admins, in Telephony too', async () => {
    useSession.setState({ identity: testIdentity({ isAdmin: true }) });
    const user = userEvent.setup();
    renderAt('/telephony');
    const drawer = await open(user);
    await user.click(within(drawer).getByRole('button', { name: 'Back to the main menu' }));
    expect(within(drawer).getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings');
  });

  it('is labelled in German too', async () => {
    useSession.setState({ locale: 'de' });
    const user = userEvent.setup();
    renderAt('/telephony');
    await user.click(await screen.findByRole('button', { name: 'Menü öffnen' }));
    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByRole('link', { name: 'Übersicht' })).toBeInTheDocument();
    expect(within(drawer).getByRole('button', { name: 'Zurück zum Hauptmenü' })).toBeInTheDocument();
  });
});

describe('phone top bar', () => {
  it('names the open page', async () => {
    renderAt('/telephony/messages');
    expect(await screen.findByText('Messages', { selector: 'p' })).toBeInTheDocument();
  });

  it('shows a mark while a call is live', async () => {
    renderAt('/tasks');
    expect(screen.queryByText('A call needs attention')).not.toBeInTheDocument();
    queryClient.setQueryData(['voice', 'active'], [{ call_sid: 'CA-1' }]);
    expect(await screen.findByText('A call needs attention')).toBeInTheDocument();
  });
});

describe('user menu in the phone menu', () => {
  const userButton = (drawer: HTMLElement) => within(drawer).getByRole('button', { name: /alice/i });

  it('opens inside the drawer; the user button closes it again', async () => {
    const user = userEvent.setup();
    renderAt('/tasks');
    const drawer = await open(user);
    expect(userButton(drawer)).toHaveAttribute('aria-expanded', 'false');

    await user.click(userButton(drawer));
    expect(userButton(drawer)).toHaveAttribute('aria-expanded', 'true');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    const block = within(drawer).getByRole('group', { name: 'Your account' });
    expect(within(block).getAllByRole('button').map((b) => b.textContent)).toEqual(['Profile', 'My settings', 'Sign out']);
    expect(within(block).getAllByRole('radio').map((r) => r.closest('label')?.textContent)).toEqual([
      'English', 'German', 'System', 'Light', 'Dark',
    ]);

    expect(within(block).getByRole('button', { name: 'Profile' })).toHaveFocus();

    await user.click(userButton(drawer));
    expect(userButton(drawer)).toHaveAttribute('aria-expanded', 'false');
    expect(userButton(drawer)).toHaveFocus();
  });

  it('Escape and a tap on the menu behind close the block, not the drawer', async () => {
    const user = userEvent.setup();
    renderAt('/tasks');
    const drawer = await open(user);
    await user.click(userButton(drawer));
    await user.keyboard('{Escape}');
    expect(userButton(drawer)).toHaveAttribute('aria-expanded', 'false');
    expect(drawer).toBeInTheDocument();

    await user.click(userButton(drawer));
    await user.click(drawer.querySelector('[data-account-backdrop]')!);
    expect(userButton(drawer)).toHaveAttribute('aria-expanded', 'false');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('switches the language in place and opens the profile', async () => {
    const user = userEvent.setup();
    renderAt('/tasks');
    const drawer = await open(user);
    await user.click(userButton(drawer));
    await user.click(within(drawer).getByRole('radio', { name: 'German' }));
    expect(useSession.getState().locale).toBe('de');
    expect(within(drawer).getByRole('radio', { name: 'Deutsch' })).toBeChecked();
    await user.click(within(drawer).getByRole('button', { name: 'Profil' }));
    expect(await screen.findByRole('dialog', { name: 'Profil' })).toBeInTheDocument();
  });
});
