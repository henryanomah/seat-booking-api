import type { NextFunction, Response } from "express";
import { eq } from "drizzle-orm";
import { db } from "../db/connection.ts";
import { reservationsTable } from "../db/schema/reservation.ts";
import { roomsTable } from "../db/schema/room.ts";
import type { AuthenticatedRequest } from "../middleware/auth.middleware.ts";
import { APIError } from "../middleware/errorHandler.ts";
import { getRoomAvailabilityForInterval } from "../services/availability.service.ts";

export const reserveSeat = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user!.id;
    const { roomId, startTime, endTime, seatReserved } = req.body as {
      roomId: string;
      startTime: Date;
      endTime: Date;
      seatReserved: number;
    };

    const reservation = await db.transaction(async (tx) => {
      // Serialize concurrent bookings for the same room
      const [lockedRoom] = await tx
        .select({ id: roomsTable.id })
        .from(roomsTable)
        .where(eq(roomsTable.id, roomId))
        .for("update");

      if (!lockedRoom) {
        throw new APIError("Room not found", "NotFoundError", 404);
      }

      const availability = await getRoomAvailabilityForInterval(
        tx,
        roomId,
        startTime,
        endTime,
      );

      if (!availability.isAvailable) {
        throw new APIError(
          availability.reason ?? "Room is not available",
          "AvailabilityError",
          409,
        );
      }

      if (availability.remainingSeats < seatReserved) {
        throw new APIError(
          `Only ${availability.remainingSeats} seat(s) remaining for this interval`,
          "InsufficientCapacityError",
          409,
        );
      }

      const [newReservation] = await tx
        .insert(reservationsTable)
        .values({
          userId,
          roomId,
          startTime,
          endTime,
          seatReserved,
          status: "confirmed",
        })
        .returning();

      return newReservation;
    });

    return res.status(201).json({
      message: "Reservation confirmed",
      data: reservation,
    });
  } catch (error) {
    next(error);
  }
};
