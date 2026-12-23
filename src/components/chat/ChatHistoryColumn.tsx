/**
 * The chat page's History: a column of its own between the app sidebar and
 * the chat, like the Company Brain column (src/pages/company/CompanyHome.tsx).
 * At phone width the column would leave the chat no room, so it is hidden and
 * the same panel opens as a slide-over from the top bar instead.
 *
 * Chats are grouped by the day they were last written in (Today, Yesterday,
 * Last week, Earlier) and can be filtered by date, all in the browser
 * (src/lib/chatHistoryDates.ts). "Current Chat" is pinned above the groups:
 * after a reload it can be a chat from weeks ago, so no date heading fits it.
 */
import { useState, type ReactNode } from 'react';
import { MessageSquare, Pencil, X } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { useVoiceT } from '@/i18n/voice';
import { groupByDate, matchesFilter, type DateFilter } from '@/lib/chatHistoryDates';
import { cn } from '@/lib/utils';
import { HistoryDateFilter } from './HistoryDateFilter';
import { useFilterLabel } from './useFilterLabel';

export interface ChatHistoryItem {
  id: string;
  title: string;
  lastMessage: string;
  /** When it was last written in (a saved Pincer exchange: when it was stored). */
  timestamp: Date;
  messageCount: number;
}

export interface ChatHistoryProps {
  /** The chats kept in this browser, newest first, without the live one. */
  chatHistory: ChatHistoryItem[];
  /** Exchanges Pincer itself stored; opened read-only. */
  pincerHistory: ChatHistoryItem[];
  currentChatId: string;
  /** The conversation "Current Chat" opens. */
  liveChatId: string;
  onSelectChat: (id: string) => void;
  onNewChat: () => void;
}

interface ChatHistoryColumnProps extends ChatHistoryProps {
  /** The phone-width slide-over. */
  mobileOpen: boolean;
  onMobileOpenChange: (open: boolean) => void;
}

export function ChatHistoryColumn({ mobileOpen, onMobileOpenChange, ...props }: ChatHistoryColumnProps) {
  const t = useVoiceT('voice-nav');
  // One filter for the column and the slide-over; it is not kept across reloads.
  const [filter, setFilter] = useState<DateFilter | null>(null);
  const panel = (onPicked?: () => void) => (
    <ChatHistoryPanel {...props} filter={filter} onFilterChange={setFilter} onPicked={onPicked} />
  );

  return (
    <>
      <aside
        aria-label={t('history.open')}
        className="hidden h-screen w-60 shrink-0 flex-col overflow-hidden border-r border-[color:var(--line-soft)] md:flex"
      >
        {panel()}
      </aside>
      <Sheet open={mobileOpen} onOpenChange={onMobileOpenChange}>
        <SheetContent
          side="left"
          className="flex w-[18rem] flex-col gap-0 border-[color:var(--line-soft)] bg-[color:var(--paper)] p-0 md:hidden"
        >
          <SheetTitle className="sr-only">{t('history.open')}</SheetTitle>
          <SheetDescription className="sr-only">{t('history.title')}</SheetDescription>
          {panel(() => onMobileOpenChange(false))}
        </SheetContent>
      </Sheet>
    </>
  );
}

interface ChatHistoryPanelProps extends ChatHistoryProps {
  filter: DateFilter | null;
  onFilterChange: (filter: DateFilter | null) => void;
  /** Called after a chat or "New chat" was chosen (closes the slide-over). */
  onPicked?: () => void;
}

