import { useTranslation } from "react-i18next";
import { Link, Outlet } from "react-router";
import { Card, PageHeader } from "../components/ui";
import { isManager, isStaff, useRole } from "./permissions";

/** Shows the page only to roles that may use it; everyone else sees a plain explanation. */
export default function RequireRole({ allow }: { allow: "staff" | "manager" }) {
  const { t } = useTranslation();
  const role = useRole();
  const permitted = allow === "manager" ? isManager(role) : isStaff(role);
  if (permitted) return <Outlet />;
  return (
    <div className="max-w-xl">
      <PageHeader title={t("noAccess.title")} />
      <Card>
        <p className="text-slate-700">
          {t(allow === "manager" ? "noAccess.managersOnly" : "noAccess.staffOnly")}
        </p>
        <Link to="/" className="mt-4 inline-block text-sm font-medium underline">
          {t("notFound.back")}
        </Link>
      </Card>
    </div>
  );
}
