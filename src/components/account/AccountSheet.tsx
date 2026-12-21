/**
 * The shell of the panels opened from the user menus (Profile, My settings): a
 * right-side sheet with a title and a description. Both app shells open it, so
 * it lives outside either and brings its own design tokens. The content
 * unmounts when the sheet closes.
 */
import type { ReactNode } from "react";
import "@/styles/platform.css";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

interface AccountSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  children: ReactNode;
}

export function AccountSheet({ open, onOpenChange, title, description, children }: AccountSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        /* Radix portals to <body>, outside `.platform` — `plat` re-declares the
           design tokens so the vars below resolve inside the portal. */
        className="plat flex w-full flex-col gap-0 overflow-y-auto border-[var(--line)] sm:max-w-md"
        style={{ background: "var(--paper)" }}
      >
        <SheetHeader className="pb-4 text-left">
          <SheetTitle className="plat-display text-[19px] text-[var(--ink)]">{title}</SheetTitle>
          <SheetDescription className="text-xs text-[var(--text-4)]">{description}</SheetDescription>
        </SheetHeader>
        {children}
      </SheetContent>
    </Sheet>
  );
}
