/**
 * Call reports used to link to /voice/threads/:id, which was never a page here.
 * Those messages cannot be edited, so the old path redirects to the thread.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import App from '@/App';

describe('old thread links from call reports', () => {
  afterEach(() => window.history.pushState({}, '', '/'));

  it('sends /voice/threads/:id to the thread page', async () => {
    const id = '01a221f0-00cd-73ed-bd48-63cbe748b417';
    window.history.pushState({}, '', `/voice/threads/${id}`);
    render(<App />);
    // Signed out, the thread page itself goes on to the owner login, keeping the thread as the return target.
    await waitFor(() => expect(window.location.pathname).toBe('/telephony/login'));
    expect(new URLSearchParams(window.location.search).get('returnTo')).toBe(`/telephony/threads/${id}`);
  });
});
