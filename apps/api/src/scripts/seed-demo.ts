import { hashPassword } from "../auth/password";
import { prisma } from "../db/prisma";
import { ensureChartOfAccounts } from "../ledger/accounts";
import { createManualEntry } from "../ledger/service";
import { addDaysToIso, isoDaysAgo, todayIso } from "../lib/dates";
import { createLoan, getLoan, repayLoan } from "../loans/service";
import { createMember } from "../members/service";
import {
  depositToAccount,
  openSavingsAccount,
  runInterest,
  withdrawFromAccount,
} from "../savings/service";

/**
 * Fills an empty database with realistic sample data for demonstrations:
 * three staff logins, members with savings, loans (one overdue), a posted interest
 * run and some ledger entries. Refuses to run twice or in production.
 */

const DEMO_PASSWORD = "Demo@12345678";

const PEOPLE: Array<[string, string, "MALE" | "FEMALE", string]> = [
  ["Ram Bahadur Thapa", "राम बहादुर थापा", "MALE", "Biratnagar-5, Morang"],
  ["Sita Kumari Sharma", "सीता कुमारी शर्मा", "FEMALE", "Itahari-2, Sunsari"],
  ["Hari Prasad Adhikari", "हरि प्रसाद अधिकारी", "MALE", "Dharan-8, Sunsari"],
  ["Gita Devi Rai", "गीता देवी राई", "FEMALE", "Biratnagar-12, Morang"],
  ["Bishnu Maya Limbu", "विष्णु माया लिम्बु", "FEMALE", "Dharan-3, Sunsari"],
  ["Krishna Bahadur Karki", "कृष्ण बहादुर कार्की", "MALE", "Urlabari-3, Morang"],
  ["Laxmi Prasad Koirala", "लक्ष्मी प्रसाद कोइराला", "MALE", "Biratnagar-7, Morang"],
  ["Sunita Basnet", "सुनिता बस्नेत", "FEMALE", "Itahari-6, Sunsari"],
  ["Dil Kumar Magar", "दिल कुमार मगर", "MALE", "Inaruwa-4, Sunsari"],
  ["Parbati Chaudhary", "पार्वती चौधरी", "FEMALE", "Rangeli-2, Morang"],
  ["Narayan Prasad Bhattarai", "नारायण प्रसाद भट्टराई", "MALE", "Biratnagar-9, Morang"],
  ["Anita Gurung", "अनिता गुरुङ", "FEMALE", "Dharan-14, Sunsari"],
];

