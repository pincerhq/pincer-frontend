/**
 * The History column's button styles, shared by its rows and its date filter,
 * so a highlighted row and an active filter read the same.
 */
import { cn } from '@/lib/utils';

/** The keyboard focus ring, as in the Company Brain column (docs/app/components.md). */
export const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)]/25';

/** A button that is either the chosen one (the open chat, the active filter) or not. */
export function toggleTone(active: boolean): string {
  return cn(
    'transition-colors',
    FOCUS_RING,
    active
      ? 'bg-[color:color-mix(in_srgb,var(--ink)_7%,transparent)] font-semibold text-[color:var(--ink)]'
      : 'text-[color:var(--text-2)] hover:bg-[color:color-mix(in_srgb,var(--ink)_4%,transparent)] hover:text-[color:var(--ink)]',
  );
}

/** A small icon button in the column's header. */
export function iconButton(active = false): string {
  return cn(
    'flex h-6 w-6 items-center justify-center rounded',
    toggleTone(active),
    !active && 'text-[color:var(--text-4)]',
  );
}
