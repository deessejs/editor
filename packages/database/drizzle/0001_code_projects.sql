CREATE TABLE "code_projects" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_user_id" text NOT NULL,
	"name" text NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"entries" jsonb NOT NULL,
	"create_key" text NOT NULL,
	"create_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX "code_projects_owner_updated_idx" ON "code_projects" USING btree ("owner_user_id", "updated_at");
CREATE UNIQUE INDEX "code_projects_owner_create_key_idx" ON "code_projects" USING btree ("owner_user_id", "create_key");
