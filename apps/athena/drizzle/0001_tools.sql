CREATE TYPE "public"."tool_status" AS ENUM('ACTIVE', 'FLAGGED', 'DELETED');--> statement-breakpoint
CREATE TYPE "public"."tool_version_kind" AS ENUM('SPEC', 'CODE');--> statement-breakpoint
CREATE TYPE "public"."tool_visibility" AS ENUM('PRIVATE', 'UNLISTED', 'PUBLIC');--> statement-breakpoint
CREATE TABLE "tool_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "tool_records_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"tool_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"collection" varchar(60) DEFAULT 'records' NOT NULL,
	"author_id" uuid,
	"author_name" varchar(120) NOT NULL,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "tool_records_data_size" CHECK (octet_length("tool_records"."data"::text) <= 16384)
);
--> statement-breakpoint
CREATE TABLE "tool_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tool_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"kind" "tool_version_kind" NOT NULL,
	"spec" jsonb,
	"source" text,
	"prompt" text NOT NULL,
	"change_summary" varchar(300),
	"restored_from" integer,
	"generator" varchar(20) NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tool_versions_tool_number_unique" UNIQUE("tool_id","number"),
	CONSTRAINT "tool_versions_kind_payload" CHECK (("tool_versions"."kind" = 'SPEC' and "tool_versions"."spec" is not null and "tool_versions"."source" is null) or ("tool_versions"."kind" = 'CODE' and "tool_versions"."source" is not null and "tool_versions"."spec" is null)),
	CONSTRAINT "tool_versions_source_size" CHECK (octet_length("tool_versions"."source") <= 200000)
);
--> statement-breakpoint
CREATE TABLE "tools" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"title" varchar(120) NOT NULL,
	"tagline" varchar(200),
	"category" varchar(40) DEFAULT 'other' NOT NULL,
	"kind" "tool_version_kind" DEFAULT 'SPEC' NOT NULL,
	"store_mode" varchar(10) DEFAULT 'off' NOT NULL,
	"status" "tool_status" DEFAULT 'ACTIVE' NOT NULL,
	"visibility" "tool_visibility" DEFAULT 'PRIVATE' NOT NULL,
	"latest_version" integer DEFAULT 0 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tool_records" ADD CONSTRAINT "tool_records_tool_id_tools_id_fk" FOREIGN KEY ("tool_id") REFERENCES "public"."tools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tool_records" ADD CONSTRAINT "tool_records_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tool_versions" ADD CONSTRAINT "tool_versions_tool_id_tools_id_fk" FOREIGN KEY ("tool_id") REFERENCES "public"."tools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tool_versions" ADD CONSTRAINT "tool_versions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tools" ADD CONSTRAINT "tools_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tool_records_tool_collection_idx" ON "tool_records" USING btree ("tool_id","collection","seq");--> statement-breakpoint
CREATE INDEX "tool_records_author_tool_idx" ON "tool_records" USING btree ("author_id","tool_id");--> statement-breakpoint
CREATE INDEX "tools_owner_updated_idx" ON "tools" USING btree ("owner_id","updated_at");