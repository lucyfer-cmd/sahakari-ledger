import { z } from "zod";
import { adToBs, parseAdDate } from "../utils/bs-date";
import { parseNpr } from "../utils/money";

/** "2026-12-09": a real date that the BS calendar table covers. */
export const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "must be a date like 2026-12-09")
  .refine((text) => {
    try {
      adToBs(parseAdDate(text));
      return true;
    } catch {
      return false;
    }
  }, "must be a real date between 1943-04-14 and 2034-04-13");

/** A money amount as text: "1500" or "1500.50" (never a JSON number). Greater than zero. */
export const amountSchema = z
  .string()
  .trim()
  .regex(/^\d{1,13}(\.\d{1,2})?$/, "must be an amount like 1500 or 1500.50")
  .transform((text) => parseNpr(text))
  .refine((paisa) => paisa > 0n, "must be greater than zero");

/** A yearly percentage as text, such as "12" or "7.25". Returned as basis points (7.25% = 725). */
export const ratePercentSchema = z
  .string()
  .trim()
  .regex(/^\d{1,3}(\.\d{1,2})?$/, "must be a percentage like 12 or 7.25")
  .transform((text) => {
    const [whole = "0", fraction = ""] = text.split(".");
    return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  })
  .refine((basisPoints) => basisPoints <= 10_000, "must be at most 100");

export const idSchema = z.uuid("must be a valid id");

export const pageSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `must be at most ${max} characters`)
    .transform((value) => (value === "" ? undefined : value))
    .optional();
