/** The two panes of a call's window, live or past: side by side, on a phone one at a time. */
export type CallPane = 'transcript' | 'details';

export const CALL_PANES: ReadonlyArray<{ id: CallPane; label: string }> = [
  { id: 'transcript', label: 'Transcript' },
  { id: 'details', label: 'Details' },
];
