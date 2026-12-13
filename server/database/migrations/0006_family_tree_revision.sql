ALTER TABLE "families" ADD COLUMN "tree_version" bigint DEFAULT 0 NOT NULL;
--> statement-breakpoint
CREATE FUNCTION family_tree_changed() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    UPDATE families SET tree_version = tree_version + 1 WHERE id = OLD.family_id;
  ELSIF TG_OP = 'INSERT' THEN
    UPDATE families SET tree_version = tree_version + 1 WHERE id = NEW.family_id;
  ELSE
    UPDATE families SET tree_version = tree_version + 1 WHERE id IN (OLD.family_id, NEW.family_id);
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER family_members_tree_changed
AFTER INSERT OR DELETE OR UPDATE OF family_id, full_name, nickname, gender, is_alive,
  photo_url, birth_date, death_date, position_x, position_y, deleted_at ON family_members
FOR EACH ROW EXECUTE FUNCTION family_tree_changed();
--> statement-breakpoint
CREATE TRIGGER parent_child_relations_tree_changed
AFTER INSERT OR DELETE OR UPDATE OF family_id, parent_id, child_id, parent_role ON parent_child_relations
FOR EACH ROW EXECUTE FUNCTION family_tree_changed();
--> statement-breakpoint
CREATE TRIGGER marriages_tree_changed
AFTER INSERT OR DELETE OR UPDATE OF family_id, partner_1_id, partner_2_id ON marriages
FOR EACH ROW EXECUTE FUNCTION family_tree_changed();
--> statement-breakpoint
CREATE TRIGGER privacy_settings_tree_changed
AFTER INSERT OR DELETE OR UPDATE OF family_id, show_living_people, show_birth_date, show_death_date ON privacy_settings
FOR EACH ROW EXECUTE FUNCTION family_tree_changed();
--> statement-breakpoint
CREATE FUNCTION family_tree_name_changed() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.tree_version := OLD.tree_version + 1;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER family_name_tree_changed
BEFORE UPDATE OF name, deleted_at ON families
FOR EACH ROW WHEN (OLD.name IS DISTINCT FROM NEW.name OR OLD.deleted_at IS DISTINCT FROM NEW.deleted_at)
EXECUTE FUNCTION family_tree_name_changed();
--> statement-breakpoint
CREATE UNIQUE INDEX "donations_staged_proof_idx" ON "donations" USING btree ("proof_file_url") WHERE "donations"."proof_file_url" LIKE '/api/donations/proofs/donation-proof-staged-%';
