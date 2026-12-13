import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { getDashboardPath } from "@/lib/routes";
import Index from "@/pages/Index";

/** Renders the public landing page for guests and redirects signed-in users to their dashboard. */
export function HomeRoute() {
  const { user, role, loading, recovering } = useAuth();

  if (user && !recovering) {
    if (loading) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      );
    }

    if (role) {
      return <Navigate to={getDashboardPath(role)} replace />;
    }
  }

  return <Index />;
}
