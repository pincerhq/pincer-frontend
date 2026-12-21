/**
 * Gate for a screen only admins may open. Sits inside `ProtectedRoute`, so a
 * session exists; what is not known at first is whether it is an admin's:
 * `GET /api/identity/me` may not have answered yet. While it has not, the
 * gate waits rather than turning an admin away, but not for ever: once the
 * request failed, or took too long, it says so and offers a retry. A known
 * non-admin goes to the dashboard, also when the flag is withdrawn while the
 * screen is open. The backend refuses the admin routes on its own; this only
 * decides what the UI shows.
 */
import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useVoiceT } from "@/i18n/voice";
import { useAdminAccess, useSession } from "@/stores/session";

/** An answer that takes longer than this is treated as a failed one. */
const ANSWER_TIMEOUT_MS = 10_000;

const AdminRoute = ({ children }: { children: React.ReactNode }) => {
  const access = useAdminAccess();
  const t = useVoiceT("voice-settings");
  const [retrying, setRetrying] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const waiting = !timedOut && (access === "pending" || (access === "unavailable" && retrying));

  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setTimedOut(true), ANSWER_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [waiting]);

  const retry = () => {
    setTimedOut(false);
    setRetrying(true);
    void useSession.getState().loadIdentity().finally(() => setRetrying(false));
  };

  if (access === "admin") return <>{children}</>;
  if (access === "denied") return <Navigate to="/dashboard" replace />;
  if (waiting) {
    return (
      <div role="status" className="flex min-h-screen items-center justify-center text-sm text-[var(--text-4)]">
        {t("page.checking")}
      </div>
    );
  }
  return (
    <div className="plat flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <p role="alert" className="text-sm text-[var(--bad-fg)]">
        {t("page.accessError")}
      </p>
      <div className="flex items-center gap-3">
        <button type="button" onClick={retry} className="plat-btn">
          {t("page.retry")}
        </button>
        <Link to="/dashboard" className="plat-btn-ghost">
          {t("page.toDashboard")}
        </Link>
      </div>
    </div>
  );
};

export default AdminRoute;
