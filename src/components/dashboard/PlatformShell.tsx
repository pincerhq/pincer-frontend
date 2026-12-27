/**
 * A platform page inside the app's frame (`components/layout/AppShell`): the
 * phone's menu bar, then the page's crumb, title and description above its
 * content. Tasks, Integrations and the application settings use it;
 * Dashboard, Chat and Company have layouts of their own.
 */
import type { ReactNode } from 'react';
import { MobileMenuBar } from '@/components/dashboard/MobileMenuBar';
import { PageHeader } from '@/components/layout/PageHeader';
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
        <PageHeader crumb={crumb} title={title} description={description} actions={actions} />
        {children}
      </PageScroll>
    </>
  );
}
