/**
 * The frame around the signed-in pages is one instance: the main menu stays
 * mounted from page to page, so its state survives navigation, and a reload
 * brings the user's choice back.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AppShell from '@/components/layout/AppShell';
import { MobileMenuBar } from '@/components/dashboard/MobileMenuBar';
import { useSession } from '@/stores/session';
import { testIdentity } from '@/test/identity';

const originalWidth = window.innerWidth;
const setWidth = (value: number) => Object.defineProperty(window, 'innerWidth', { configurable: true, value });

function renderShell(path = '/dashboard') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/dashboard" element={<><MobileMenuBar /><h1>Dashboard page</h1></>} />
          <Route path="/tasks" element={<><MobileMenuBar /><h1>Tasks page</h1></>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

const collapse = () => screen.queryByRole('button', { name: 'Collapse main menu' });
const expand = () => screen.queryByRole('button', { name: 'Expand main menu' });

beforeEach(() => {
  localStorage.removeItem('sidebar.collapsed');
  useSession.setState({ locale: 'en', identity: testIdentity() });
});

afterEach(() => setWidth(originalWidth));

describe('main menu on a wide window', () => {
  beforeEach(() => setWidth(1280));

  it('starts expanded and collapses from the keyboard', async () => {
    const user = userEvent.setup();
    renderShell();
    collapse()!.focus();
    await user.keyboard('{Enter}');
    expect(expand()).toHaveAttribute('aria-expanded', 'false');
    expect(expand()).toHaveFocus();
  });

  it('stays collapsed on the next page and after a reload', async () => {
    const user = userEvent.setup();
    renderShell();
    await user.click(collapse()!);
    await user.click(screen.getByRole('link', { name: 'Tasks' }));
    expect(screen.getByRole('heading', { name: 'Tasks page' })).toBeInTheDocument();
    expect(expand()).toBeInTheDocument();

    cleanup();
    renderShell();
    expect(expand()).toBeInTheDocument();
    await user.click(expand()!);
    cleanup();
    renderShell();
    expect(collapse()).toBeInTheDocument();
  });
});

describe('main menu between phone width and lg', () => {
  beforeEach(() => setWidth(800));

  it('starts as icons, and expanding it is not remembered', async () => {
    const user = userEvent.setup();
    renderShell();
    await user.click(expand()!);
    expect(collapse()).toBeInTheDocument();
    expect(localStorage.getItem('sidebar.collapsed')).toBeNull();
    cleanup();
    renderShell();
    expect(expand()).toBeInTheDocument();
  });
});

describe('main menu on a phone', () => {
  beforeEach(() => setWidth(375));

  const openDrawer = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await screen.findByRole('button', { name: 'Open menu' }));
    return screen.findByRole('dialog');
  };

  it('closes after a page is chosen, also the one already open', async () => {
    const user = userEvent.setup();
    renderShell();
    await user.click(within(await openDrawer(user)).getByRole('link', { name: 'Tasks' }));
    expect(await screen.findByRole('heading', { name: 'Tasks page' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await user.click(within(await openDrawer(user)).getByRole('link', { name: 'Tasks' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('shows the full menu even when the desktop menu was left collapsed', async () => {
    localStorage.setItem('sidebar.collapsed', '1');
    const user = userEvent.setup();
    renderShell();
    const drawer = await openDrawer(user);
    expect(within(drawer).getByText('3Days.ai')).toBeInTheDocument();
    await user.click(within(drawer).getByRole('button', { name: 'Close menu' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