function ChatHistoryPanel({
  chatHistory,
  pincerHistory,
  currentChatId,
  liveChatId,
  onSelectChat,
  onNewChat,
  filter,
  onFilterChange,
  onPicked,
}: ChatHistoryPanelProps) {
  const t = useVoiceT('voice-nav');
  const filterLabel = useFilterLabel();
  const now = new Date();
  const chats = chatHistory.filter((c) => matchesFilter(c.timestamp, filter, now));
  const saved = pincerHistory.filter((c) => matchesFilter(c.timestamp, filter, now));
  const groups = groupByDate(chats, now);

  const select = (id: string) => {
    onSelectChat(id);
    onPicked?.();
  };

  return (
    <>
      <div className="shrink-0 px-5 pb-2 pt-5">
        <div className="flex items-center justify-between gap-2">
          <p className="plat-eyebrow flex items-center gap-1.5">
            <MessageSquare className="h-3.5 w-3.5" />
            {t('history.title')}
          </p>
          <div className="flex items-center gap-0.5">
            <HistoryDateFilter value={filter} onChange={onFilterChange} />
            <button
              type="button"
              onClick={() => {
                onNewChat();
                onPicked?.();
              }}
              aria-label={t('history.newChat')}
              title={t('history.newChat')}
              className="flex h-6 w-6 items-center justify-center rounded text-[color:var(--text-4)] transition-colors hover:bg-[color:var(--sand)] hover:text-[color:var(--text-1)]"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        {filter && (
          <button
            type="button"
            onClick={() => onFilterChange(null)}
            aria-label={t('history.filter.remove', { label: filterLabel(filter) })}
            className="mt-2 inline-flex max-w-full items-center gap-1 rounded-full bg-[color:color-mix(in_srgb,var(--ink)_7%,transparent)] px-2 py-0.5 text-[11px] font-medium text-[color:var(--ink)] hover:bg-[color:color-mix(in_srgb,var(--ink)_11%,transparent)]"
          >
            <span className="truncate">{filterLabel(filter)}</span>
            <X className="h-3 w-3 shrink-0" />
          </button>
        )}
      </div>

      <ScrollArea
        type="auto"
        className="min-h-0 flex-1"
        // Radix wraps the content in a `display: table` div, which grows with
        // the longest title instead of letting rows truncate.
        viewportClassName="[&>div]:!block"
        // Always shown when the list overflows, dark enough to be noticed.
        scrollbarClassName="w-2 [&>div]:!bg-[color:color-mix(in_srgb,var(--ink)_28%,transparent)]"
      >
        <div className="space-y-0.5 px-3 pb-4 pr-4">
          <HistoryRow
            onClick={() => select('current')}
            active={currentChatId === liveChatId}
            label={t('history.currentChat')}
            leading={<span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[color:var(--ink)]" />}
          />

          {groups.map(({ group, items }) => (
            <Section key={group} label={t(`history.groups.${group}`)}>
              {items.map((chat) => (
                <HistoryRow
                  key={chat.id}
                  onClick={() => select(chat.id)}
                  active={currentChatId === chat.id}
                  label={chat.title}
                />
              ))}
            </Section>
          ))}

          {saved.length > 0 && (
            <Section label={t('history.saved')} hint={t('history.savedHint')}>
              {saved.map((chat) => (
                <HistoryRow
                  key={chat.id}
                  onClick={() => select(chat.id)}
                  active={currentChatId === chat.id}
                  label={chat.title}
                />
              ))}
            </Section>
          )}

          {filter && chats.length === 0 && saved.length === 0 && (
            <p className="px-2 pt-4 text-xs text-[color:var(--text-4)]">{t('history.filter.empty')}</p>
          )}
        </div>
      </ScrollArea>
    </>
  );
}

function Section({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <section aria-label={label}>
      <p
        className="px-2 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-widest text-[color:var(--text-5)]"
        title={hint}
      >
        {label}
      </p>
      <div className="space-y-0.5">{children}</div>
    </section>
  );
}

function HistoryRow({
  label,
  active,
  onClick,
  leading,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  leading?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'true' : undefined}
      className={cn(
        'flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs transition-colors',
        active
          ? 'bg-[color:color-mix(in_srgb,var(--ink)_6%,transparent)] font-semibold text-[color:var(--ink)]'
          : 'text-[color:var(--text-2)] hover:bg-[color:color-mix(in_srgb,var(--ink)_4%,transparent)]',
      )}
    >
      {leading}
      <span className="truncate">{label}</span>
    </button>
  );
}
