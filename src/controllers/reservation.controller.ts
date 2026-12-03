import type { NextFunction, Response } from "express";
import { and, desc, eq } from "drizzle-orm";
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

export const getMyReservations = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user!.id;
    const reservations = await db
      .select()
      .from(reservationsTable)
      .where(eq(reservationsTable.userId, userId))
      .orderBy(desc(reservationsTable.startTime));

    return res.status(200).json({ data: reservations });
  } catch (error) {
    next(error);
  }
};

async function getAuthorizedConfirmedReservation(
  id: string,
  currentUser: NonNullable<AuthenticatedRequest["user"]>,
  actionLabel: string,
) {
  const [reservation] = await db
    .select()
    .from(reservationsTable)
    .where(eq(reservationsTable.id, id));

  if (!reservation) {
    throw new APIError("Reservation not found", "NotFoundError", 404);
  }

  // Only the owner or staff can modify a reservation (AT-04)
  if (reservation.userId !== currentUser.id && currentUser.role !== "staff") {
    throw new APIError(
      `Forbidden: You can only ${actionLabel} your own reservations`,
      "ForbiddenError",
      403,
    );
  }

  if (reservation.status !== "confirmed") {
    throw new APIError(
      `Cannot ${actionLabel} a ${reservation.status} reservation`,
      "BadRequestError",
      400,
    );
  }

  return reservation;
}

export const cancelReservation = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params as { id: string };
    const currentUser = req.user!;

    const reservation = await getAuthorizedConfirmedReservation(
      id,
      currentUser,
      "cancel",
    );

    // Students can cancel anytime before the reservation starts
    if (
      currentUser.role !== "staff" &&
      reservation.startTime.getTime() <= Date.now()
    ) {
      return next(
        new APIError(
          "Cannot cancel a reservation that has already started; use checkout to leave early",
          "CancellationCutoffError",
          400,
        ),
      );
    }

    const [cancelled] = await db
      .update(reservationsTable)
      .set({ status: "cancelled" })
      .where(eq(reservationsTable.id, id))
      .returning();

    return res.status(200).json({
      message: "Reservation cancelled",
      data: cancelled,
    });
  } catch (error) {
    next(error);
  }
};

export const checkoutReservation = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params as { id: string };
    const currentUser = req.user!;

    const reservation = await getAuthorizedConfirmedReservation(
      id,
      currentUser,
      "check out of",
    );

    const now = new Date();

    if (now < reservation.startTime) {
      return next(
        new APIError(
          "Reservation has not started yet; cancel it instead",
          "BadRequestError",
          400,
        ),
      );
    }

    if (now >= reservation.endTime) {
      return next(
        new APIError("Reservation has already ended", "BadRequestError", 400),
      );
    }

    const [checkedOut] = await db
      .update(reservationsTable)
      .set({
        endTime: now,
        status: "completed",
      })
      .where(eq(reservationsTable.id, id))
      .returning();

    return res.status(200).json({
      message: "Checked out early; remaining seats released",
      data: checkedOut,
    });
  } catch (error) {
    next(error);
  }
};

export const getAllReservations = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { roomId, userId, status } = res.locals.query as {
      roomId?: string;
      userId?: string;
      status?: "confirmed" | "cancelled" | "completed";
    };

    const conditions = [];
    if (roomId) conditions.push(eq(reservationsTable.roomId, roomId));
    if (userId) conditions.push(eq(reservationsTable.userId, userId));
    if (status) conditions.push(eq(reservationsTable.status, status));

    const reservations = await db
      .select()
      .from(reservationsTable)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(reservationsTable.startTime));

    return res.status(200).json({ data: reservations });
  } catch (error) {
    next(error);
  }
};
