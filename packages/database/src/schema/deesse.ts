import { index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core"

export const codeProjects = pgTable("code_projects", {
  id: uuid("id").primaryKey(),
  ownerUserId: text("owner_user_id").notNull(),
  name: text("name").notNull(),
  revision: integer("revision").notNull().default(1),
  entries: jsonb("entries").$type<Array<{ path: string; kind: "file" | "directory"; content?: string }>>().notNull(),
  createKey: text("create_key").notNull(),
  createHash: text("create_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("code_projects_owner_updated_idx").on(table.ownerUserId, table.updatedAt),
  uniqueIndex("code_projects_owner_create_key_idx").on(table.ownerUserId, table.createKey),
])
