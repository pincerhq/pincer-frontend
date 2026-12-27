/**
 * Sorting for a list drawn as cards: they have no column headers to click. A
 * list of the sortable columns and a button that turns the order around, bound
 * to the same state as the table's headers.
 */
import { ArrowDown, ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SortState<Key extends string = string> {
  key: Key;
  direction: "asc" | "desc";
}

export interface SortControlLabels {
  /** Names the list of columns, e.g. "Sort by". */
  sort: string;
  ascending: string;
  descending: string;
  /** The entry for "in the order the list came in"; without it there is no such entry. */
  unsorted?: string;
}

export function SortControl<Key extends string>({
  options,
  value,
  onChange,
  labels,
  className,
}: {
  options: { key: Key; label: string }[];
  value: SortState<Key> | null;
  onChange: (next: SortState<Key> | null) => void;
  labels: SortControlLabels;
  className?: string;
}) {
  const Arrow = value?.direction === "desc" ? ArrowDown : ArrowUp;
  return (
    <div className={cn("flex items-center gap-2 text-xs text-[var(--text-3)]", className)}>
      <label className="flex min-w-0 items-center gap-2">
        <span className="shrink-0">{labels.sort}</span>
        <select
          value={value?.key ?? ""}
          onChange={(e) => {
            const picked = options.find((o) => o.key === e.target.value);
            onChange(picked ? { key: picked.key, direction: value?.direction ?? "asc" } : null);
          }}
          className="h-9 min-w-0 rounded-[10px] border border-[var(--line)] bg-[var(--paper)] px-2 text-sm text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)] max-md:h-11"
        >
          {(labels.unsorted || !value) && <option value="">{labels.unsorted}</option>}
          {options.map((o) => (
            <option key={o.key} value={o.key}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      {value && (
        <button
          type="button"
          onClick={() => onChange({ key: value.key, direction: value.direction === "asc" ? "desc" : "asc" })}
          className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[10px] border border-[var(--line)] px-2.5 text-[var(--text-2)] hover:bg-[var(--sand)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)] max-md:h-11"
        >
          <Arrow className="h-3.5 w-3.5" aria-hidden="true" />
          {value.direction === "asc" ? labels.ascending : labels.descending}
        </button>
      )}
    </div>
  );
}
