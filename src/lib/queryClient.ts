import { QueryClient } from '@tanstack/react-query';

/**
 * One QueryClient for every page that talks to the Pincer backend
 * (Dashboard, Telephony/Voice). Shared so their caches agree — the voice
 * status polled on /telephony is the same object a dashboard widget reads.
 * Mounted by the signed-in frame (`components/layout/AppShell`) rather than in
 * App.tsx: the sign-in screens never query and shouldn't pay for the provider.
 */
export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 2_000 } },
});
