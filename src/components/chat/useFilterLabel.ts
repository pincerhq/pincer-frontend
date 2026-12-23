import { useVoiceT } from '@/i18n/voice';
import { formatDate } from '@/lib/format';
import { pickedDays, type DateFilter } from '@/lib/chatHistoryDates';

/** How an active filter reads, e.g. "Last month", "01.12.2026" or "01.12.2026 – 05.12.2026". */
export function useFilterLabel() {
  const t = useVoiceT('voice-chat');
  return (filter: DateFilter): string => {
    const [first, last] = pickedDays(filter).map((day) => formatDate(day));
    if (first === undefined) return t(`history.filter.${filter.kind}`);
    return last === undefined ? first : t('history.filter.rangeLabel', { from: first, to: last });
  };
}
