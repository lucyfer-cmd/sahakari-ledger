import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { NavLink, Outlet } from "react-router";
import { useAuth } from "../auth/AuthContext";
import { isManager, isStaff } from "../auth/permissions";
import { LanguageToggle } from "./LanguageToggle";

const NAV_ITEMS = [
  { to: "/", key: "dashboard", end: true, manager: false },
  { to: "/members", key: "members", end: false, manager: false },
  { to: "/savings", key: "savings", end: false, manager: false },
  { to: "/loans", key: "loans", end: false, manager: false },
  { to: "/ledger", key: "ledger", end: false, manager: true },
  { to: "/reports", key: "reports", end: false, manager: true },
] as const;

export default function Layout() {
  const { t, i18n } = useTranslation();
  const { state, logout } = useAuth();
  const role = state.status === "authenticated" ? state.user.role : undefined;
  const items = NAV_ITEMS.filter((item) => (item.manager ? isManager(role) : isStaff(role)));

  useEffect(() => {
    document.title = t("app.name");
  }, [t, i18n.resolvedLanguage]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 md:flex">
      <a
        href="#main"
        className="sr-only rounded-md bg-white px-3 py-2 text-sm shadow focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-10"
      >
        {t("nav.skipToContent")}
      </a>

      <aside className="print:hidden border-b border-slate-200 bg-white md:min-h-screen md:w-64 md:shrink-0 md:border-b-0 md:border-r">
        <div className="flex items-center justify-between gap-3 px-4 py-3 md:block md:px-6 md:py-6">
          <p className="text-lg font-bold">{t("app.name")}</p>
          <div className="md:mt-4">
            <LanguageToggle />
          </div>
        </div>

        <nav
          aria-label={t("nav.main")}
          className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:px-4 md:pb-6"
        >
          {items.map(({ to, key, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium ${
                  isActive
                    ? "bg-slate-900 text-white"
                    : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                }`
              }
            >
              {t(`nav.${key}`)}
            </NavLink>
          ))}
        </nav>

        {state.status === "authenticated" && (
          <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 md:px-6">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-900">{state.user.fullName}</p>
              <p className="text-xs text-slate-500">{t(`roles.${state.user.role}`)}</p>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 ring-1 ring-slate-300 hover:bg-slate-100"
            >
              {t("auth.signOut")}
            </button>
          </div>
        )}
      </aside>

      <main id="main" tabIndex={-1} className="min-w-0 flex-1 p-4 md:p-8 print:p-0">
        <Outlet />
      </main>
    </div>
  );
}
