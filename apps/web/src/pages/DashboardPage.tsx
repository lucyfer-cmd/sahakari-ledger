import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

type ApiStatus = "checking" | "online" | "offline";

const STATUS_DOT: Record<ApiStatus, string> = {
  checking: "bg-amber-400",
  online: "bg-emerald-500",
  offline: "bg-red-500",
};

export default function DashboardPage() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<ApiStatus>("checking");

  useEffect(() => {
    let cancelled = false;

    fetch("/api/health")
      .then((res) => {
        if (!cancelled) setStatus(res.ok ? "online" : "offline");
      })
      .catch(() => {
        if (!cancelled) setStatus("offline");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="max-w-2xl">
      <h1 className="text-3xl font-bold">{t("dashboard.title")}</h1>
      <p className="mt-1 text-lg text-slate-500">{t("dashboard.welcome")}</p>
      <p className="mt-4 text-sm text-slate-600">{t("app.tagline")}</p>

      <div className="mt-6 flex items-center gap-2 text-sm text-slate-700">
        <span className={`h-2.5 w-2.5 rounded-full ${STATUS_DOT[status]}`} />
        <span>{t(`dashboard.api.${status}`)}</span>
      </div>
    </div>
  );
}
