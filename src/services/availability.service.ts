import { and, eq, gt, lt, sql } from "drizzle-orm";
import type { db } from "../db/connection.ts";
import { roomClosureTable, roomsTable } from "../db/schema/room.ts";
import { APIError } from "../middleware/errorHandler.ts";
import { reservationsTable } from "../db/schema/reservation.ts";

type DbClient = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function getRoomAvailabilityForInterval(
  dbclient: DbClient,
  roomId: string,
  startTime: Date,
  endTime: Date,
) {
  const [room] = await dbclient
    .select()
    .from(roomsTable)
    .where(eq(roomsTable.id, roomId));

  if (!room) {
    throw new APIError("Room not found", "NotFoundError", 404);
  }
  if (room.status != "active") {
    return {
      roomId: room.id,
      roomNumber: room.room_number,
      capacity: room.capacity,
      reservedseats: 0,
      remainingSeats: 0,
      isAvailable: false,
      reason: "Room is currently inactive",
    };
  }
  const [closure] = await dbclient
    .select()
    .from(roomClosureTable)
    .where(
      and(
        eq(roomClosureTable.roomId, roomId),
        lt(roomClosureTable.startTime, endTime),
        gt(roomClosureTable.endTime, startTime),
      ),
    );
  if (closure) {
    return {
      roomId: room.id,
      roomNumber: room.room_number,
      capacity: room.capacity,
      reservedSeats: 0,
      remainingSeats: 0,
      isAvailable: false,
      reason: `Room closed: ${closure.reason}`,
    };
  }
  const [usage] = await dbclient
    .select({
      reservedSeats: sql<number>`coalesce(sum(${reservationsTable.seatReserved}), 0)::int`,
    })
    .from(reservationsTable)
    .where(
      and(
        eq(reservationsTable.roomId, roomId),
        eq(reservationsTable.status, "confirmed"),
        lt(reservationsTable.startTime, endTime),
        gt(reservationsTable.endTime, startTime),
      ),
    );

  const reservedSeats = usage?.reservedSeats ?? 0;
  const remainingSeats = Math.max(0, room.capacity - reservedSeats);

  return {
    roomId: room.id,
    roomNumber: room.room_number,
    capacity: room.capacity,
    reservedSeats,
    remainingSeats,
    isAvailable: remainingSeats > 0,
  };
}
