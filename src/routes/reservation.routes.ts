import { Router } from "express";
import { z } from "zod";
import {
  cancelReservation,
  checkoutReservation,
  getAllReservations,
  getMyReservations,
  reserveSeat,
} from "../controllers/reservation.controller.ts";
import { requireAuth, requireRole } from "../middleware/auth.middleware.ts";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../middleware/validation.ts";

export const reservationRouter = Router();

const LIBRARY_TZ = "America/Chicago";
const OPEN_MINUTES = 8 * 60; // 8:00 AM
const CLOSE_MINUTES = 22 * 60; // 10:00 PM

const chicagoFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: LIBRARY_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function getChicagoDateTime(date: Date) {
  const parts = Object.fromEntries(
    chicagoFormatter.formatToParts(date).map((p) => [p.type, p.value]),
  );
  const hour = Number(parts.hour) % 24;
  const minute = Number(parts.minute);
  return {
    dateKey: `${parts.year}-${parts.month}-${parts.day}`,
    minutesFromMidnight: hour * 60 + minute,
  };
}

function isThirtyMinuteIncrement(date: Date) {
  return (
    date.getUTCMinutes() % 30 === 0 &&
    date.getUTCSeconds() === 0 &&
    date.getUTCMilliseconds() === 0
  );
}

const createReservationSchema = z
  .object({
    roomId: z.uuid("Invalid room ID"),
    startTime: z.iso.datetime({ offset: true }).transform((v) => new Date(v)),
    endTime: z.iso.datetime({ offset: true }).transform((v) => new Date(v)),
    seatReserved: z
      .number()
      .int("Seats reserved must be a whole number")
      .min(1, "Must reserve at least 1 seat")
      .max(5, "Maximum 5 seats per reservation"),
  })
  .superRefine((data, ctx) => {
    if (data.startTime >= data.endTime) {
      ctx.addIssue({
        code: "custom",
        path: ["endTime"],
        message: "endTime must be after startTime",
      });
    }

    if (data.startTime <= new Date()) {
      ctx.addIssue({
        code: "custom",
        path: ["startTime"],
        message: "Reservation startTime must be in the future",
      });
    }

    if (
      !isThirtyMinuteIncrement(data.startTime) ||
      !isThirtyMinuteIncrement(data.endTime)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["startTime"],
        message: "startTime and endTime must be on 30-minute increments",
      });
    }

    const startLocal = getChicagoDateTime(data.startTime);
    const endLocal = getChicagoDateTime(data.endTime);

    if (startLocal.dateKey !== endLocal.dateKey) {
      ctx.addIssue({
        code: "custom",
        path: ["endTime"],
        message:
          "Reservation must start and end on the same day (America/Chicago)",
      });
    }

    if (
      startLocal.minutesFromMidnight < OPEN_MINUTES ||
      endLocal.minutesFromMidnight > CLOSE_MINUTES
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["startTime"],
        message:
          "Reservations must be within library hours (8:00 AM - 10:00 PM America/Chicago)",
      });
    }
  });

const listReservationsQuerySchema = z.object({
  roomId: z.uuid("Invalid room ID").optional(),
  userId: z.string().min(1).optional(),
  status: z.enum(["confirmed", "cancelled", "completed"]).optional(),
});

reservationRouter.post(
  "/",
  requireAuth,
  validateBody(createReservationSchema),
  reserveSeat,
);

reservationRouter.get("/me", requireAuth, getMyReservations);

reservationRouter.delete(
  "/:id",
  requireAuth,
  validateParams(z.object({ id: z.uuid("Invalid reservation ID") })),
  cancelReservation,
);

reservationRouter.post(
  "/:id/checkout",
  requireAuth,
  validateParams(z.object({ id: z.uuid("Invalid reservation ID") })),
  checkoutReservation,
);

reservationRouter.get(
  "/",
  requireAuth,
  requireRole("staff"),
  validateQuery(listReservationsQuerySchema),
  getAllReservations,
);
