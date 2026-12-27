/**
 * A platform page inside the app's frame (`components/layout/AppShell`): the
 * phone's menu bar, then the page's crumb, title and description above its
 * content. Tasks, Integrations and the application settings use it;
 * Dashboard, Chat and Company have layouts of their own.
 */
import type { ReactNode } from 'react';
import { MobileMenuBar } from '@/components/dashboard/MobileMenuBar';
import { PageScroll } from '@/components/layout/PageScroll';

interface PlatformShellProps {
  /** A brand label like `3days.integrations`: not translated. */
  crumb: string;
  title: string;
  description?: string;
  /** Classes of the content column: its `max-w-*`, and padding where a page differs. */
  contentClassName: string;
  /** Right of the title, e.g. a refresh button. */
  actions?: ReactNode;
  children: ReactNode;
}

export function PlatformShell({ crumb, title, description, contentClassName, actions, children }: PlatformShellProps) {
  return (
    <>
      <MobileMenuBar />
      <PageScroll className={contentClassName}>
        <div className="mb-8 flex items-start justify-between gap-4">
          <div>
            <p className="plat-crumb">{crumb}</p>
            <h1 className="mt-1 text-2xl">{title}</h1>
            {description && <p className="mt-1 text-sm text-[var(--text-4)]">{description}</p>}
          </div>
          {actions}
        </div>
        {children}
      </PageScroll>
    </>
  );
}
