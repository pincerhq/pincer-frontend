/**
 * A calendar chunk that fails to load (offline, or gone after a deploy) stays
 * inside the date filter: the chat page keeps rendering and "Try again" loads it.
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HistoryDateFilter } from '@/components/chat/HistoryDateFilter';
import { useSession } from '@/stores/session';

const load = vi.hoisted(() => ({ fail: true }));

vi.mock('@/components/ui/calendar', async (importOriginal) => {
  if (load.fail) {
    load.fail = false;
    throw new Error('Failed to fetch dynamically imported module');
  }
  return importOriginal();
});

describe('history date filter: calendar load', () => {
  it('shows a retry in the popover instead of unmounting the page', async () => {
    useSession.setState({ locale: 'en' });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const user = userEvent.setup();
    render(
      <>
        <p>composer</p>
        <HistoryDateFilter value={null} onChange={() => {}} now={new Date(2026, 11, 22, 9, 30)} />
      </>,
    );

    await user.click(screen.getByRole('button', { name: 'Filter by date' }));
    await user.click(await screen.findByRole('button', { name: 'Exact date' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the calendar.');
    expect(screen.getByText('composer')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('grid')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
