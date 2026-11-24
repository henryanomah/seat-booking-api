import {
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./userauth.ts";
import { roomsTable } from "./room.ts";
import { relations } from "drizzle-orm";

export const reservationStatusEnum = pgEnum("reservation_status", [
  "confirmed",
  "cancelled",
  "completed",
]);

export const reservationsTable = pgTable("reservations", {
  id: uuid("id").primaryKey().notNull().unique().defaultRandom(),
  userId: text("user_id")
    .references(() => user.id)
    .notNull(),
  roomId: uuid("room_id")
    .references(() => roomsTable.id)
    .notNull(),
  startTime: timestamp("start_time", { withTimezone: true }).notNull(),
  endTime: timestamp("end_time", { withTimezone: true }).notNull(),
  seatReserved: integer("seat_reserved").notNull(),
  status: reservationStatusEnum("reservation_status").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const reservationsRelation = relations(reservationsTable, ({ one }) => ({
  room: one(roomsTable, {
    fields: [reservationsTable.roomId],
    references: [roomsTable.id],
  }),
  user: one(user, {
    fields: [reservationsTable.userId],
    references: [user.id],
  }),
}));
