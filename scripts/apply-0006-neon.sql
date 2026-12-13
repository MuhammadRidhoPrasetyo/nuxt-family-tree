-- Jalankan seluruh skrip di Neon SQL Editor pada database yang dipakai Worker produksi.
-- Sumber: server/database/migrations/0006_family_tree_revision.sql
-- Skema dan riwayat Drizzle diperbarui dalam satu transaksi.

BEGIN;
SET LOCAL search_path = public, pg_catalog;

DO $migration$
BEGIN
  IF to_regclass('drizzle.__drizzle_migrations') IS NULL THEN
    RAISE EXCEPTION 'Riwayat Drizzle tidak ditemukan. Periksa branch dan database Neon.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM drizzle.__drizzle_migrations
    WHERE created_at = 1797147977438
      AND hash = '4468974d4e93b9970c8f610f89082469eea2dded65ba136940a25dd58cdf7bf1'
  ) THEN
    RAISE NOTICE 'Migrasi 0006 sudah tercatat.';
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM drizzle.__drizzle_migrations
    WHERE created_at = 1797141492061
      AND hash = 'd12cb9f6b9fe6beff0cfdc0c62f3f30f9c2912c30ce069b6dd25000f67c19727'
  ) OR EXISTS (
    SELECT 1 FROM drizzle.__drizzle_migrations WHERE created_at > 1797141492061
  ) THEN
    RAISE EXCEPTION 'Migrasi terakhir harus 0005. Periksa riwayat Drizzle sebelum melanjutkan.';
  END IF;

ALTER TABLE "families" ADD COLUMN "tree_version" bigint DEFAULT 0 NOT NULL;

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

CREATE TRIGGER family_members_tree_changed
AFTER INSERT OR DELETE OR UPDATE OF family_id, full_name, nickname, gender, is_alive,
  photo_url, birth_date, death_date, position_x, position_y, deleted_at ON family_members
FOR EACH ROW EXECUTE FUNCTION family_tree_changed();

CREATE TRIGGER parent_child_relations_tree_changed
AFTER INSERT OR DELETE OR UPDATE OF family_id, parent_id, child_id, parent_role ON parent_child_relations
FOR EACH ROW EXECUTE FUNCTION family_tree_changed();

CREATE TRIGGER marriages_tree_changed
AFTER INSERT OR DELETE OR UPDATE OF family_id, partner_1_id, partner_2_id ON marriages
FOR EACH ROW EXECUTE FUNCTION family_tree_changed();

CREATE TRIGGER privacy_settings_tree_changed
AFTER INSERT OR DELETE OR UPDATE OF family_id, show_living_people, show_birth_date, show_death_date ON privacy_settings
FOR EACH ROW EXECUTE FUNCTION family_tree_changed();

CREATE FUNCTION family_tree_name_changed() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.tree_version := OLD.tree_version + 1;
  RETURN NEW;
END;
$$;

CREATE TRIGGER family_name_tree_changed
BEFORE UPDATE OF name, deleted_at ON families
FOR EACH ROW WHEN (OLD.name IS DISTINCT FROM NEW.name OR OLD.deleted_at IS DISTINCT FROM NEW.deleted_at)
EXECUTE FUNCTION family_tree_name_changed();

CREATE UNIQUE INDEX "donations_staged_proof_idx" ON "donations" USING btree ("proof_file_url") WHERE "donations"."proof_file_url" LIKE '/api/donations/proofs/donation-proof-staged-%';

  INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
  VALUES ('4468974d4e93b9970c8f610f89082469eea2dded65ba136940a25dd58cdf7bf1', 1797147977438);
END;
$migration$;

COMMIT;

SELECT
  EXISTS (
    SELECT 1 FROM drizzle.__drizzle_migrations
    WHERE created_at = 1797147977438
      AND hash = '4468974d4e93b9970c8f610f89082469eea2dded65ba136940a25dd58cdf7bf1'
  ) AS migration_0006_recorded,
  EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'families' AND column_name = 'tree_version'
  ) AS tree_version_ready,
  to_regclass('public.donations_staged_proof_idx') IS NOT NULL AS donation_index_ready;
