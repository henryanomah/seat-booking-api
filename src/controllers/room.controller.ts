import type { NextFunction, Response } from "express";
import { and, asc, eq, gt, lt } from "drizzle-orm";
import { db } from "../db/connection.ts";
import { reservationsTable } from "../db/schema/reservation.ts";
import { roomClosureTable, roomsTable } from "../db/schema/room.ts";
import type { AuthenticatedRequest } from "../middleware/auth.middleware.ts";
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

export const createRoomClosure = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params as { id: string };
    const { startTime, endTime, reason } = req.body as {
      startTime: Date;
      endTime: Date;
      reason: string;
    };

    const closure = await db.transaction(async (tx) => {
      const [lockedRoom] = await tx
        .select({ id: roomsTable.id })
        .from(roomsTable)
        .where(eq(roomsTable.id, id))
        .for("update");

      if (!lockedRoom) {
        throw new APIError("Room not found", "NotFoundError", 404);
      }

      const conflictingReservations = await tx
        .select({ id: reservationsTable.id })
        .from(reservationsTable)
        .where(
          and(
            eq(reservationsTable.roomId, id),
            eq(reservationsTable.status, "confirmed"),
            lt(reservationsTable.startTime, endTime),
            gt(reservationsTable.endTime, startTime),
          ),
        );

      if (conflictingReservations.length > 0) {
        throw new APIError(
          `Cannot close room: ${conflictingReservations.length} confirmed reservation(s) overlap this interval`,
          "ClosureConflictError",
          409,
        );
      }

      const [newClosure] = await tx
        .insert(roomClosureTable)
        .values({
          roomId: id,
          startTime,
          endTime,
          reason,
        })
        .returning();

      return newClosure;
    });

    return res.status(201).json({
      message: "Room closure scheduled",
      data: closure,
    });
  } catch (error) {
    next(error);
  }
};

export const getRoomClosures = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params as { id: string };

    const [room] = await db
      .select({ id: roomsTable.id })
      .from(roomsTable)
      .where(eq(roomsTable.id, id));

    if (!room) {
      return next(new APIError("Room not found", "NotFoundError", 404));
    }

    const closures = await db
      .select()
      .from(roomClosureTable)
      .where(eq(roomClosureTable.roomId, id))
      .orderBy(asc(roomClosureTable.startTime));

    return res.status(200).json({ data: closures });
  } catch (error) {
    next(error);
  }
};

export const deleteRoomClosure = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id, closureId } = req.params as { id: string; closureId: string };

    const [deleted] = await db
      .delete(roomClosureTable)
      .where(
        and(eq(roomClosureTable.id, closureId), eq(roomClosureTable.roomId, id)),
      )
      .returning();

    if (!deleted) {
      return next(new APIError("Room closure not found", "NotFoundError", 404));
    }

    return res.status(200).json({
      message: "Room closure removed",
      data: deleted,
    });
  } catch (error) {
    next(error);
  }
};
