import type { Request, Response, NextFunction } from "express";
import { auth } from "../auth.ts";
import { APIError } from "./errorHandler.ts";

export type AuthUser = typeof auth.$Infer.Session.user;
export type AuthSession = typeof auth.$Infer.Session.session;

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
  session?: AuthSession;
}

export const requireAuth = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) => {
  const session = await auth.api.getSession({ headers: req.headers });

  if (!session) {
    return next(new APIError("Not authorized", "AuthenticationError", 401));
  }
  req.user = session.user;
  req.session = session.session;
  return next();
};

export const requireRole = (requiredRole: string) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    if (req.user.role !== requiredRole) {
      return res
        .status(403)
        .json({ error: `Forbidden: Requires ${requiredRole} role` });
    }
    return next();
  };
};
