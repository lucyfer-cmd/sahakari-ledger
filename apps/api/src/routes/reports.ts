import { Router } from "express";
import { z } from "zod";
import { idSchema, isoDateSchema } from "../lib/inputs";
import {
  dailyCollection,
  dashboardSummary,
  loanAging,
  memberStatement,
  trialBalance,
} from "../reports/service";
import { parseOrThrow } from "../validation";

export const reportsRouter = Router();

reportsRouter.get("/trial-balance", async (req, res) => {
  const { asOf } = parseOrThrow(z.object({ asOf: isoDateSchema.optional() }), req.query);
  res.json({ report: await trialBalance(asOf) });
});

reportsRouter.get("/daily-collection", async (req, res) => {
  const { date } = parseOrThrow(z.object({ date: isoDateSchema.optional() }), req.query);
  res.json({ report: await dailyCollection(date) });
});

reportsRouter.get("/loan-aging", async (_req, res) => {
  res.json({ report: await loanAging() });
});

reportsRouter.get("/member-statement/:memberId", async (req, res) => {
  res.json({ report: await memberStatement(parseOrThrow(idSchema, req.params.memberId)) });
});

export const dashboardRouter = Router();

dashboardRouter.get("/", async (_req, res) => {
  res.json({ summary: await dashboardSummary() });
});
