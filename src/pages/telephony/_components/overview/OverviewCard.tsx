import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** The card frame every Übersicht section uses; the title is the h2. */
export function OverviewCard({
  title,
  badge,
  action,
  children,
  className,
  testId,
}: {
  title: string;
  badge?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  testId?: string;
}) {
  return (
    <section
      data-testid={testId}
      aria-labelledby={testId ? `${testId}-title` : undefined}
      className={cn("rounded-[14px] border border-[var(--line)] bg-[var(--paper)] p-4 sm:p-5", className)}
    >
      <header className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <h2 id={testId ? `${testId}-title` : undefined} className="text-sm font-semibold text-[var(--ink)]">
            {title}
          </h2>
          {badge}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}
