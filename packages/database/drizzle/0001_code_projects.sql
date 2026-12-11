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
--> statement-breakpoint
ALTER TABLE "code_projects" ADD CONSTRAINT "code_projects_owner_user_id_user_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "user"("id") ON DELETE CASCADE;
--> statement-breakpoint
CREATE INDEX "code_projects_owner_updated_idx" ON "code_projects" USING btree ("owner_user_id", "updated_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "code_projects_owner_create_key_idx" ON "code_projects" USING btree ("owner_user_id", "create_key");
--> statement-breakpoint
CREATE TABLE "code_run_buckets" (
	"bucket_key" text NOT NULL,
	"bucket_date" date NOT NULL,
	"accepted" integer DEFAULT 0 NOT NULL,
	"active" integer DEFAULT 0 NOT NULL,
	"budget_cents" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "code_run_buckets_pk" PRIMARY KEY("bucket_key", "bucket_date")
);
--> statement-breakpoint
CREATE TABLE "code_run_reservations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"actor_key" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"request_hash" text NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	"network_key" text,
	"run_date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "code_run_actor_idempotency_unique" ON "code_run_reservations" USING btree ("actor_key", "idempotency_key");
--> statement-breakpoint
CREATE INDEX "code_run_actor_status_idx" ON "code_run_reservations" USING btree ("actor_key", "status");
--> statement-breakpoint
CREATE INDEX "code_run_status_created_idx" ON "code_run_reservations" USING btree ("status", "created_at");
