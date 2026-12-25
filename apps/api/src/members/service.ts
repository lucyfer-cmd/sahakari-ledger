import { z } from "zod";
import { prisma } from "../db/prisma";
import { HttpError } from "../errors";
import type { Prisma } from "../generated/prisma/client";
import { isUniqueViolation } from "../lib/db-errors";
import { isoToDbDate, todayIso } from "../lib/dates";
import { isoDateSchema, optionalText, pageSchema } from "../lib/inputs";
import { parseNumberSearch } from "../lib/search";
import { isoDate, money } from "../lib/serialize";

const PHONE_PATTERN = /^[0-9+\-\s]{7,20}$/;

const phoneSchema = z.string().trim().regex(PHONE_PATTERN, "must be a valid phone number");

const optionalPhone = z
  .string()
  .trim()
  .transform((value) => (value === "" ? undefined : value))
  .refine(
    (value) => value === undefined || PHONE_PATTERN.test(value),
    "must be a valid phone number",
  )
  .optional();

const nomineeSchema = z.object({
  fullName: z.string().trim().min(1, "is required").max(100),
  relation: z.string().trim().min(1, "is required").max(50),
  phone: optionalPhone,
});

const memberFields = {
  fullName: z.string().trim().min(2, "is required").max(120),
  fullNameNe: optionalText(120),
  gender: z.enum(["FEMALE", "MALE", "OTHER"]),
  dateOfBirth: isoDateSchema,
  phone: phoneSchema,
  address: z.string().trim().min(2, "is required").max(200),
  citizenshipNo: z.string().trim().min(3, "is required").max(30),
  panNo: z
    .string()
    .trim()
    .transform((value) => (value === "" ? undefined : value))
    .refine((value) => value === undefined || /^\d{9}$/.test(value), "must be 9 digits")
    .optional(),
  joinedOn: isoDateSchema,
};

export const createMemberSchema = z.object({
  ...memberFields,
  nominees: z.array(nomineeSchema).max(5).default([]),
});

export const updateMemberSchema = z
  .object({
    ...memberFields,
    nominees: z.array(nomineeSchema).max(5),
  })
  .partial();

export const listMembersSchema = pageSchema.extend({
  search: z.string().trim().max(100).optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
});

export type CreateMemberInput = z.output<typeof createMemberSchema>;
export type UpdateMemberInput = z.output<typeof updateMemberSchema>;

function checkDates(input: { dateOfBirth?: string; joinedOn?: string }) {
  const today = todayIso();
  const problems: Array<{ field: string; message: string }> = [];
  if (input.dateOfBirth !== undefined && input.dateOfBirth >= today) {
    problems.push({ field: "dateOfBirth", message: "must be in the past" });
  }
  if (input.joinedOn !== undefined && input.joinedOn > today) {
    problems.push({ field: "joinedOn", message: "cannot be in the future" });
  }
  if (problems.length > 0) {
    throw new HttpError(400, "VALIDATION_ERROR", "Some fields are invalid", problems);
  }
}

type MemberRow = Prisma.MemberGetPayload<{ include: { nominees: true } }>;

function serializeMember(member: MemberRow) {
  return {
    id: member.id,
    memberNo: member.memberNo,
    fullName: member.fullName,
    fullNameNe: member.fullNameNe,
    gender: member.gender,
    dateOfBirth: isoDate(member.dateOfBirth),
    phone: member.phone,
    address: member.address,
    citizenshipNo: member.citizenshipNo,
    panNo: member.panNo,
    joinedOn: isoDate(member.joinedOn),
    status: member.status,
    nominees: member.nominees.map((nominee) => ({
      id: nominee.id,
      fullName: nominee.fullName,
      relation: nominee.relation,
      phone: nominee.phone,
    })),
  };
}

