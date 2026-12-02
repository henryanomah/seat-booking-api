import type { NextFunction, Response } from "express";
import { db } from "../db/connection.ts";
import { roomsTable } from "../db/schema/room.ts";
import type { AuthenticatedRequest } from "../middleware/auth.middleware.ts";
import { eq } from "drizzle-orm";
import { APIError } from "../middleware/errorHandler.ts";
import { getRoomAvailabilityForInterval } from "../services/availability.service.ts";

export const createRoom = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const roomsToInsert = Array.isArray(req.body) ? req.body : [req.body];
    const createdRooms = await db
      .insert(roomsTable)
      .values(roomsToInsert)
      .returning();

    return res.status(201).json({
      message: `${createdRooms.length} room(s) created successfully`,
      data: Array.isArray(req.body) ? createdRooms : createdRooms[0],
    });
  } catch (error) {
    next(error);
  }
};

export const getRooms = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const rooms = await db.query.roomsTable.findMany();
    return res.status(200).json({
      data: rooms,
    });
  } catch (error) {
    next(error);
  }
};

export const updateRoom = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params as { id: string };

    const [updatedRoom] = await db
      .update(roomsTable)
      .set(req.body)
      .where(eq(roomsTable.id, id))
      .returning();

    if (!updatedRoom) {
      return next(new APIError("Room not found", "NotFoundError", 404));
    }

    return res.status(200).json({ data: updatedRoom });
  } catch (error) {
    next(error);
  }
};

export const getRoomAvailability = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params as { id: string };
    const { start, end } = res.locals.query as { start: Date; end: Date };

    const availability = await getRoomAvailabilityForInterval(
      db,
      id,
      start,
      end,
    );

    return res.status(200).json({ data: availability });
  } catch (error) {
    next(error);
  }
};
