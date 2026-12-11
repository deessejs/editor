import {
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import { user } from "./auth"

export const codeProjects = pgTable(
  "code_projects",
  {
    id: uuid("id").primaryKey(),
    ownerUserId: text("owner_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    revision: integer("revision").notNull().default(1),
    entries: jsonb("entries")
      .$type<Array<{ path: string; kind: "file" | "directory"; content?: string }>>()
      .notNull(),
    createKey: text("create_key").notNull(),
    createHash: text("create_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("code_projects_owner_updated_idx").on(table.ownerUserId, table.updatedAt),
    uniqueIndex("code_projects_owner_create_key_idx").on(table.ownerUserId, table.createKey),
  ],
)

export const codeRunBuckets = pgTable(
  "code_run_buckets",
  {
    bucketKey: text("bucket_key").notNull(),
    bucketDate: date("bucket_date", { mode: "string" }).notNull(),
    accepted: integer("accepted").notNull().default(0),
    active: integer("active").notNull().default(0),
    budgetCents: integer("budget_cents").notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.bucketKey, table.bucketDate], name: "code_run_buckets_pk" }),
  ],
)

export const codeRunReservations = pgTable(
  "code_run_reservations",
  {
    id: uuid("id").primaryKey(),
    actorKey: text("actor_key").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    requestHash: text("request_hash").notNull(),
    status: text("status").notNull().default("running"),
    networkKey: text("network_key"),
    runDate: date("run_date", { mode: "string" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("code_run_actor_idempotency_unique").on(table.actorKey, table.idempotencyKey),
    index("code_run_actor_status_idx").on(table.actorKey, table.status),
    index("code_run_status_created_idx").on(table.status, table.createdAt),
  ],
)
