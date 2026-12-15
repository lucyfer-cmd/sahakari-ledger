import { dbDateToIso } from "./dates";
import { paisaToDecimalString } from "../utils/money";

/** Money leaves the API as an exact decimal string such as "1234.56". */
export const money = (paisa: bigint): string => paisaToDecimalString(paisa);

/** Dates leave the API as "YYYY-MM-DD" (Gregorian). */
export const isoDate = (date: Date): string => dbDateToIso(date);

export const percent = (basisPoints: number): string => (basisPoints / 100).toFixed(2);
