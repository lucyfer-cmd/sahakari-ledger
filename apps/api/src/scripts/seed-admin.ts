import { z } from "zod";
import { hashPassword, passwordSchema } from "../auth/password";
import { ensureChartOfAccounts } from "../ledger/accounts";
import { prisma } from "../db/prisma";

const seedSchema = z.object({
  ADMIN_EMAIL: z.string().trim().toLowerCase().pipe(z.email("must be a valid email address")),
  ADMIN_PASSWORD: passwordSchema,
  ADMIN_NAME: z.string().trim().min(1).default("Administrator"),
});

async function main() {
  await ensureChartOfAccounts(prisma);
  console.warn("Chart of accounts is ready.");

  const parsed = seedSchema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`);
    console.error(`Cannot create the admin user:\n${problems.join("\n")}`);
    process.exitCode = 1;
    return;
  }
  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password, ADMIN_NAME: fullName } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.warn(`A user with email ${email} already exists. Nothing changed.`);
    return;
  }

  await prisma.user.create({
    data: { email, passwordHash: await hashPassword(password), fullName, role: "ADMIN" },
  });
  console.warn(`Created admin user ${email}. You can now sign in.`);
}

main()
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
