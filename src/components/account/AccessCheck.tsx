/**
 * What an admin-only screen shows until the admin flag is known: a waiting
 * line, then, if the check fails or takes too long, `AccessError`.
 */
import { useVoiceT } from "@/i18n/voice";
import { AccessError } from "./AccessError";
import { useAccessCheck } from "./useAccessCheck";

export function AccessCheck({ failed }: { failed: boolean }) {
  const t = useVoiceT("voice-settings");
  const { state, retry } = useAccessCheck(failed);

  if (state !== "waiting") return <AccessError retrying={state === "retrying"} onRetry={retry} />;
  return (
    <main className="flex min-h-screen items-center justify-center text-sm text-[var(--text-4)]">
      <p role="status">{t("page.checking")}</p>
    </main>
  );
}
