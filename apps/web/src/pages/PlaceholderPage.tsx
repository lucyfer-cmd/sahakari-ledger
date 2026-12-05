import { useTranslation } from "react-i18next";

interface PlaceholderPageProps {
  section: "members" | "savings" | "loans" | "reports";
}

export default function PlaceholderPage({ section }: PlaceholderPageProps) {
  const { t } = useTranslation();

  return (
    <div className="max-w-2xl">
      <h1 className="text-3xl font-bold">{t(`nav.${section}`)}</h1>
      <p className="mt-4 text-slate-600">{t("placeholder.comingSoon")}</p>
    </div>
  );
}
