import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "./schema/index.ts";
import { env } from "../config/env.ts";

const pool = new Pool({ connectionString: env.DB_URL });

export const db = drizzle({ client: pool, schema });
