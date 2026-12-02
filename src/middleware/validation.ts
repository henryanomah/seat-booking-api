import type { Request, Response, NextFunction } from "express";
import { ZodError, type ZodType } from "zod";
import type { AuthenticatedRequest } from "./auth.middleware.ts";

const formatZodError = (error: ZodError) => ({
  error: "Validation error",
  details: error.issues.map((err) => ({
    field: err.path.join("."),
    message: err.message,
  })),
});
//zod schema validation whose output type is T
export const validateBody = <T>(schema: ZodType<T>) => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json(formatZodError(error));
      }
      next(error);
    }
  };
};
export const validateParams = <T extends Record<string, string>>(
  schema: ZodType<T>,
) => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      req.params = schema.parse(req.params);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json(formatZodError(error));
      }
      next(error);
    }
  };
};

export const validateQuery = <T>(schema: ZodType<T>) => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      res.locals.query = schema.parse(req.query);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json(formatZodError(error));
      }
      next(error);
    }
  };
};
