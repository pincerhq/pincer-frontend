/**
 * The chat History column: its own column beside the app sidebar, grouped by
 * date, with a date filter and a phone-width slide-over.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { ChatHistoryColumn, type ChatHistoryItem } from '@/components/chat/ChatHistoryColumn';
import { useSession } from '@/stores/session';

const NOW = new Date(2026, 11, 22, 9, 30);

const item = (id: string, timestamp: Date): ChatHistoryItem => ({
  id,
  title: `${id} chat`,
  lastMessage: '',
  timestamp,
  messageCount: 2,
});

const CHATS = [
  item('today', new Date(2026, 11, 22, 8, 0)),
  item('yesterday', new Date(2026, 11, 21, 18, 0)),
  item('week', new Date(2026, 11, 18, 12, 0)),
  item('november', new Date(2026, 10, 30, 12, 0)),
  item('october', new Date(2026, 9, 2, 12, 0)),
];
const SAVED = [item('pincer:saved', new Date(2026, 11, 3, 12, 0))];

function Harness(props: { chats?: ChatHistoryItem[]; onSelect?: (id: string) => void; current?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>open history</button>
      <ChatHistoryColumn
        chatHistory={props.chats ?? CHATS}
        pincerHistory={SAVED}
        currentChatId={props.current ?? 'live'}
        liveChatId="live"
        onSelectChat={props.onSelect ?? (() => {})}
        onNewChat={() => {}}
        mobileOpen={open}
        onMobileOpenChange={setOpen}
      />
    </>
  );
}

const column = () => within(screen.getByRole('complementary', { name: 'Chat history' }));
const sectionTitles = (scope: ReturnType<typeof within>, name: string) =>
  within(scope.getByRole('region', { name })).getAllByRole('button').map(b => b.textContent);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  useSession.setState({ locale: 'en' });
});

const desktopWidth = window.innerWidth;
const setWidth = (value: number) => Object.defineProperty(window, 'innerWidth', { configurable: true, value });

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  setWidth(desktopWidth);
});

/** Open the filter and pick `mode`; resolves to the calendar grid for a mode that shows one. */
async function openFilter(user: ReturnType<typeof userEvent.setup>, mode: string) {
  await user.click(column().getByRole('button', { name: 'Filter by date' }));
  await user.click(await screen.findByRole('button', { name: mode }));
}
const grid = async () => within(await screen.findByRole('grid'));

