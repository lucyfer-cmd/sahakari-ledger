import { Router } from "express";
import { userIdOf } from "../auth/context";
import { requireRole } from "../auth/middleware";
import { MANAGER_ROLES } from "../auth/roles";
import { idSchema } from "../lib/inputs";
import {
  createLoan,
  createLoanSchema,
  getLoan,
  listLoans,
  listLoansSchema,
  previewLoan,
  previewLoanSchema,
  repaymentSchema,
  repayLoan,
} from "../loans/service";
import { parseOrThrow } from "../validation";

export const loansRouter = Router();

const managers = requireRole(...MANAGER_ROLES);

loansRouter.get("/", async (req, res) => {
  res.json(await listLoans(parseOrThrow(listLoansSchema, req.query)));
});

loansRouter.post("/preview", managers, (req, res) => {
  res.json({ preview: previewLoan(parseOrThrow(previewLoanSchema, req.body)) });
});

loansRouter.post("/", managers, async (req, res) => {
  const loan = await createLoan(parseOrThrow(createLoanSchema, req.body), userIdOf(req));
  res.status(201).json({ loan });
});

loansRouter.get("/:id", async (req, res) => {
  res.json({ loan: await getLoan(parseOrThrow(idSchema, req.params.id)) });
});

// Collectors may collect instalments.
loansRouter.post("/:id/payments", async (req, res) => {
  const payment = await repayLoan({
    loanId: parseOrThrow(idSchema, req.params.id),
    ...parseOrThrow(repaymentSchema, req.body),
    userId: userIdOf(req),
  });
  res.status(201).json({ payment });
});
