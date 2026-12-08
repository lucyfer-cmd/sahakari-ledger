import { describe, expect, it } from "vitest";
import { getDummyHash, hashPassword, passwordSchema, verifyPassword } from "./password";

describe("password hashing", () => {
  it("verifies the right password and rejects a wrong one", async () => {
    const hash = await hashPassword("a-long-password-123");

    expect(hash).not.toContain("a-long-password-123");
    expect(await verifyPassword("a-long-password-123", hash)).toBe(true);
    expect(await verifyPassword("a-long-password-124", hash)).toBe(false);
  });

  it("gives different hashes for the same password (salted)", async () => {
    const [a, b] = await Promise.all([
      hashPassword("same-password-1"),
      hashPassword("same-password-1"),
    ]);
    expect(a).not.toBe(b);
  });

  it("provides a dummy hash that no ordinary password matches", async () => {
    const dummy = await getDummyHash();
    expect(await verifyPassword("password", dummy)).toBe(false);
    expect(await getDummyHash()).toBe(dummy);
  });
}, 20_000);

describe("passwordSchema", () => {
  it("accepts a reasonable password", () => {
    expect(passwordSchema.safeParse("long-enough-1").success).toBe(true);
  });

  it("rejects short passwords", () => {
    expect(passwordSchema.safeParse("short").success).toBe(false);
    expect(passwordSchema.safeParse("123456789").success).toBe(false);
  });

  it("rejects passwords over 72 bytes, counting Nepali characters by bytes", () => {
    expect(passwordSchema.safeParse("a".repeat(72)).success).toBe(true);
    expect(passwordSchema.safeParse("a".repeat(73)).success).toBe(false);
    // 30 Devanagari letters are 90 bytes in UTF-8 even though they are only 30 characters.
    expect(passwordSchema.safeParse("क".repeat(30)).success).toBe(false);
    expect(passwordSchema.safeParse("क".repeat(24)).success).toBe(true);
  });
});
