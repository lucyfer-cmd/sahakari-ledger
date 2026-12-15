import { useTranslation } from "react-i18next";
import { Navigate, Outlet, useLocation } from "react-router";
import { useAuth } from "./AuthContext";

/** Wraps the routes that need a signed-in user. */
export default function RequireAuth() {
  const { t } = useTranslation();
  const { state } = useAuth();
  const location = useLocation();

  if (state.status === "loading") {
    return (
      <div role="status" className="flex min-h-screen items-center justify-center text-slate-600">
        {t("auth.checkingSession")}
      </div>
    );
  }

  if (state.status === "unauthenticated") {
    // Remember where the person was heading, unless they just chose to sign out.
    const from =
      state.reason === "signed-out"
        ? undefined
        : `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to="/login" replace state={{ from }} />;
  }

  return <Outlet />;
}
