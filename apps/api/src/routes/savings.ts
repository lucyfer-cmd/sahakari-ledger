import { Router } from "express";
import { userIdOf } from "../auth/context";
import { requireRole } from "../auth/middleware";
import { MANAGER_ROLES } from "../auth/roles";
import { idSchema } from "../lib/inputs";
import {
  depositToAccount,
  getSavingsAccount,
  interestPeriodSchema,
  listAccountsSchema,
  listInterestRuns,
  listSavingsAccounts,
  openAccountSchema,
  openSavingsAccount,
  runInterest,
  transactionSchema,
  withdrawFromAccount,
} from "../savings/service";
import { parseOrThrow } from "../validation";

export const savingsRouter = Router();

const managers = requireRole(...MANAGER_ROLES);

savingsRouter.get("/accounts", async (req, res) => {
  res.json(await listSavingsAccounts(parseOrThrow(listAccountsSchema, req.query)));
});

savingsRouter.post("/accounts", managers, async (req, res) => {
  const account = await openSavingsAccount(parseOrThrow(openAccountSchema, req.body));
  res.status(201).json({ account });
});

savingsRouter.get("/accounts/:id", async (req, res) => {
  res.json({ account: await getSavingsAccount(parseOrThrow(idSchema, req.params.id)) });
});

// Collectors may take deposits; only managers may pay money out.
savingsRouter.post("/accounts/:id/deposit", async (req, res) => {
  const transaction = await depositToAccount({
    accountId: parseOrThrow(idSchema, req.params.id),
    ...parseOrThrow(transactionSchema, req.body),
    userId: userIdOf(req),
  });
  res.status(201).json({ transaction });
});

savingsRouter.post("/accounts/:id/withdraw", managers, async (req, res) => {
  const transaction = await withdrawFromAccount({
    accountId: parseOrThrow(idSchema, req.params.id),
    ...parseOrThrow(transactionSchema, req.body),
    userId: userIdOf(req),
  });
  res.status(201).json({ transaction });
});

savingsRouter.get("/interest/runs", managers, async (_req, res) => {
  res.json({ runs: await listInterestRuns() });
});

savingsRouter.post("/interest/preview", managers, async (req, res) => {
  const period = parseOrThrow(interestPeriodSchema, req.body);
  res.json({ result: await runInterest({ ...period, dryRun: true, userId: userIdOf(req) }) });
});

savingsRouter.post("/interest/post", managers, async (req, res) => {
  const period = parseOrThrow(interestPeriodSchema, req.body);
  res
    .status(201)
    .json({ result: await runInterest({ ...period, dryRun: false, userId: userIdOf(req) }) });
});
