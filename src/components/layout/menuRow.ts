import { cn } from '@/lib/utils';

/** An entry of the phone's main menu or of a submenu: one look, open page or not. */
export const menuRow = (active: boolean, className?: string) =>
  cn(
    'flex min-h-11 items-center gap-3 rounded-[10px] px-3 py-2 text-sm transition-colors',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--brand)]',
    active
      ? 'bg-[color:color-mix(in_srgb,var(--ink)_7%,transparent)] font-semibold text-[var(--ink)]'
      : 'text-[var(--text-2)] hover:bg-[color:color-mix(in_srgb,var(--ink)_4%,transparent)]',
    className,
  );
