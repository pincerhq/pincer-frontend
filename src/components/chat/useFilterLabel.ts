import { useVoiceT } from '@/i18n/voice';
import { formatDate } from '@/lib/format';
import type { DateFilter } from '@/lib/chatHistoryDates';

/** How an active filter reads, e.g. "Last month" or "01.12.2026 – 05.12.2026". */
export function useFilterLabel() {
  const t = useVoiceT('voice-nav');
  return (filter: DateFilter): string => {
    switch (filter.kind) {
      case 'lastWeek':
      case 'lastMonth':
        return t(`history.filter.${filter.kind}`);
      case 'day':
        return formatDate(filter.day);
      case 'range':
        return t('history.filter.rangeLabel', { from: formatDate(filter.from), to: formatDate(filter.to) });
    }
  };
}
