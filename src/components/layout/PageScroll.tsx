import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * The scrolling column of a two-column page. The app's frame does not scroll,
 * so the page does; `className` sets the content's width (`max-w-*`).
 * Not a <main>: the frame is one.
 */
export function PageScroll({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto print:overflow-visible">
      <div className={cn('mx-auto w-full p-6 lg:p-8', className)}>{children}</div>
    </div>
  );
}
