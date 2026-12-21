/**
 * The frame of a platform page: the app sidebar, the phone's menu bar and the
 * page's crumb, title and description above its content. New platform pages
 * use it; Integrations and Tasks still spell the same frame out.
 */
import type { ReactNode } from 'react';
import '@/styles/platform.css';
import { AppSidebar } from '@/components/dashboard/AppSidebar';
import { MobileMenuBar } from '@/components/dashboard/MobileMenuBar';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';

interface PlatformShellProps {
  /** A brand label like `3days.integrations`: not translated. */
  crumb: string;
  title: string;
  description?: string;
  children: ReactNode;
}

export function PlatformShell({ crumb, title, description, children }: PlatformShellProps) {
  return (
    <div className="plat flex min-h-screen flex-col">
      <SidebarProvider>
        <div className="flex w-full flex-1">
          <AppSidebar />
          <SidebarInset className="flex flex-1 flex-col bg-transparent">
            <MobileMenuBar />
            <main className="mx-auto w-full max-w-3xl flex-1 p-6 lg:p-8">
              <div className="mb-8">
                <p className="plat-crumb">{crumb}</p>
                <h1 className="mt-1 text-2xl">{title}</h1>
                {description && <p className="mt-1 text-sm text-[var(--text-4)]">{description}</p>}
              </div>
              {children}
            </main>
          </SidebarInset>
        </div>
      </SidebarProvider>
    </div>
  );
}
