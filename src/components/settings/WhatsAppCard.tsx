/**
 * Links Pincer's WhatsApp account, on top of the application settings: the QR
 * code to scan, then whether the account is connected. It follows the scan,
 * the login and a later unlink by polling (`useWhatsAppLink`), and depends on
 * nothing else on the page. Asking starts a pairing, so the caller says who
 * may (`enabled`). A backend without the route shows no card.
 */
import { useEffect, useId, useReducer, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { useVoiceT } from "@/i18n/voice";
import type { ApiError } from "@/lib/api/client";
import { useWhatsAppLink } from "@/lib/api/whatsapp";

/** With a backend that lacks the route, the answer is quick: no card flashes up before it. */
const LOADING_DELAY_MS = 500;

/** The code until it expires. */
function QrCode({ code, expiresAt }: { code: string; expiresAt: number }) {
  const t = useVoiceT("voice-settings");
  const [, tick] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);
  // Against the clock: a background tab's timers are slowed down.
  const left = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
  return (
    <div className="w-52 shrink-0 space-y-2">
      {left > 0 ? (
        <img src={code} alt={t("whatsapp.qrAlt")} className="h-52 w-52 rounded-md bg-white [image-rendering:pixelated]" />
      ) : (
        <div className="flex h-52 w-52 items-center justify-center rounded-md bg-[var(--line-soft)]">
          <Loader2 aria-hidden className="h-5 w-5 animate-spin text-[var(--text-3)]" />
        </div>
      )}
      <p className="text-xs tabular-nums text-[var(--text-3)]">{left > 0 ? t("whatsapp.newCodeIn", { seconds: left }) : t("whatsapp.gettingCode")}</p>
    </div>
  );
}

function Problem({ error, onRetry }: { error: ApiError; onRetry: () => Promise<unknown> }) {
  const t = useVoiceT("voice-settings");
  const [retrying, setRetrying] = useState(false);
  if (error.status === 401 || error.status === 403) return <p className="text-sm text-[var(--text-3)]">{t("whatsapp.needsAdmin")}</p>;
  if (error.status === 409) return <p className="text-sm text-[var(--text-3)]">{error.detail}</p>;
  const retry = () => {
    setRetrying(true);
    void onRetry().finally(() => setRetrying(false));
  };
  return (
    <div aria-busy={retrying} className="space-y-3">
      {/* Replaced while retrying, so a second failure is announced again. */}
      {retrying ? (
        <p className="text-sm text-[var(--text-3)]">{t("loading")}</p>
      ) : (
        <p role="alert" className="break-words text-sm text-[var(--bad-fg)]">
          {error.detail}
        </p>
      )}
      {/* `aria-disabled`, not `disabled`: keyboard focus stays on it. */}
      <button type="button" aria-disabled={retrying} onClick={retrying ? undefined : retry} className="plat-btn">
        {t("page.retry")}
      </button>
    </div>
  );
}

export function WhatsAppCard({ enabled }: { enabled: boolean }) {
  const t = useVoiceT("voice-settings");
  const titleId = useId();
  const { link, error, refetch } = useWhatsAppLink(enabled);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), LOADING_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  const loading = !link && !error;
  if (!enabled || error?.isMissingEndpoint || (loading && !slow)) return null;

  return (
    <section aria-labelledby={titleId} className="space-y-4 rounded-[14px] border border-[var(--line)] bg-[var(--paper)] p-4">
      <div className="space-y-2">
        <h3 id={titleId} className="text-sm font-medium text-[var(--ink)]">
          {t("whatsapp.title")}
        </h3>
        <p className="text-xs leading-relaxed text-[var(--text-3)]">{t("whatsapp.description")}</p>
      </div>
      {/* Always mounted, so screen readers hear each change of state (but not the countdown). */}
      <div role="status" className="text-sm text-[var(--ink)] empty:hidden">
        {loading && t("loading")}
        {link?.state === "linked" && (
          <span className="flex items-center gap-2">
            <CheckCircle2 aria-hidden className="h-4 w-4 shrink-0 text-[var(--ok-fg)]" />
            {t("whatsapp.linked")}
          </span>
        )}
        {link?.state === "connecting" && (
          <span className="flex items-center gap-2">
            <Loader2 aria-hidden className="h-4 w-4 shrink-0 animate-spin text-[var(--text-3)]" />
            {t("whatsapp.connecting")}
          </span>
        )}
        {link?.state === "unlinked" && t("whatsapp.notLinked")}
      </div>
      {error && <Problem error={error} onRetry={refetch} />}
      {link?.state === "unlinked" && (
        <div className="flex flex-col gap-5 sm:flex-row sm:gap-6">
          {link.code && <QrCode code={link.code} expiresAt={link.expiresAt} />}
          <ol className="list-decimal space-y-1 pl-4 text-sm text-[var(--text-2)]">
            <li>{t("whatsapp.step1")}</li>
            <li>{t("whatsapp.step2")}</li>
            <li>{t("whatsapp.step3")}</li>
          </ol>
        </div>
      )}
    </section>
  );
}
