import { Router } from "express";
import { z } from "zod";
import { getUsers, updateUserRole } from "../controllers/user.controller.ts";
import { requireAuth, requireRole } from "../middleware/auth.middleware.ts";
import { validateBody, validateParams } from "../middleware/validation.ts";

export const userRouter = Router();

const updateRoleSchema = z.object({
  role: z.enum(["student", "staff"]),
});

userRouter.get("/", requireAuth, requireRole("staff"), getUsers);

userRouter.patch(
  "/:id/role",
  requireAuth,
  requireRole("staff"),
  validateParams(z.object({ id: z.string().min(1, "Invalid user ID") })),
  validateBody(updateRoleSchema),
  updateUserRole,
);
