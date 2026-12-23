import * as React from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { DayPicker } from "react-day-picker"

import { formatMonthYear, formatWeekdayShort } from "@/lib/format"
import { cn } from "@/lib/utils"

export type CalendarProps = React.ComponentProps<typeof DayPicker>

/**
 * react-day-picker v8 in the platform palette (the shadcn wrapper, on our
 * colour tokens). The caption and weekday names go through src/lib/format.ts,
 * in the owner app's locale; weeks start on Monday.
 */
function Calendar({ className, classNames, formatters, showOutsideDays = true, weekStartsOn = 1, ...props }: CalendarProps) {
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      weekStartsOn={weekStartsOn}
      formatters={{
        formatCaption: (month) => formatMonthYear(month),
        formatWeekdayName: (day) => formatWeekdayShort(day),
        ...formatters,
      }}
      className={cn("p-1", className)}
      classNames={{
        months: "flex flex-col",
        month: "space-y-3",
        caption: "relative flex items-center justify-center pt-1",
        caption_label: "text-sm font-semibold text-[color:var(--ink)]",
        nav: "flex items-center",
        nav_button:
          "inline-flex h-7 w-7 items-center justify-center rounded-md text-[color:var(--text-3)] hover:bg-[color:var(--sand)] hover:text-[color:var(--ink)] disabled:opacity-30",
        nav_button_previous: "absolute left-1",
        nav_button_next: "absolute right-1",
        table: "w-full border-collapse",
        head_row: "flex",
        head_cell: "w-8 text-[11px] font-medium text-[color:var(--text-4)]",
        row: "mt-1 flex w-full",
        cell: cn(
          "relative h-8 w-8 p-0 text-center text-xs focus-within:relative focus-within:z-20",
          "[&:has([aria-selected].day-range-middle)]:bg-[color:color-mix(in_srgb,var(--ink)_7%,transparent)]",
          "[&:has(.day-range-start)]:rounded-l-md [&:has(.day-range-end)]:rounded-r-md",
          "[&:has([aria-selected].day-range-start)]:bg-[color:color-mix(in_srgb,var(--ink)_7%,transparent)]",
          "[&:has([aria-selected].day-range-end)]:bg-[color:color-mix(in_srgb,var(--ink)_7%,transparent)]",
        ),
        day: "inline-flex h-8 w-8 items-center justify-center rounded-md text-[color:var(--text-1)] hover:bg-[color:var(--sand)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ink)]/30 aria-selected:opacity-100",
        day_range_start: "day-range-start",
        day_range_end: "day-range-end",
        day_selected:
          "!bg-[color:var(--ink)] !text-[color:var(--on-ink)] hover:!bg-[color:var(--ink)] focus:!bg-[color:var(--ink)]",
        day_today: "font-semibold underline underline-offset-2",
        day_outside: "day-outside text-[color:var(--text-4)] aria-selected:opacity-60",
        day_disabled: "text-[color:var(--text-5)] opacity-40 hover:bg-transparent",
        day_range_middle:
          "day-range-middle !bg-transparent !text-[color:var(--ink)] aria-selected:!bg-transparent",
        day_hidden: "invisible",
        ...classNames,
      }}
      components={{
        IconLeft: () => <ChevronLeft className="h-4 w-4" />,
        IconRight: () => <ChevronRight className="h-4 w-4" />,
      }}
      {...props}
    />
  )
}
Calendar.displayName = "Calendar"

export { Calendar }
