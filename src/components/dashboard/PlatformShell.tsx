/**
 * The frame of a platform page: the app sidebar, the phone's menu bar and the
 * page's crumb, title and description above its content. Tasks, Integrations
 * and the application settings use it; Dashboard, Chat and Company have
 * layouts of their own.
 */
import type { ReactNode } from 'react';
import '@/styles/platform.css';
import { AppSidebar } from '@/components/dashboard/AppSidebar';
import { MobileMenuBar } from '@/components/dashboard/MobileMenuBar';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';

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
    <div className="plat flex min-h-screen flex-col">
      <SidebarProvider>
        <div className="flex w-full flex-1">
          <AppSidebar />
          <SidebarInset className="flex flex-1 flex-col bg-transparent">
            <MobileMenuBar />
            {/* Not a <main>: SidebarInset is one. */}
            <div className={cn('mx-auto w-full flex-1 p-6 lg:p-8', contentClassName)}>
              <div className="mb-8 flex items-start justify-between gap-4">
                <div>
                  <p className="plat-crumb">{crumb}</p>
                  <h1 className="mt-1 text-2xl">{title}</h1>
                  {description && <p className="mt-1 text-sm text-[var(--text-4)]">{description}</p>}
                </div>
                {actions}
              </div>
              {children}
            </div>
          </SidebarInset>
        </div>
      </SidebarProvider>
    </div>
  );
}
