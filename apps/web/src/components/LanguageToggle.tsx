import { useTranslation } from "react-i18next";
import { LANGUAGES } from "../i18n";

export function LanguageToggle() {
  const { t, i18n } = useTranslation();

  return (
    <div
      role="group"
      aria-label={t("language.label")}
      className="inline-flex rounded-lg bg-slate-100 p-0.5 ring-1 ring-slate-200"
    >
      {LANGUAGES.map(({ code, label }) => {
        const active = i18n.resolvedLanguage === code;
        return (
          <button
            key={code}
            type="button"
            lang={code}
            aria-pressed={active}
            onClick={() => void i18n.changeLanguage(code)}
            className={`rounded-md px-3 py-1 text-sm font-medium transition-colors ${
              active ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
