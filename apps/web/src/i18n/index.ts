import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { en } from "./en";
import { ne } from "./ne";

export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "ne", label: "नेपाली" },
] as const;

export type Language = (typeof LANGUAGES)[number]["code"];

export const LANGUAGE_STORAGE_KEY = "sahakari.language";

function isLanguage(value: unknown): value is Language {
  return LANGUAGES.some((language) => language.code === value);
}

/** The saved language, or English if nothing valid is saved (or storage is unavailable). */
export function readStoredLanguage(): Language {
  try {
    const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (isLanguage(stored)) return stored;
  } catch {
    // Storage can be blocked (private mode, policies); fall back to English.
  }
  return "en";
}

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ne: { translation: ne },
  },
  lng: readStoredLanguage(),
  fallbackLng: "en",
  interpolation: { escapeValue: false }, // React already escapes
  initAsync: false, // resources are bundled, so initialise synchronously
});

function syncDocumentLanguage(language: string) {
  document.documentElement.lang = language;
}

i18n.on("languageChanged", (language) => {
  syncDocumentLanguage(language);
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Ignore: the choice just won't be remembered.
  }
});
syncDocumentLanguage(i18n.language);

export default i18n;
