import { drizzle } from "drizzle-orm/postgres-js"
import postgres from "postgres"
import * as authSchema from "./schema/auth"
import * as deesseSchema from "./schema/deesse"

const client = postgres(
  process.env.DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:5432/deessejs_starter",
  { max: 1, prepare: false },
)
export const database = drizzle(client, { schema: { ...authSchema, ...deesseSchema } })
