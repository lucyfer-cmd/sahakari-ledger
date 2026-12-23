import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Card, PageHeader } from "../components/ui";

export default function NotFoundPage() {
  const { t } = useTranslation();

  return (
    <div className="max-w-xl">
      <PageHeader title={t("notFound.title")} />
      <Card>
        <p className="text-slate-700">{t("notFound.message")}</p>
        <Link to="/" className="mt-4 inline-block text-sm font-medium text-slate-900 underline">
          {t("notFound.back")}
        </Link>
      </Card>
    </div>
  );
}
