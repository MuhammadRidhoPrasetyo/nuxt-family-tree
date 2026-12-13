CREATE TABLE "family_share_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"token" varchar(64) NOT NULL,
	"created_by" text,
	"expires_at" timestamp,
	"revoked_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "family_share_links" ADD CONSTRAINT "family_share_links_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_share_links" ADD CONSTRAINT "family_share_links_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "family_share_links_token_idx" ON "family_share_links" USING btree ("token");--> statement-breakpoint
CREATE INDEX "family_share_links_family_id_idx" ON "family_share_links" USING btree ("family_id");