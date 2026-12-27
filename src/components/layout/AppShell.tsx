/**
 * The frame every signed-in page shares: the main menu on the left, the page
 * in the rest. It is a layout route (App.tsx), so moving between pages swaps
 * the page only; the menu stays mounted and keeps its state.
 *
 * The frame is exactly as high as the window and does not scroll. Each page
 * scrolls its own column, which keeps bars and submenu columns in place.
 */
import { Suspense, useEffect, type ReactNode } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import '@/styles/platform.css';
import { AppSidebar } from '@/components/dashboard/AppSidebar';
import { SidebarInset, SidebarProvider, useSidebar } from '@/components/ui/sidebar';
import { useSidebarOpen } from '@/hooks/use-sidebar-open';
import { queryClient } from '@/lib/queryClient';

/** The menu outlives the page now, so its phone drawer has to be closed after a choice. */
function CloseDrawerOnNavigation() {
  const { key } = useLocation();
  const { setOpenMobile } = useSidebar();
  useEffect(() => setOpenMobile(false), [key, setOpenMobile]);
  return null;
}

/** The frame around any page. Tests mount single pages in it. */
export function AppFrame({ children }: { children: ReactNode }) {
  const [open, setOpen] = useSidebarOpen();
  return (
    <QueryClientProvider client={queryClient}>
      <SidebarProvider
        open={open}
        onOpenChange={setOpen}
        className="plat h-dvh min-h-0 overflow-hidden print:h-auto print:overflow-visible"
      >
        <CloseDrawerOnNavigation />
        <AppSidebar />
        <SidebarInset className="min-h-0 min-w-0 overflow-hidden bg-transparent print:overflow-visible">
          {children}
        </SidebarInset>
      </SidebarProvider>
    </QueryClientProvider>
  );
}

export default function AppShell() {
  return (
    <AppFrame>
      {/* Inside the frame: while a page's code loads, the menu stays. */}
      <Suspense fallback={null}>
        <Outlet />
      </Suspense>
    </AppFrame>
  );
}