export async function listMembers(query: z.output<typeof listMembersSchema>) {
  const { search, status, page, pageSize } = query;
  const parsedNo = search ? parseNumberSearch(search) : null;
  const memberNoMatch =
    parsedNo && (!parsedNo.prefix || parsedNo.prefix === "M")
      ? [{ memberNo: parsedNo.number }]
      : [];

  const where: Prisma.MemberWhereInput = {
    ...(status && { status }),
    ...(search && {
      OR: [
        { fullName: { contains: search, mode: "insensitive" } },
        { fullNameNe: { contains: search } },
        { phone: { contains: search } },
        { citizenshipNo: { contains: search, mode: "insensitive" } },
        ...memberNoMatch,
      ],
    }),
  };

  const [total, rows] = await Promise.all([
    prisma.member.count({ where }),
    prisma.member.findMany({
      where,
      orderBy: { memberNo: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  const ids = rows.map((row) => row.id);
  const [savings, loans] = await Promise.all([
    prisma.savingsAccount.groupBy({
      by: ["memberId"],
      where: { memberId: { in: ids } },
      _sum: { balance: true },
    }),
    prisma.loan.groupBy({
      by: ["memberId"],
      where: { memberId: { in: ids }, status: "ACTIVE" },
      _sum: { principalOutstanding: true },
    }),
  ]);
  const savingsByMember = new Map(savings.map((row) => [row.memberId, row._sum.balance ?? 0n]));
  const loansByMember = new Map(
    loans.map((row) => [row.memberId, row._sum.principalOutstanding ?? 0n]),
  );

  return {
    total,
    page,
    pageSize,
    items: rows.map((member) => ({
      id: member.id,
      memberNo: member.memberNo,
      fullName: member.fullName,
      fullNameNe: member.fullNameNe,
      phone: member.phone,
      address: member.address,
      status: member.status,
      joinedOn: isoDate(member.joinedOn),
      savingsBalance: money(savingsByMember.get(member.id) ?? 0n),
      loanOutstanding: money(loansByMember.get(member.id) ?? 0n),
    })),
  };
}

export async function getMember(id: string) {
  const member = await prisma.member.findUnique({
    where: { id },
    include: {
      nominees: true,
      savingsAccounts: { orderBy: { accountNo: "asc" } },
      loans: { orderBy: { loanNo: "asc" } },
    },
  });
  if (!member) throw new HttpError(404, "NOT_FOUND", "Member not found");

  return {
    ...serializeMember(member),
    savingsAccounts: member.savingsAccounts.map((account) => ({
      id: account.id,
      accountNo: account.accountNo,
      balance: money(account.balance),
      interestRate: (account.interestRateBp / 100).toFixed(2),
      openedOn: isoDate(account.openedOn),
    })),
    loans: member.loans.map((loan) => ({
      id: loan.id,
      loanNo: loan.loanNo,
      principal: money(loan.principal),
      principalOutstanding: money(loan.principalOutstanding),
      status: loan.status,
      method: loan.method,
      disbursedOn: isoDate(loan.disbursedOn),
    })),
  };
}

export async function createMember(input: CreateMemberInput) {
  checkDates(input);

  try {
    const member = await prisma.member.create({
      data: {
        fullName: input.fullName,
        fullNameNe: input.fullNameNe ?? null,
        gender: input.gender,
        dateOfBirth: isoToDbDate(input.dateOfBirth),
        phone: input.phone,
        address: input.address,
        citizenshipNo: input.citizenshipNo,
        panNo: input.panNo ?? null,
        joinedOn: isoToDbDate(input.joinedOn),
        nominees: {
          create: input.nominees.map((nominee) => ({
            fullName: nominee.fullName,
            relation: nominee.relation,
            phone: nominee.phone ?? null,
          })),
        },
      },
      include: { nominees: true },
    });
    return serializeMember(member);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(
        409,
        "DUPLICATE_MEMBER",
        "A member with this citizenship number already exists",
      );
    }
    throw error;
  }
}

export async function updateMember(id: string, input: UpdateMemberInput) {
  checkDates(input);

  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.member.findUnique({ where: { id } });
      if (!existing) throw new HttpError(404, "NOT_FOUND", "Member not found");

      if (input.nominees !== undefined) {
        await tx.nominee.deleteMany({ where: { memberId: id } });
      }

      const member = await tx.member.update({
        where: { id },
        data: {
          ...(input.fullName !== undefined && { fullName: input.fullName }),
          ...("fullNameNe" in input && { fullNameNe: input.fullNameNe ?? null }),
          ...(input.gender !== undefined && { gender: input.gender }),
          ...(input.dateOfBirth !== undefined && { dateOfBirth: isoToDbDate(input.dateOfBirth) }),
          ...(input.phone !== undefined && { phone: input.phone }),
          ...(input.address !== undefined && { address: input.address }),
          ...(input.citizenshipNo !== undefined && { citizenshipNo: input.citizenshipNo }),
          ...("panNo" in input && { panNo: input.panNo ?? null }),
          ...(input.joinedOn !== undefined && { joinedOn: isoToDbDate(input.joinedOn) }),
          ...(input.nominees !== undefined && {
            nominees: {
              create: input.nominees.map((nominee) => ({
                fullName: nominee.fullName,
                relation: nominee.relation,
                phone: nominee.phone ?? null,
              })),
            },
          }),
        },
        include: { nominees: true },
      });
      return serializeMember(member);
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(
        409,
        "DUPLICATE_MEMBER",
        "A member with this citizenship number already exists",
      );
    }
    throw error;
  }
}

export async function setMemberStatus(id: string, status: "ACTIVE" | "INACTIVE") {
  return prisma.$transaction(async (tx) => {
    const member = await tx.member.findUnique({ where: { id }, include: { nominees: true } });
    if (!member) throw new HttpError(404, "NOT_FOUND", "Member not found");

    if (status === "INACTIVE") {
      const [balances, activeLoans] = await Promise.all([
        tx.savingsAccount.aggregate({ where: { memberId: id }, _sum: { balance: true } }),
        tx.loan.count({ where: { memberId: id, status: "ACTIVE" } }),
      ]);
      if ((balances._sum.balance ?? 0n) > 0n || activeLoans > 0) {
        throw new HttpError(
          409,
          "MEMBER_HAS_BALANCES",
          "A member with savings or an active loan cannot be deactivated",
        );
      }
    }

    const updated = await tx.member.update({
      where: { id },
      data: { status },
      include: { nominees: true },
    });
    return serializeMember(updated);
  });
}