describe('chat history column', () => {
  it('pins Current Chat first and groups the rest by date', () => {
    render(<Harness />);
    const buttons = column().getAllByRole('button').map(b => b.textContent);
    expect(buttons.indexOf('Current Chat')).toBeLessThan(buttons.indexOf('today chat'));
    expect(sectionTitles(column(), 'Today')).toEqual(['today chat']);
    expect(sectionTitles(column(), 'Yesterday')).toEqual(['yesterday chat']);
    expect(sectionTitles(column(), 'Last week')).toEqual(['week chat']);
    expect(sectionTitles(column(), 'Earlier')).toEqual(['november chat', 'october chat']);
    expect(sectionTitles(column(), 'Saved in Pincer')).toEqual(['pincer:saved chat']);
  });

  it('leaves out groups with no chats', () => {
    render(<Harness chats={[CHATS[4]]} />);
    expect(column().queryByRole('region', { name: 'Today' })).toBeNull();
    expect(column().queryByRole('region', { name: 'Yesterday' })).toBeNull();
    expect(column().queryByRole('region', { name: 'Last week' })).toBeNull();
    expect(sectionTitles(column(), 'Earlier')).toEqual(['october chat']);
  });

  it('opens the live chat from Current Chat by its own id', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<Harness onSelect={onSelect} current="week" />);
    await user.click(column().getByRole('button', { name: 'Current Chat' }));
    expect(onSelect).toHaveBeenCalledWith('live');
  });

  it('marks the open chat', () => {
    render(<Harness current="week" />);
    expect(column().getByRole('button', { name: 'week chat' })).toHaveAttribute('aria-current', 'true');
    expect(column().getByRole('button', { name: 'Current Chat' })).not.toHaveAttribute('aria-current');
  });

  it('filters to last week and clears again, keeping Current Chat', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(column().getByRole('button', { name: 'Filter by date' }));
    await user.click(await screen.findByRole('button', { name: 'Last week' }));

    expect(column().queryByText('november chat')).toBeNull();
    expect(column().queryByText('pincer:saved chat')).toBeNull();
    expect(column().getByText('week chat')).toBeInTheDocument();
    expect(column().getByRole('button', { name: 'Current Chat' })).toBeInTheDocument();
    expect(column().getByRole('button', { name: 'Filter by date' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(column().getByRole('button', { name: 'Remove filter: Last week' }));
    expect(column().getByText('october chat')).toBeInTheDocument();
  });

  it('filters to last month, which reaches the saved exchanges too', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(column().getByRole('button', { name: 'Filter by date' }));
    await user.click(await screen.findByRole('button', { name: 'Last month' }));
    expect(column().getByText('november chat')).toBeInTheDocument();
    expect(column().getByText('pincer:saved chat')).toBeInTheDocument();
    expect(column().queryByText('october chat')).toBeNull();
  });

  it('filters to one day picked in the calendar, and says when nothing matches', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(column().getByRole('button', { name: 'Filter by date' }));
    await user.click(await screen.findByRole('button', { name: 'Exact date' }));
    const grid = await screen.findByRole('grid');
    await user.click(within(grid).getByRole('gridcell', { name: '20' }));

    await waitFor(() => expect(column().getByText('No chats in this period')).toBeInTheDocument());
    expect(column().getByRole('button', { name: /^Remove filter: / })).toBeInTheDocument();
  });

  it('filters to a period picked in the calendar', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(column().getByRole('button', { name: 'Filter by date' }));
    await user.click(await screen.findByRole('button', { name: 'Period' }));
    const grid = await screen.findByRole('grid');
    await user.click(within(grid).getByRole('gridcell', { name: '18' }));
    await user.click(within(grid).getByRole('gridcell', { name: '21' }));

    await waitFor(() => expect(column().queryByText('today chat')).toBeNull());
    expect(column().getByText('yesterday chat')).toBeInTheDocument();
    expect(column().getByText('week chat')).toBeInTheDocument();
  });

  it('starts a new period when one is already active, and applies it only once both ends are picked', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await openFilter(user, 'Period');
    await user.click((await grid()).getByRole('gridcell', { name: '18' }));
    await user.click((await grid()).getByRole('gridcell', { name: '21' }));
    await waitFor(() => expect(screen.queryByRole('grid')).toBeNull());

    // Reopened, it shows the active period; the first click starts a new one and keeps the picker open.
    await user.click(column().getByRole('button', { name: 'Filter by date' }));
    await user.click((await grid()).getByRole('gridcell', { name: '5' }));
    expect(screen.getByRole('grid')).toBeInTheDocument();
    expect(column().getByText('week chat')).toBeInTheDocument();
    await user.click((await grid()).getByRole('gridcell', { name: '7' }));

    await waitFor(() => expect(column().getByText('No chats in this period')).toBeInTheDocument());
    expect(screen.queryByRole('grid')).toBeNull();
  });

  it('applies the active day again when it is clicked again', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await openFilter(user, 'Exact date');
    await user.click((await grid()).getByRole('gridcell', { name: '18' }));
    await waitFor(() => expect(column().getByText('week chat')).toBeInTheDocument());

    await user.click(column().getByRole('button', { name: 'Filter by date' }));
    await user.click((await grid()).getByRole('gridcell', { name: '18' }));
    await waitFor(() => expect(screen.queryByRole('grid')).toBeNull());
    expect(column().getByText('week chat')).toBeInTheDocument();
    expect(column().queryByText('today chat')).toBeNull();
  });

  it('moves today\'s chats to Yesterday at midnight', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(new Date(2026, 11, 22, 23, 59));
    render(<Harness chats={[CHATS[0]]} />);
    expect(sectionTitles(column(), 'Today')).toEqual(['today chat']);

    act(() => {
      vi.advanceTimersByTime(2 * 60_000);
    });
    expect(column().queryByRole('region', { name: 'Today' })).toBeNull();
    expect(sectionTitles(column(), 'Yesterday')).toEqual(['today chat']);
  });

  it('closes the slide-over once the window is wider than a phone, and keeps it closed when narrowed again', async () => {
    setWidth(375);
    const listeners: (() => void)[] = [];
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({
          matches: false,
          media: query,
          addEventListener: (_: string, cb: () => void) => listeners.push(cb),
          removeEventListener: () => {},
        }) as unknown as MediaQueryList,
    );
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'open history' }));
    expect(await screen.findByRole('dialog', { name: 'Chat history' })).toBeInTheDocument();

    setWidth(1024);
    act(() => listeners.forEach((cb) => cb()));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    // Narrowed back, it stays closed until History is opened again.
    setWidth(375);
    act(() => listeners.forEach((cb) => cb()));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('offers the same list in a slide-over that closes once a chat is picked', async () => {
    setWidth(375);
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<Harness onSelect={onSelect} />);
    await user.click(screen.getByRole('button', { name: 'open history' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Chat history' }));
    await user.click(sheet.getByRole('button', { name: 'yesterday chat' }));
    expect(onSelect).toHaveBeenCalledWith('yesterday');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
