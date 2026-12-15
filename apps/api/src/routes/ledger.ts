import { Router } from "express";
import { userIdOf } from "../auth/context";
import {
  createManualEntry,
  listJournalEntries,
  listJournalSchema,
  listLedgerAccounts,
  manualJournalSchema,
} from "../ledger/service";
import { parseOrThrow } from "../validation";

export const ledgerRouter = Router();

ledgerRouter.get("/accounts", async (_req, res) => {
  res.json({ accounts: await listLedgerAccounts() });
});

ledgerRouter.get("/journal", async (req, res) => {
  res.json(await listJournalEntries(parseOrThrow(listJournalSchema, req.query)));
});

ledgerRouter.post("/journal", async (req, res) => {
  const entry = await createManualEntry(parseOrThrow(manualJournalSchema, req.body), userIdOf(req));
  res.status(201).json({ entry });
});
