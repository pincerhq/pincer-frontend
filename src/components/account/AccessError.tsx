/** The admin check could not be made: a retry and a way out. */
import { Link } from "react-router-dom";
import { RetryNotice } from "@/components/settings/RetryNotice";
import { useVoiceT } from "@/i18n/voice";

export function AccessError({ retrying, onRetry }: { retrying: boolean; onRetry: () => void }) {
  const t = useVoiceT("voice-settings");
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl">{t("page.title")}</h1>
      <RetryNotice message={t("page.accessError")} progress={t("page.checking")} retrying={retrying} onRetry={onRetry} className="items-center gap-4">
        <Link to="/dashboard" className="plat-btn-ghost">
          {t("page.toDashboard")}
        </Link>
      </RetryNotice>
    </div>
  );
}
