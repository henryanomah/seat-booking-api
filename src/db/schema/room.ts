import { relations } from "drizzle-orm";
import {
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { reservationsTable } from "./reservation.ts";

export const roomStatusEnum = pgEnum("room_status", ["active", "inactive"]);

export const roomsTable = pgTable("rooms", {
  id: uuid("id").primaryKey().notNull().unique().defaultRandom(),
  room_number: text("room_number").unique().notNull(),
  capacity: integer("capacity").notNull(),
  status: roomStatusEnum("room_status").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});
export const roomClosureTable = pgTable("room_closure", {
  id: uuid("id").primaryKey().notNull().unique().defaultRandom(),
  roomId: uuid("room_id")
    .references(() => roomsTable.id)
    .notNull(),
  startTime: timestamp("start_time", { withTimezone: true }).notNull(),
  endTime: timestamp("end_time", { withTimezone: true }).notNull(),
  reason: text("reason").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const roomsRelation = relations(roomsTable, ({ many }) => ({
  reservations: many(reservationsTable),
  closures: many(roomClosureTable),
}));

export const roomClosureRelation = relations(roomClosureTable, ({ one }) => ({
  room: one(roomsTable, {
    fields: [roomClosureTable.roomId],
    references: [roomsTable.id],
  }),
}));
