/**
 * Call reports used to link to /voice/threads/:id, which was never a page here.
 * Those messages cannot be edited, so the old path redirects to the thread.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { clearAuth, setAuth } from '@/lib/pincerClient';
import { queryClient } from '@/lib/queryClient';
import { useSession } from '@/stores/session';
import App from '@/App';

const ID = '01a221f0-00cd-73ed-bd48-63cbe748b417';
const OLD_LINK = `/voice/threads/${ID}`;

const open = (url: string) => {
  window.history.pushState({}, '', url);
  render(<App />);
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** `GET /api/voice/threads/{id}` as the backend answers it, with one ended call. */
const threadWith = (failureCode: string, outcome = '') => ({
  thread_id: ID,
  subject: 'Order status',
  status: 'open',
  origin: 'user_task',
  primary_number: '+4930111222',
  contact_name: 'Anna Weber',
  language: 'en',
  rolling_summary: '',
  open_commitments: [],
  created_at: '2026-12-02T10:00:00Z',
  updated_at: '2026-12-02T10:00:20Z',
  call_count: 1,
  calls: [
    {
      call_sid: 'CA1',
      thread_attach_kind: 'origin',
      direction: 'outbound',
      started_at: '2026-12-02T10:00:00Z',
      ended_at: '2026-12-02T10:00:20Z',
      outcome,
      task_result: '',
      failure_code: failureCode,
      purged: false,
      sentiment: null,
    },
  ],
});

beforeEach(() => {
  clearAuth();
  queryClient.clear();
  useSession.getState().refresh();
});

afterEach(() => {
  vi.unstubAllGlobals();
  clearAuth();
  queryClient.clear();
  useSession.getState().refresh();
  window.history.pushState({}, '', '/');
});

describe('old thread links from call reports', () => {
  it('sends a signed-out visitor to the login, with the thread as the return target', async () => {
    open(`${OLD_LINK}?from=report`);
    await waitFor(() => expect(window.location.pathname).toBe('/telephony/login'));
    expect(new URLSearchParams(window.location.search).get('returnTo')).toBe(`/telephony/threads/${ID}?from=report`);
  });

  it.each([
    ['busy', '', 'busy'],
    ['no_answer', '', 'no answer'],
    ['canceled', '', 'canceled'],
    ['call_setup', '', 'call setup'],
    ['none', 'completed', 'completed'],
  ])('opens the thread signed in, with how the call ended (%s)', async (failureCode, outcome, chip) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL) =>
        new URL(String(url)).pathname === `/api/voice/threads/${ID}`
          ? json(threadWith(failureCode, outcome))
          : json({ detail: 'Not found' }, 404),
      ),
    );
    setAuth({ apiUrl: 'http://api.test', token: 'access-1', refreshToken: 'refresh-1', expiresAt: Date.now() + 1800_000, userId: 'alice' });
    useSession.getState().refresh();

    open(`${OLD_LINK}?from=report#calls`);

    expect(await screen.findByText('Order status', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText(chip)).toBeInTheDocument();
    expect(window.location.pathname + window.location.search + window.location.hash).toBe(
      `/telephony/threads/${ID}?from=report#calls`,
    );
  });
});
