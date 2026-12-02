import z from "zod";
import { db } from "./connection.ts";
import { user } from "./schema/userauth.ts";
import { eq } from "drizzle-orm";
import { auth } from "../auth.ts";

const seedEnvSchema = z.object({
  INITIAL_STAFF_NAME: z.string().min(1).default("Initial Staff"),
  INITIAL_STAFF_EMAIL: z.email(),
  INITIAL_STAFF_PASSWORD: z.string().min(8),
});

async function seed() {
  const existingStaff = await db.query.user.findFirst({
    where: eq(user.role, "staff"),
  });
  if (existingStaff) {
    console.log(`Staff user already exist with ${existingStaff.email}`);
    process.exit(0);
  }

  const { INITIAL_STAFF_NAME, INITIAL_STAFF_EMAIL, INITIAL_STAFF_PASSWORD } =
    seedEnvSchema.parse(process.env);

  const result = await auth.api.signUpEmail({
    body: {
      name: INITIAL_STAFF_NAME,
      email: INITIAL_STAFF_EMAIL,
      password: INITIAL_STAFF_PASSWORD,
    },
  });

  await db
    .update(user)
    .set({ role: "staff" })
    .where(eq(user.id, result.user.id));

  console.log(`Seeded initial staff user: ${INITIAL_STAFF_EMAIL}`);
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
