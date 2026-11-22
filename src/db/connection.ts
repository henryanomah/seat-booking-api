import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "./schema.ts";
import { env } from "../config/env.ts";
import { defineRelations } from "drizzle-orm";

const relations = defineRelations(schema, (r) => ({}));
const pool = new Pool({ connectionString: env.DB_URL });

export const db = drizzle({ client: pool, relations });
