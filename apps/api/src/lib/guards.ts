import { HttpError } from "../errors";
import { todayDbDate } from "./dates";

/** Reject dates after today (in Nepal) with a consistent field-level 400 validation error. */
export function assertNotFuture(date: Date, field = "date", today: Date = todayDbDate()): void {
  if (date.getTime() > today.getTime()) {
    throw new HttpError(400, "VALIDATION_ERROR", "Some fields are invalid", [
      { field, message: "cannot be in the future" },
    ]);
  }
}
