/**
 * Gate for a screen only admins may open. Sits inside `ProtectedRoute`, so a
 * session exists; what is not known at first is whether it is an admin's:
 * `GET /api/identity/me` may not have answered yet. While it has not, the
 * gate waits rather than turning an admin away (`AccessCheck`). A known
 * non-admin goes to the dashboard, also when the flag is withdrawn while the
 * screen is open. The backend refuses the admin routes on its own; this only
 * decides what the UI shows.
 */
import { Navigate } from "react-router-dom";
import { AccessCheck } from "@/components/account/AccessCheck";
import { useAdminAccess, useSessionKey } from "@/stores/session";

const AdminRoute = ({ children }: { children: React.ReactNode }) => {
  const access = useAdminAccess();
  const session = useSessionKey();

  switch (access) {
    case "admin":
      return <>{children}</>;
    case "denied":
      return <Navigate to="/dashboard" replace />;
    default:
      // Keyed: a timeout or retry of one person's check says nothing about the next one's.
      return <AccessCheck key={session} failed={access === "unavailable"} />;
  }
};

export default AdminRoute;
