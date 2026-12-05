import { useTranslation } from "react-i18next";
import { Link } from "react-router";

export default function NotFoundPage() {
  const { t } = useTranslation();

  return (
    <div className="max-w-2xl">
      <h1 className="text-3xl font-bold">{t("notFound.title")}</h1>
      <p className="mt-4 text-slate-600">{t("notFound.message")}</p>
      <Link to="/" className="mt-6 inline-block text-sm font-medium text-slate-900 underline">
        {t("notFound.back")}
      </Link>
    </div>
  );
}
