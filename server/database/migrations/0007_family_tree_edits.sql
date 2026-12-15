CREATE TABLE "family_tree_saves" (
	"id" uuid PRIMARY KEY NOT NULL,
	"family_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"fingerprint" text NOT NULL,
	"version" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "family_tree_saves" ADD CONSTRAINT "family_tree_saves_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_tree_saves" ADD CONSTRAINT "family_tree_saves_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "family_tree_saves_family_id_idx" ON "family_tree_saves" USING btree ("family_id");--> statement-breakpoint
CREATE INDEX "family_tree_saves_user_id_idx" ON "family_tree_saves" USING btree ("user_id");--> statement-breakpoint
DROP TRIGGER family_members_tree_changed ON family_members;--> statement-breakpoint
CREATE TRIGGER family_members_tree_changed
AFTER INSERT OR DELETE OR UPDATE ON family_members
FOR EACH ROW EXECUTE FUNCTION family_tree_changed();--> statement-breakpoint
CREATE TRIGGER family_node_preferences_tree_changed
AFTER INSERT OR DELETE OR UPDATE ON family_tree_node_preferences
FOR EACH ROW EXECUTE FUNCTION family_tree_changed();
