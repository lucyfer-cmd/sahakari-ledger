import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../db/prisma";
import {
  api,
  createMember,
  createUser,
  daysAgo,
  deposit,
  hasDatabase,
  memberPayload,
  openAccount,
  resetDatabase,
  type TestUser,
} from "../test/helpers";

describe.skipIf(!hasDatabase)("members API", () => {
  let admin: TestUser;
  let collector: TestUser;

  beforeEach(async () => {
    await resetDatabase();
    admin = await createUser("ADMIN");
    collector = await createUser("COLLECTOR");
  });
  afterAll(() => prisma.$disconnect());

  it("registers a member with a nominee and returns dates unchanged", async () => {
    const res = await api()
      .post("/api/members")
      .set("Cookie", admin.cookie)
      .send(memberPayload({ fullName: "Sita Sharma" }));

    expect(res.status).toBe(201);
    expect(res.body.member).toMatchObject({
      memberNo: 1,
      fullName: "Sita Sharma",
      dateOfBirth: "1990-05-15",
      status: "ACTIVE",
      panNo: null,
    });
    expect(res.body.member.nominees).toHaveLength(1);
    expect(res.body.member.nominees[0]).toMatchObject({
      fullName: "Nominee One",
      relation: "Spouse",
    });
  });

  it("numbers members in order", async () => {
    const first = await createMember(admin);
    const second = await createMember(admin);
    expect([first.memberNo, second.memberNo]).toEqual([1, 2]);
  });

  it("explains every invalid field", async () => {
    const res = await api()
      .post("/api/members")
      .set("Cookie", admin.cookie)
      .send(
        memberPayload({
          fullName: "",
          phone: "abc",
          panNo: "123",
          dateOfBirth: daysAgo(-5),
          joinedOn: daysAgo(-5),
          gender: "UNKNOWN",
        }),
      );

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    const fields = res.body.error.details.map((d: { field: string }) => d.field);
    expect(fields).toEqual(expect.arrayContaining(["fullName", "phone", "panNo", "gender"]));
  });

  it("rejects a date of birth or join date in the future", async () => {
    const res = await api()
      .post("/api/members")
      .set("Cookie", admin.cookie)
      .send(memberPayload({ dateOfBirth: daysAgo(-1), joinedOn: daysAgo(-1) }));

    expect(res.status).toBe(400);
    const fields = res.body.error.details.map((d: { field: string }) => d.field);
    expect(fields).toEqual(expect.arrayContaining(["dateOfBirth", "joinedOn"]));
  });

  it("refuses a duplicate citizenship number", async () => {
    await createMember(admin, { citizenshipNo: "25-01-70-99999" });
    const res = await api()
      .post("/api/members")
      .set("Cookie", admin.cookie)
      .send(memberPayload({ citizenshipNo: "25-01-70-99999" }));

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("DUPLICATE_MEMBER");
  });

  it("lists, searches and pages", async () => {
    await createMember(admin, { fullName: "Ram Bahadur Thapa", phone: "9841111111" });
    await createMember(admin, { fullName: "Sita Kumari Sharma", phone: "9842222222" });
    await createMember(admin, { fullName: "Hari Prasad Adhikari", phone: "9843333333" });

    const all = await api().get("/api/members").set("Cookie", collector.cookie);
    expect(all.status).toBe(200);
    expect(all.body.total).toBe(3);
    expect(all.body.items.map((m: { memberNo: number }) => m.memberNo)).toEqual([3, 2, 1]);
    expect(all.body.items[0]).toMatchObject({ savingsBalance: "0.00", loanOutstanding: "0.00" });

    const byName = await api().get("/api/members?search=sharma").set("Cookie", admin.cookie);
    expect(byName.body.items.map((m: { fullName: string }) => m.fullName)).toEqual([
      "Sita Kumari Sharma",
    ]);

    const byPhone = await api().get("/api/members?search=9843").set("Cookie", admin.cookie);
    expect(byPhone.body.total).toBe(1);

    const byNumber = await api().get("/api/members?search=1").set("Cookie", admin.cookie);
    expect(byNumber.body.items.some((m: { memberNo: number }) => m.memberNo === 1)).toBe(true);

    const page = await api().get("/api/members?page=2&pageSize=2").set("Cookie", admin.cookie);
    expect(page.body.items).toHaveLength(1);
    expect(page.body.total).toBe(3);
  });

  it("shows savings and loan totals in the list", async () => {
    const member = await createMember(admin);
    const account = await openAccount(admin, member.id);
    await deposit(admin, account.id, "2500.50");

    const res = await api().get("/api/members").set("Cookie", admin.cookie);
    expect(res.body.items[0].savingsBalance).toBe("2500.50");
  });

  it("returns a member's full profile, or 404 / 400 for bad ids", async () => {
    const member = await createMember(admin);
    const account = await openAccount(admin, member.id, "7.25");

    const res = await api().get(`/api/members/${member.id}`).set("Cookie", collector.cookie);
    expect(res.status).toBe(200);
    expect(res.body.member.savingsAccounts).toEqual([
      expect.objectContaining({ id: account.id, interestRate: "7.25", balance: "0.00" }),
    ]);

    const missing = await api()
      .get("/api/members/3f2b8d3e-3f2b-4d3e-8f2b-3f2b8d3e3f2b")
      .set("Cookie", admin.cookie);
    expect(missing.status).toBe(404);
    const malformed = await api().get("/api/members/not-an-id").set("Cookie", admin.cookie);
    expect(malformed.status).toBe(400);
  });

  it("lets managers edit a member and replace nominees; collectors cannot", async () => {
    const member = await createMember(admin);

    const forbidden = await api()
      .patch(`/api/members/${member.id}`)
      .set("Cookie", collector.cookie)
      .send({ phone: "9811111111" });
    expect(forbidden.status).toBe(403);

    const res = await api()
      .patch(`/api/members/${member.id}`)
      .set("Cookie", admin.cookie)
      .send({
        phone: "9811111111",
        nominees: [
          { fullName: "New Nominee", relation: "Son" },
          { fullName: "Second", relation: "Daughter" },
        ],
      });
    expect(res.status).toBe(200);
    expect(res.body.member.phone).toBe("9811111111");
    expect(res.body.member.nominees.map((n: { fullName: string }) => n.fullName).sort()).toEqual([
      "New Nominee",
      "Second",
    ]);

    const untouched = await api()
      .patch(`/api/members/${member.id}`)
      .set("Cookie", admin.cookie)
      .send({ address: "Itahari-2" });
    expect(untouched.body.member.nominees).toHaveLength(2);
  });

  it("will not let an edit reuse another member's citizenship number", async () => {
    await createMember(admin, { citizenshipNo: "AAA-111" });
    const other = await createMember(admin, { citizenshipNo: "BBB-222" });

    const res = await api()
      .patch(`/api/members/${other.id}`)
      .set("Cookie", admin.cookie)
      .send({ citizenshipNo: "AAA-111" });
    expect(res.status).toBe(409);
  });

  it("deactivates a member only when nothing is owed or held", async () => {
    const member = await createMember(admin);
    const account = await openAccount(admin, member.id);
    await deposit(admin, account.id, "100");

    const blocked = await api()
      .post(`/api/members/${member.id}/status`)
      .set("Cookie", admin.cookie)
      .send({ status: "INACTIVE" });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe("MEMBER_HAS_BALANCES");

    const empty = await createMember(admin);
    const ok = await api()
      .post(`/api/members/${empty.id}/status`)
      .set("Cookie", admin.cookie)
      .send({ status: "INACTIVE" });
    expect(ok.status).toBe(200);
    expect(ok.body.member.status).toBe("INACTIVE");

    const back = await api()
      .post(`/api/members/${empty.id}/status`)
      .set("Cookie", admin.cookie)
      .send({ status: "ACTIVE" });
    expect(back.body.member.status).toBe("ACTIVE");
  });
});
