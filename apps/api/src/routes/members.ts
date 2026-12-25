import { Router } from "express";
import { z } from "zod";
import { requireRole } from "../auth/middleware";
import { MANAGER_ROLES } from "../auth/roles";
import { idSchema } from "../lib/inputs";
import {
  createMember,
  createMemberSchema,
  getMember,
  listMembers,
  listMembersSchema,
  setMemberStatus,
  updateMember,
  updateMemberSchema,
} from "../members/service";
import { parseOrThrow } from "../validation";

export const membersRouter = Router();

const managers = requireRole(...MANAGER_ROLES);

membersRouter.get("/", async (req, res) => {
  res.json(await listMembers(parseOrThrow(listMembersSchema, req.query)));
});

membersRouter.post("/", async (req, res) => {
  const member = await createMember(parseOrThrow(createMemberSchema, req.body));
  res.status(201).json({ member });
});

membersRouter.get("/:id", async (req, res) => {
  res.json({ member: await getMember(parseOrThrow(idSchema, req.params.id)) });
});

membersRouter.patch("/:id", managers, async (req, res) => {
  const member = await updateMember(
    parseOrThrow(idSchema, req.params.id),
    parseOrThrow(updateMemberSchema, req.body),
  );
  res.json({ member });
});

membersRouter.post("/:id/status", managers, async (req, res) => {
  const { status } = parseOrThrow(z.object({ status: z.enum(["ACTIVE", "INACTIVE"]) }), req.body);
  res.json({ member: await setMemberStatus(parseOrThrow(idSchema, req.params.id), status) });
});
