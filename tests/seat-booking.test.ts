import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/server.ts";
import { db } from "../src/db/connection.ts";
import { reservationsTable } from "../src/db/schema/reservation.ts";
import {
  createAuthenticatedAgent,
  futureSlot,
  resetTestDb,
} from "./helpers.ts";

describe("Seat Booking API Integration & Concurrency Tests", () => {
  beforeAll(async () => {
    await resetTestDb();
  });

  beforeEach(async () => {
    await resetTestDb();
  });

  it("should rejects unauthenticated/unauthorized requests and blocks staff self-assignment", async () => {
    const unauthRes = await request(app).post("/api/reservations").send({});
    expect(unauthRes.status).toBe(401);

    // Even if client sends role: "staff" on sign-up, Better Auth keeps it "student"
    const studentAgent = request.agent(app);
    const signUpRes = await studentAgent.post("/api/auth/sign-up/email").send({
      name: "Sneaky Student",
      email: "sneaky@example.com",
      password: "Password123!",
      role: "staff",
    });
    expect(signUpRes.status).toBe(200);
    expect(signUpRes.body.user.role).toBe("student");

    const createRoomRes = await studentAgent.post("/api/rooms").send({
      room_number: "A-101",
      capacity: 10,
      status: "active",
    });
    expect(createRoomRes.status).toBe(403);
  });

  it("should tracks group availability, rejects over-capacity, and isolates non-overlapping slots", async () => {
    const { agent: staff } = await createAuthenticatedAgent(
      "Staff",
      "staff@example.com",
      "Password123!",
      "staff",
    );
    const { agent: student } = await createAuthenticatedAgent(
      "Student",
      "student@example.com",
      "Password123!",
    );

    const roomRes = await staff.post("/api/rooms").send({
      room_number: "B-201",
      capacity: 10,
      status: "active",
    });
    expect(roomRes.status).toBe(201);
    const roomId = roomRes.body.data.id as string;

    const slot1 = futureSlot(2, 15, 17); // 9-11 AM CST / 10-12 PM CDT
    const slot2 = futureSlot(2, 18, 20); // non-overlapping later slot

    // Book 4 seats in slot1
    const bookRes = await student.post("/api/reservations").send({
      roomId,
      ...slot1,
      seatReserved: 4,
    });
    expect(bookRes.status).toBe(201);

    // Availability for slot1 should show 6 remaining
    const avail1 = await request(app).get(
      `/api/rooms/${roomId}/availability?start=${slot1.startTime}&end=${slot1.endTime}`,
    );
    expect(avail1.status).toBe(200);
    expect(avail1.body.data.remainingSeats).toBe(6);

    // Non-overlapping slot2 still has full capacity (10)
    const avail2 = await request(app).get(
      `/api/rooms/${roomId}/availability?start=${slot2.startTime}&end=${slot2.endTime}`,
    );
    expect(avail2.status).toBe(200);
    expect(avail2.body.data.remainingSeats).toBe(10);

    // Book 4 more (total 8 in slot1), then try to book 3 (exceeds remaining 2)
    await student.post("/api/reservations").send({
      roomId,
      ...slot1,
      seatReserved: 4,
    });
    const overBookRes = await student.post("/api/reservations").send({
      roomId,
      ...slot1,
      seatReserved: 3,
    });
    expect(overBookRes.status).toBe(409);
  });

  it("should prevents overbooking under concurrent requests for the final seat", async () => {
    const { agent: staff } = await createAuthenticatedAgent(
      "Staff",
      "staff@example.com",
      "Password123!",
      "staff",
    );
    const { agent: student1 } = await createAuthenticatedAgent(
      "Student 1",
      "s1@example.com",
      "Password123!",
    );
    const { agent: student2 } = await createAuthenticatedAgent(
      "Student 2",
      "s2@example.com",
      "Password123!",
    );

    const roomRes = await staff.post("/api/rooms").send({
      room_number: "C-301",
      capacity: 10,
      status: "active",
    });
    const roomId = roomRes.body.data.id as string;
    const slot = futureSlot(2, 15, 17);

    // Fill 9 of 10 seats (5 + 4)
    await student1.post("/api/reservations").send({
      roomId,
      ...slot,
      seatReserved: 5,
    });
    await student2.post("/api/reservations").send({
      roomId,
      ...slot,
      seatReserved: 4,
    });

    // Two concurrent 1-seat requests for the single remaining seat
    const [res1, res2] = await Promise.all([
      student1.post("/api/reservations").send({
        roomId,
        ...slot,
        seatReserved: 1,
      }),
      student2.post("/api/reservations").send({
        roomId,
        ...slot,
        seatReserved: 1,
      }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const avail = await request(app).get(
      `/api/rooms/${roomId}/availability?start=${slot.startTime}&end=${slot.endTime}`,
    );
    expect(avail.body.data.reservedSeats).toBe(10);
    expect(avail.body.data.remainingSeats).toBe(0);
  });

  it("should enforces cancellation ownership, restores capacity, and supports early checkout", async () => {
    const { agent: staff } = await createAuthenticatedAgent(
      "Staff",
      "staff@example.com",
      "Password123!",
      "staff",
    );
    const { agent: student1, user: user1 } = await createAuthenticatedAgent(
      "Student 1",
      "s1@example.com",
      "Password123!",
    );
    const { agent: student2 } = await createAuthenticatedAgent(
      "Student 2",
      "s2@example.com",
      "Password123!",
    );

    const roomRes = await staff.post("/api/rooms").send({
      room_number: "D-401",
      capacity: 5,
      status: "active",
    });
    const roomId = roomRes.body.data.id as string;
    const slot = futureSlot(2, 15, 17);

    const bookRes = await student1.post("/api/reservations").send({
      roomId,
      ...slot,
      seatReserved: 5,
    });
    const reservationId = bookRes.body.data.id as string;

    // Student 2 cannot cancel Student 1's booking
    const forbiddenCancel = await student2.delete(
      `/api/reservations/${reservationId}`,
    );
    expect(forbiddenCancel.status).toBe(403);

    // Closure blocked while confirmed booking exists
    const blockedClosure = await staff
      .post(`/api/rooms/${roomId}/closures`)
      .send({
        startTime: slot.startTime,
        endTime: slot.endTime,
        reason: "Maintenance",
      });
    expect(blockedClosure.status).toBe(409);

    // Student 1 cancels -> seats restored
    const cancelRes = await student1.delete(
      `/api/reservations/${reservationId}`,
    );
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.status).toBe("cancelled");

    const availAfterCancel = await request(app).get(
      `/api/rooms/${roomId}/availability?start=${slot.startTime}&end=${slot.endTime}`,
    );
    expect(availAfterCancel.body.data.remainingSeats).toBe(5);

    // Early checkout on an active booking marks it completed and frees seats
    const now = Date.now();
    const [activeBooking] = await db
      .insert(reservationsTable)
      .values({
        userId: user1.id,
        roomId,
        startTime: new Date(now - 30 * 60 * 1000),
        endTime: new Date(now + 60 * 60 * 1000),
        seatReserved: 3,
        status: "confirmed",
      })
      .returning();

    expect(activeBooking).toBeDefined();

    const checkoutRes = await student1.post(
      `/api/reservations/${activeBooking!.id}/checkout`,
    );
    expect(checkoutRes.status).toBe(200);
    expect(checkoutRes.body.data.status).toBe("completed");
  });
});
