import request from "supertest";
import { eq, sql } from "drizzle-orm";
import { app } from "../src/server.ts";
import { db } from "../src/db/connection.ts";
import { user } from "../src/db/schema/userauth.ts";

export async function resetTestDb() {
  await db.execute(
    sql`TRUNCATE TABLE reservations, room_closure, rooms, session, account, verification, "user" CASCADE`,
  );
}

export async function createAuthenticatedAgent(
  name: string,
  email: string,
  password: string,
  role: "student" | "staff" = "student",
) {
  const agent = request.agent(app);

  const signUpRes = await agent.post("/api/auth/sign-up/email").send({
    name,
    email,
    password,
  });

  if (signUpRes.status !== 200) {
    throw new Error(
      `Sign-up failed (${signUpRes.status}): ${JSON.stringify(signUpRes.body)}`,
    );
  }

  if (role === "staff") {
    await db.update(user).set({ role: "staff" }).where(eq(user.email, email));
    // Re-sign-in so the session cookie reflects the updated staff role
    await agent.post("/api/auth/sign-in/email").send({ email, password });
  }

  return {
    agent,
    user: signUpRes.body.user as { id: string; email: string; role: string },
  };
}

export function futureSlot(daysAhead = 2, startUtcHour = 15, endUtcHour = 17) {
  const start = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  start.setUTCHours(startUtcHour, 0, 0, 0);

  const end = new Date(start);
  end.setUTCHours(endUtcHour, 0, 0, 0);

  return {
    startTime: start.toISOString(),
    endTime: end.toISOString(),
  };
}
