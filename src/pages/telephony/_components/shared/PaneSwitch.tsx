import { cn } from '@/lib/utils';

/**
 * Two panes that sit side by side on a wide screen, one at a time on a phone.
 * This is the phone's switch between them; from 768 px it is gone and the
 * caller shows both.
 */
export function PaneSwitch<Pane extends string>({
  label,
  panes,
  value,
  onChange,
}: {
  label: string;
  panes: ReadonlyArray<{ id: Pane; label: string }>;
  value: Pane;
  onChange: (pane: NoInfer<Pane>) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex shrink-0 border-b border-[var(--line-soft)] md:hidden">
      {panes.map((p) => (
        <button
          key={p.id}
          type="button"
          aria-pressed={value === p.id}
          onClick={() => onChange(p.id)}
          className={cn(
            'h-11 flex-1 border-b-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--brand)]',
            value === p.id ? 'border-[var(--brand)] text-[var(--ink)]' : 'border-transparent text-[var(--text-3)]',
          )}
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}
