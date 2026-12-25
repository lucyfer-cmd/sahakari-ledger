import { describe, expect, it } from "vitest";
import { createMemberSchema, listMembersSchema, updateMemberSchema } from "./service";

describe("createMemberSchema", () => {
  const validMember = {
    fullName: "Sita Sharma",
    fullNameNe: "  सीता शर्मा  ",
    gender: "FEMALE",
    dateOfBirth: "1995-05-14",
    phone: " 9841-123456 ",
    address: "Pokhara-8, Kaski",
    citizenshipNo: "33-01-75-12345",
    panNo: " 123456789 ",
    joinedOn: "2026-12-09",
  };

  it("trims fields, defaults nominees to empty and turns blank optional fields into undefined", () => {
    const parsed = createMemberSchema.parse({
      ...validMember,
      fullNameNe: "   ",
      panNo: "  ",
    });

    expect(parsed.fullNameNe).toBeUndefined();
    expect(parsed.panNo).toBeUndefined();
    expect(parsed.phone).toBe("9841-123456");
    expect(parsed.nominees).toEqual([]);
  });

  it("rejects invalid phone numbers, PAN numbers and more than 5 nominees", () => {
    expect(createMemberSchema.safeParse({ ...validMember, phone: "123" }).success).toBe(false);
    expect(createMemberSchema.safeParse({ ...validMember, panNo: "12345" }).success).toBe(false);
    expect(
      createMemberSchema.safeParse({
        ...validMember,
        nominees: Array.from({ length: 6 }, (_, i) => ({
          fullName: `Nominee ${i}`,
          relation: "Sibling",
        })),
      }).success,
    ).toBe(false);
  });
});

describe("updateMemberSchema and listMembersSchema", () => {
  it("allows partial updates while still validating provided fields", () => {
    expect(updateMemberSchema.parse({ address: "Kathmandu-10" })).toEqual({
      address: "Kathmandu-10",
    });
    expect(updateMemberSchema.safeParse({ panNo: "bad-pan" }).success).toBe(false);
  });

  it("parses search and status filters alongside pagination defaults", () => {
    expect(listMembersSchema.parse({ search: "  M-0007 ", status: "ACTIVE" })).toEqual({
      page: 1,
      pageSize: 20,
      search: "M-0007",
      status: "ACTIVE",
    });
  });
});
