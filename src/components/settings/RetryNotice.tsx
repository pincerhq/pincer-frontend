/**
 * What went wrong, and "Try again". It stays mounted while the retry runs,
 * and the button is `aria-disabled` rather than `disabled`, so keyboard focus
 * stays on it. The message is replaced by `progress` while retrying, so a
 * second failure is announced again. `children` go beside the button.
 */
import type { ReactNode } from "react";
import { useVoiceT } from "@/i18n/voice";
import { cn } from "@/lib/utils";

interface RetryNoticeProps {
  message: string;
  progress: string;
  retrying: boolean;
  onRetry: () => void;
  className?: string;
  children?: ReactNode;
}

export function RetryNotice({ message, progress, retrying, onRetry, className, children }: RetryNoticeProps) {
  const t = useVoiceT("voice-settings");
  return (
    <div aria-busy={retrying} className={cn("flex flex-col", className)}>
      {retrying ? (
        <p role="status" className="text-sm text-[var(--text-3)]">
          {progress}
        </p>
      ) : (
        <p role="alert" className="break-words text-sm text-[var(--bad-fg)]">
          {message}
        </p>
      )}
      <div className="flex items-center gap-3">
        <button type="button" aria-disabled={retrying} onClick={retrying ? undefined : onRetry} className="plat-btn">
          {t("page.retry")}
        </button>
        {children}
      </div>
    </div>
  );
}
