import type { Request, Response, NextFunction } from "express";

export class APIError extends Error {
  status: number;
  constructor(message: string, name: string, status: number) {
    super(message);
    this.name = name;
    this.status = status;
  }
}

export const errorHandler = (
  err: APIError,
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  console.error(`${err.name} ${err.message} ${err.status}`);
  return res.status(err.status || 500).json({ error: err.message });
};
