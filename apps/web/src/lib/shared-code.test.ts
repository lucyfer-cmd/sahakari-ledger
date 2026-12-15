import { describe, expect, it } from "vitest";

/**
 * Dates and money are formatted by the same code in the API and the web app.
 * It is copied here (the project has no shared package yet), so this test makes
 * sure the two copies never drift apart.
 */
const read = (files: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(files).map(([path, text]) => [path.split("/").pop() as string, text as string]),
  );

const here = read(
  import.meta.glob("./{money,nepali-numerals,bs-date}.ts", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
);
const api = read(
  import.meta.glob("../../../api/src/utils/{money,nepali-numerals,bs-date}.ts", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
);

describe("code shared with the API", () => {
  it("finds all three files in both apps", () => {
    expect(Object.keys(here).sort()).toEqual(["bs-date.ts", "money.ts", "nepali-numerals.ts"]);
    expect(Object.keys(api).sort()).toEqual(["bs-date.ts", "money.ts", "nepali-numerals.ts"]);
  });

  for (const file of ["money.ts", "nepali-numerals.ts", "bs-date.ts"]) {
    it(`${file} is identical in both apps`, () => {
      expect(here[file]).toBe(api[file]);
    });
  }
});
