import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

/**
 * What a section page shows below its `PageHeader`: it scrolls, and its
 * content has the same margins and greatest width on every page. Pages that
 * are columns of their own (Messages, Memory) or need every pixel for a wide
 * table (the operations view) lay themselves out.
 */
export function PageBody({
  scrollsWithHeader = false,
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement> & {
  /** On a phone the page around it scrolls, header included (a tall header). */
  scrollsWithHeader?: boolean;
}) {
  return (
    <div
      className={scrollsWithHeader ? 'p-4 md:flex-1 md:overflow-y-auto md:p-6' : 'flex-1 overflow-y-auto p-4 md:p-6'}
      {...rest}
    >
      <div className={cn('max-w-6xl', className)}>{children}</div>
    </div>
  );
}