let seed = 20261209;
const random = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const between = (min: number, max: number) => Math.floor(random() * (max - min + 1)) + min;
const roundTo = (n: number, step: number) => Math.round(n / step) * step;

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Demo data is for development only");
  if ((await prisma.member.count()) > 0) {
    console.warn("The database already has members, so no demo data was added.");
    return;
  }
  await ensureChartOfAccounts(prisma);

  // Staff logins
  const hash = await hashPassword(DEMO_PASSWORD);
  const staff = {} as Record<"admin" | "accountant" | "collector", string>;
  for (const [key, role, name] of [
    ["admin", "ADMIN", "Demo Administrator"],
    ["accountant", "ACCOUNTANT", "Demo Accountant"],
    ["collector", "COLLECTOR", "Demo Collector"],
  ] as const) {
    const user = await prisma.user.upsert({
      where: { email: `${key}@demo.coop` },
      update: {},
      create: { email: `${key}@demo.coop`, passwordHash: hash, fullName: name, role },
    });
    staff[key] = user.id;
  }
  const by = staff.admin;
  const today = todayIso();
  const cutoff = isoDaysAgo(75); // interest is posted up to here; later activity stays open

  // Opening capital and some running costs
  const entry = (
    daysAgo: number,
    description: string,
    debit: string,
    credit: string,
    amount: string,
  ) =>
    createManualEntry(
      {
        date: isoDaysAgo(daysAgo),
        description,
        lines: [
          { account: debit, debit: BigInt(Math.round(Number(amount) * 100)) },
          { account: credit, credit: BigInt(Math.round(Number(amount) * 100)) },
        ],
      },
      by,
    );
  await entry(320, "Share capital collected from members", "1010", "3010", "2500000");
  await entry(290, "Membership and service fees collected", "1010", "4020", "60000");
  for (const [daysAgo, label] of [
    [250, "Kartik"],
    [220, "Mangsir"],
    [190, "Poush"],
    [160, "Magh"],
    [130, "Falgun"],
    [100, "Chaitra"],
    [70, "Baisakh"],
    [40, "Jestha"],
    [10, "Asar"],
  ] as const) {
    await entry(daysAgo, `Office rent - ${label}`, "5020", "1010", "2500");
    await entry(daysAgo, `Staff salaries - ${label}`, "5020", "1010", "6000");
  }

  // Members and their savings accounts
  const members: Array<{
    id: string;
    accountId: string;
    joinedOn: string;
    name: string;
    balance: number;
  }> = [];
  for (const [index, [name, nameNe, gender, address]] of PEOPLE.entries()) {
    const joinedOn = isoDaysAgo(300 - index * 20);
    const member = await createMember({
      fullName: name,
      fullNameNe: nameNe,
      gender,
      dateOfBirth: `${1962 + index * 3}-0${(index % 9) + 1}-1${index % 9}`,
      phone: `98000001${String(index + 1).padStart(2, "0")}`,
      address,
      citizenshipNo: `25-01-75-${10000 + index}`,
      panNo: index % 3 === 0 ? `30${String(1000000 + index * 7919).slice(0, 7)}` : undefined,
      joinedOn,
      nominees: [
        {
          fullName: `${name.split(" ")[0]}'s nominee`,
          relation: index % 2 === 0 ? "Spouse" : "Son",
          phone: undefined,
        },
      ],
    });
    const account = await openSavingsAccount({
      memberId: member.id,
      interestRate: 600 + (index % 3) * 50,
      openedOn: joinedOn,
    });
    members.push({ id: member.id, accountId: account.id, joinedOn, name, balance: 0 });
  }

  const addMonthlyActivity = async (from: string, to: string) => {
    for (const [index, member] of members.entries()) {
      let date = from > addDaysToIso(member.joinedOn, 2) ? from : addDaysToIso(member.joinedOn, 2);
      date = addDaysToIso(date, index % 7);
      let first = from <= member.joinedOn || from === isoDaysAgo(300);
      while (date <= to) {
        const amount = first
          ? roundTo(between(5000, 40000), 500)
          : roundTo(between(1000, 9000), 50);
        await depositToAccount({
          accountId: member.accountId,
          amount: BigInt(amount) * 100n,
          date,
          userId: staff.collector,
        });
        member.balance += amount;
        first = false;
        if ((index === 2 || index === 6) && random() < 0.35 && member.balance > 4000) {
          const out = roundTo(between(500, 2000), 100);
          await withdrawFromAccount({
            accountId: member.accountId,
            amount: BigInt(out) * 100n,
            date,
            userId: staff.accountant,
          });
          member.balance -= out;
        }
        date = addDaysToIso(date, between(26, 33));
      }
    }
  };

  await addMonthlyActivity(isoDaysAgo(300), cutoff);
  await runInterest({ from: isoDaysAgo(300), to: cutoff, dryRun: false, userId: staff.accountant });
  await addMonthlyActivity(addDaysToIso(cutoff, 1), isoDaysAgo(1));
  for (const member of members.slice(0, 4)) {
    await depositToAccount({
      accountId: member.accountId,
      amount: BigInt(between(10, 40) * 100) * 100n,
      date: today,
      userId: staff.collector,
    });
  }

  // Loans: [member index, principal, rate, months, method, days ago, instalments paid]
  const loanPlans: Array<
    [number, number, number, number, "FLAT" | "DECLINING", number, number, string]
  > = [
    [0, 200000, 1300, 12, "FLAT", 160, 99, "Buffalo farm"],
    [1, 150000, 1200, 12, "DECLINING", 130, 2, "Shop stock"],
    [2, 300000, 1400, 24, "DECLINING", 100, 99, "House repair"],
    [3, 80000, 1200, 6, "FLAT", 200, 4, "Tailoring machines"],
    [5, 50000, 1200, 3, "FLAT", 150, 99, "School fees"],
    [6, 120000, 1350, 18, "DECLINING", 45, 1, "Vegetable farming"],
    [7, 60000, 1200, 6, "FLAT", 10, 0, "Medical"],
  ];
  for (const [who, principal, rateBp, termMonths, method, daysAgo, paid, purpose] of loanPlans) {
    const member = members[who];
    if (!member) continue;
    const loan = await createLoan(
      {
        memberId: member.id,
        principal: BigInt(principal) * 100n,
        interestRate: rateBp,
        termMonths,
        method,
        disbursedOn: isoDaysAgo(daysAgo),
        purpose,
      },
      staff.accountant,
    );
    const detail = await getLoan(loan.id);
    let count = 0;
    for (const installment of detail.installments) {
      if (count >= paid || installment.dueDate > today) break;
      await repayLoan({
        loanId: loan.id,
        amount: BigInt(installment.totalDue.replace(".", "")),
        date: installment.dueDate,
        userId: staff.collector,
      });
      count++;
    }
  }
  // One instalment collected today so the dashboard has activity.
  const live = await prisma.loan.findFirst({
    where: { status: "ACTIVE", member: { id: members[2]?.id } },
  });
  if (live)
    await repayLoan({ loanId: live.id, amount: 500000n, date: today, userId: staff.collector });

  console.warn(`Demo data created: ${members.length} members, ${loanPlans.length} loans.`);
  console.warn(
    `Log in with admin@demo.coop, accountant@demo.coop or collector@demo.coop (password ${DEMO_PASSWORD}).`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
