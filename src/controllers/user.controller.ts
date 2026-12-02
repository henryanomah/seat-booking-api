import type { NextFunction, Response } from "express";
import { eq } from "drizzle-orm";
import { db } from "../db/connection.ts";
import { user } from "../db/schema/userauth.ts";
import type { AuthenticatedRequest } from "../middleware/auth.middleware.ts";
import { APIError } from "../middleware/errorHandler.ts";

export const getUsers = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const users = await db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
      })
      .from(user);

    return res.status(200).json({ data: users });
  } catch (error) {
    next(error);
  }
};

export const updateUserRole = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params as { id: string };
    const { role } = req.body as { role: "student" | "staff" };

    if (id === req.user?.id && role !== "staff") {
      return next(
        new APIError(
          "You cannot demote your own account",
          "BadRequestError",
          400,
        ),
      );
    }

    const [updatedUser] = await db
      .update(user)
      .set({ role })
      .where(eq(user.id, id))
      .returning({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      });

    if (!updatedUser) {
      return next(new APIError("User not found", "NotFoundError", 404));
    }

    return res.status(200).json({
      message: "User role updated",
      data: updatedUser,
    });
  } catch (error) {
    next(error);
  }
};
