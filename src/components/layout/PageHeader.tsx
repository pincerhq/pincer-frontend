import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * The top of every page: where it belongs, its name (the page's only h1), a
 * line about it, and its actions. Actions that do not fit beside the title
 * wrap below it.
 *
 * `band` is the full-width strip above a scrolling page (sections with a
 * submenu); without it the header is part of the page's own column.
 */
export function PageHeader({
  crumb,
  title,
  badge,
  description,
  actions,
  band = false,
  className,
}: {
  /** A brand label like `3days.telephony` (not translated), or a link back. */
  crumb: ReactNode;
  title: ReactNode;
  /** Beside the title: a count or a state. Not part of the heading. */
  badge?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  band?: boolean;
  className?: string;
}) {
  return (
    <header
      className={cn(
        'flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-3',
        band ? 'border-b border-[var(--line-soft)] px-4 pb-4 pt-5 md:px-6' : 'mb-8',
        className,
      )}
    >
      <div className="min-w-0 max-w-full">
        <div className="plat-crumb" style={{ color: 'var(--text-4)' }}>
          {crumb}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="min-w-0 max-w-full break-words text-2xl text-[var(--ink)]">{title}</h1>
          {badge}
        </div>
        {description && <div className="mt-1 text-[13px] text-[var(--text-4)]">{description}</div>}
      </div>
      {actions && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
