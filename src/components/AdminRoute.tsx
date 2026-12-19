/**
 * Gate for a screen only admins may open. Sits inside `ProtectedRoute`, so a
 * session exists; what is not known at first is whether it is an admin's:
 * `GET /api/identity/me` may not have answered yet. While it has not, the
 * gate waits rather than turning an admin away. A known non-admin goes to
 * the dashboard, also when the flag is withdrawn while the screen is open.
 * The backend refuses the admin routes on its own; this only decides what
 * the UI shows.
 */
import { Navigate } from "react-router-dom";
import { useVoiceT } from "@/i18n/voice";
import { useAdminAccess } from "@/stores/session";

export function AdminRoute({ children }: { children: React.ReactNode }) {
  const access = useAdminAccess();
  const t = useVoiceT("voice-settings");

  if (access === "denied") return <Navigate to="/dashboard" replace />;
  if (access === "pending") {
    return (
      <div role="status" className="flex min-h-screen items-center justify-center text-sm text-[var(--text-4)]">
        {t("page.checking")}
      </div>
    );
  }
  return <>{children}</>;
}
