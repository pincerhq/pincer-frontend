/**
 * The admin check could not be made: a retry and a way out. It stays mounted
 * while the retry runs, and the button is `aria-disabled` rather than
 * `disabled`, so keyboard focus stays on it. The message is replaced while
 * retrying, so a second failure is announced again.
 */
import { Link } from "react-router-dom";
import { useVoiceT } from "@/i18n/voice";

export function AccessError({ retrying, onRetry }: { retrying: boolean; onRetry: () => void }) {
  const t = useVoiceT("voice-settings");
  return (
    <main aria-busy={retrying} className="plat flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl">{t("page.title")}</h1>
      {retrying ? (
        <p role="status" className="text-sm text-[var(--text-3)]">
          {t("page.checking")}
        </p>
      ) : (
        <p role="alert" className="text-sm text-[var(--bad-fg)]">
          {t("page.accessError")}
        </p>
      )}
      <div className="flex items-center gap-3">
        <button type="button" aria-disabled={retrying} onClick={retrying ? undefined : onRetry} className="plat-btn aria-disabled:cursor-not-allowed">
          {t("page.retry")}
        </button>
        <Link to="/dashboard" className="plat-btn-ghost">
          {t("page.toDashboard")}
        </Link>
      </div>
    </main>
  );
}
