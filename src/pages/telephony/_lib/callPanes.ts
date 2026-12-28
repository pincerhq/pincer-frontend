import { useVoiceT } from '@/i18n/voice';

/** The two panes of a call's window, live or past: side by side, on a phone one at a time. */
export type CallPane = 'transcript' | 'details';

/** What `PaneSwitch` needs to switch between them. */
export function useCallPanes(): { label: string; panes: { id: CallPane; label: string }[] } {
  const t = useVoiceT('voice-calls');
  return {
    label: t('panes.call'),
    panes: [
      { id: 'transcript', label: t('panes.transcript') },
      { id: 'details', label: t('panes.details') },
    ],
  };
}
