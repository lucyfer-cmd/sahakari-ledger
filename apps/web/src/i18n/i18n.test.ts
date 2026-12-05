import { afterEach, describe, expect, it } from "vitest";
import { en } from "./en";
import { LANGUAGE_STORAGE_KEY, readStoredLanguage } from "./index";
import { ne } from "./ne";

function flatten(object: object, prefix = ""): Record<string, string> {
  return Object.entries(object).reduce<Record<string, string>>((result, [key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") result[path] = value;
    else Object.assign(result, flatten(value as object, path));
    return result;
  }, {});
}

describe("translations", () => {
  it("has the same keys in English and Nepali, with no empty text", () => {
    const english = flatten(en);
    const nepali = flatten(ne);

    expect(Object.keys(nepali).sort()).toEqual(Object.keys(english).sort());
    for (const text of [...Object.values(english), ...Object.values(nepali)]) {
      expect(text.trim()).not.toBe("");
    }
  });
});

describe("readStoredLanguage", () => {
  afterEach(() => localStorage.clear());

  it("defaults to English", () => {
    expect(readStoredLanguage()).toBe("en");
  });

  it("returns a saved language", () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, "ne");
    expect(readStoredLanguage()).toBe("ne");
  });

  it("ignores an unknown saved value", () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, "fr");
    expect(readStoredLanguage()).toBe("en");
  });
});
