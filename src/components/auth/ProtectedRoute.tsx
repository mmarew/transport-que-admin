import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { hasOrganizationData } from "../../services/organization.service";
import { useListQueueOrganizationsQuery } from "../../lib/redux/api";

interface ProtectedRouteProps {
  children: React.ReactNode;
  /**
   * When true (default), the route also requires the user to have at least
   * one queue organization — otherwise they are redirected to /setup-org.
   * Set to false for the /setup-org route itself.
   */
  requireOrg?: boolean;
}

export function ProtectedRoute({
  children,
  requireOrg = true,
}: ProtectedRouteProps) {
  const { auth, isSessionReady } = useAuth();
  const location = useLocation();
  // Always call the hook; `skip` keeps it idle without auth or on /setup-org.
  const {
    data: orgsData,
    isLoading: orgsLoading,
    isFetching: orgsFetching,
    isSuccess: orgsSuccess,
    isError: orgsError,
    refetch: refetchOrgs,
  } = useListQueueOrganizationsQuery(undefined, {
    skip: !auth?.userData || !requireOrg,
  });

  // Wait for the cookie-backed /user/self check before deciding. Rendering the
  // login redirect early would bounce a valid session on every reload.
  if (!isSessionReady) {
    return null;
  }

  // Not logged in → go to login
  if (!auth?.userData) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Already on /setup-org or requireOrg=false → no need to check
  if (!requireOrg) {
    return <>{children}</>;
  }

  // Still checking org status (initial load or active refetch where org is not yet confirmed)
  // Prevents stale cache from prematurely redirecting back to /setup-org while new org is being fetched
  if (orgsLoading || (orgsFetching && !hasOrganizationData(orgsData))) {
    return null;
  }

  // A transport/server error is *not* proof that the user has no org. Never
  // fail open in that case: show a retry state instead of mounting protected
  // content with an unverified authorization decision.
  if (orgsError) {
    return (
      <div className="protected-route-error" role="alert">
        <p>We couldn&apos;t verify your organization access. Please try again.</p>
        <button
          type="button"
          onClick={() => {
            void refetchOrgs();
          }}
          disabled={orgsFetching}
        >
          {orgsFetching ? "Retrying…" : "Try again"}
        </button>
      </div>
    );
  }

  // A successful (non-error) response is the only authoritative "no org".
  if (!orgsSuccess || !hasOrganizationData(orgsData)) {
    return <Navigate to="/setup-org" replace />;
  }

  return <>{children}</>;
}

export default ProtectedRoute;
