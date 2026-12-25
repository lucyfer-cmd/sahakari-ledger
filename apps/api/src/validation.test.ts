import { describe, expect, it } from "vitest";
import { z } from "zod";
import { HttpError } from "./errors";
import { parseOrThrow } from "./validation";

const schema = z.object({
  name: z.string().min(1, "is required"),
  address: z.object({ ward: z.number().int().positive("must be positive") }),
});

describe("parseOrThrow", () => {
  it("returns the parsed data when it is valid", () => {
    const data = { name: "Sita", address: { ward: 4 } };
    expect(parseOrThrow(schema, data)).toEqual(data);
  });

  it("throws a 400 with one entry per invalid field", () => {
    let error: unknown;
    try {
      parseOrThrow(schema, { name: "", address: { ward: -1 } });
    } catch (err) {
      error = err;
    }

    expect(error).toBeInstanceOf(HttpError);
    const httpError = error as HttpError;
    expect(httpError.status).toBe(400);
    expect(httpError.code).toBe("VALIDATION_ERROR");
    expect(httpError.details).toEqual([
      { field: "name", message: "is required" },
      { field: "address.ward", message: "must be positive" },
    ]);
  });
});

describe("HttpError", () => {
  it("keeps status, code, message and details", () => {
    const error = new HttpError(409, "CONFLICT", "Already exists", { field: "email" });

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("HttpError");
    expect(error.status).toBe(409);
    expect(error.code).toBe("CONFLICT");
    expect(error.message).toBe("Already exists");
    expect(error.details).toEqual({ field: "email" });
  });
});
