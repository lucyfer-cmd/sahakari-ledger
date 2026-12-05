import type { Translation } from "./en";

// Makes t("...") keys type-checked against the English file.
declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "translation";
    resources: { translation: Translation };
  }
}
