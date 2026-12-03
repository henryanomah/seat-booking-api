import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.middleware.ts";
import {
  createRoom,
  createRoomClosure,
  deleteRoomClosure,
  getRoomAvailability,
  getRoomClosures,
  getRooms,
  updateRoom,
} from "../controllers/room.controller.ts";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../middleware/validation.ts";
import { createInsertSchema, createUpdateSchema } from "drizzle-zod";
import { roomsTable } from "../db/schema/room.ts";
import { z } from "zod";

export const roomRouter = Router();

const insertRoomSchema = createInsertSchema(roomsTable, {
  capacity: (schema) => schema.int().positive("Capacity must be at least 1"),
}).pick({
  room_number: true,
  capacity: true,
  status: true,
});

const createRoomsBodySchema = z.union([
  insertRoomSchema,
  z.array(insertRoomSchema).min(1, "Provide at least one room"),
]);
const updatedRoomSchema = createUpdateSchema(roomsTable, {
  capacity: (schema) => schema.int().positive("Capacity must be at least 1"),
})
  .pick({
    room_number: true,
    capacity: true,
    status: true,
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided to update",
  });

const availabilityQuerySchema = z
  .object({
    start: z.iso.datetime({ offset: true }).transform((v) => new Date(v)),
    end: z.iso.datetime({ offset: true }).transform((v) => new Date(v)),
  })
  .refine((data) => data.start < data.end, {
    message: "start must be before end",
    path: ["end"],
  });

const createClosureSchema = z
  .object({
    startTime: z.iso.datetime({ offset: true }).transform((v) => new Date(v)),
    endTime: z.iso.datetime({ offset: true }).transform((v) => new Date(v)),
    reason: z.string().trim().min(1, "Reason is required"),
  })
  .refine((data) => data.startTime < data.endTime, {
    message: "startTime must be before endTime",
    path: ["endTime"],
  });
roomRouter.get("/", getRooms);

roomRouter.post(
  "/",
  requireAuth,
  requireRole("staff"),
  validateBody(createRoomsBodySchema),
  createRoom,
);

roomRouter.patch(
  "/:id",
  requireAuth,
  requireRole("staff"),
  validateParams(z.object({ id: z.uuid("Invalid room ID") })),
  validateBody(updatedRoomSchema),
  updateRoom,
);

roomRouter.get(
  "/:id/availability",
  validateParams(z.object({ id: z.uuid("Invalid room ID") })),
  validateQuery(availabilityQuerySchema),
  getRoomAvailability,
);

roomRouter.get(
  "/:id/closures",
  validateParams(z.object({ id: z.uuid("Invalid room ID") })),
  getRoomClosures,
);

roomRouter.post(
  "/:id/closures",
  requireAuth,
  requireRole("staff"),
  validateParams(z.object({ id: z.uuid("Invalid room ID") })),
  validateBody(createClosureSchema),
  createRoomClosure,
);

roomRouter.delete(
  "/:id/closures/:closureId",
  requireAuth,
  requireRole("staff"),
  validateParams(
    z.object({
      id: z.uuid("Invalid room ID"),
      closureId: z.uuid("Invalid closure ID"),
    }),
  ),
  deleteRoomClosure,
);
