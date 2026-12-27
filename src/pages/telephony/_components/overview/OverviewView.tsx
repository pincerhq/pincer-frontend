/**
 * Übersicht v1 (FE1 §3): Heute · Jetzt · Braucht Sie · Status · Kosten heute.
 * Stacked on phones, two columns from `xl`, where the page column has room for them. No charts, no developer
 * vocabulary; the `?debug` flag reveals engine chips and the ops link.
 */
import { PageBody } from "@/components/layout/PageBody";
import { PageHeader } from "@/components/layout/PageHeader";
import { useVoiceT } from "@/i18n/voice";
import TodayCard from "./TodayCard";
import ActiveCallsCard from "./ActiveCallsCard";
import AttentionCard from "./AttentionCard";
import StatusCard from "./StatusCard";
import CostsCard from "./CostsCard";

export default function OverviewView() {
  const t = useVoiceT("voice-nav");
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <PageHeader band crumb="3days.telephony" title={t("items.overview")} />
      <PageBody>
        <div className="grid gap-4 xl:grid-cols-2">
          <div className="xl:col-span-2">
            <TodayCard />
          </div>
          <ActiveCallsCard />
          <AttentionCard />
          <StatusCard />
          <CostsCard />
        </div>
      </PageBody>
    </div>
  );
}
