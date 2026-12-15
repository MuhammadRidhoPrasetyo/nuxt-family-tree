-- Sumber: server/database/migrations/0007_family_tree_edits.sql
-- Riwayat Drizzle diperbarui dalam transaksi yang sama dengan perubahan skema.

BEGIN;
SET LOCAL search_path = public, pg_catalog;

DO $migration$
BEGIN
  IF to_regclass('drizzle.__drizzle_migrations') IS NULL THEN
    RAISE EXCEPTION 'Riwayat Drizzle tidak ditemukan. Periksa branch dan database Neon.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM drizzle.__drizzle_migrations
    WHERE created_at = 1797338161843
      AND hash = 'b25c3afdf283bd3fdd733266826147f2d347581b3903155dcd78e0ad39a3ab39'
  ) THEN
    RAISE NOTICE 'Migrasi 0007 sudah tercatat.';
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM drizzle.__drizzle_migrations
    WHERE created_at = 1797147977438
      AND hash = '4468974d4e93b9970c8f610f89082469eea2dded65ba136940a25dd58cdf7bf1'
  ) OR EXISTS (
    SELECT 1 FROM drizzle.__drizzle_migrations WHERE created_at > 1797147977438
  ) THEN
    RAISE EXCEPTION 'Migrasi terakhir harus 0006. Periksa riwayat Drizzle sebelum melanjutkan.';
  END IF;

  CREATE TABLE "family_tree_saves" (
    "id" uuid PRIMARY KEY NOT NULL,
    "family_id" uuid NOT NULL,
    "user_id" text NOT NULL,
    "fingerprint" text NOT NULL,
    "version" bigint NOT NULL
  );

  ALTER TABLE "family_tree_saves"
    ADD CONSTRAINT "family_tree_saves_family_id_families_id_fk"
    FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

  ALTER TABLE "family_tree_saves"
    ADD CONSTRAINT "family_tree_saves_user_id_user_id_fk"
    FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

  CREATE INDEX "family_tree_saves_family_id_idx" ON "family_tree_saves" USING btree ("family_id");
  CREATE INDEX "family_tree_saves_user_id_idx" ON "family_tree_saves" USING btree ("user_id");

  DROP TRIGGER family_members_tree_changed ON family_members;
  CREATE TRIGGER family_members_tree_changed
  AFTER INSERT OR DELETE OR UPDATE ON family_members
  FOR EACH ROW EXECUTE FUNCTION family_tree_changed();

  CREATE TRIGGER family_node_preferences_tree_changed
  AFTER INSERT OR DELETE OR UPDATE ON family_tree_node_preferences
  FOR EACH ROW EXECUTE FUNCTION family_tree_changed();

  INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
  VALUES ('b25c3afdf283bd3fdd733266826147f2d347581b3903155dcd78e0ad39a3ab39', 1797338161843);
END;
$migration$;

COMMIT;

SELECT
  EXISTS (
    SELECT 1 FROM drizzle.__drizzle_migrations
    WHERE created_at = 1797338161843
      AND hash = 'b25c3afdf283bd3fdd733266826147f2d347581b3903155dcd78e0ad39a3ab39'
  ) AS migration_0007_recorded,
  to_regclass('public.family_tree_saves') IS NOT NULL AS saves_table_ready,
  EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = to_regclass('public.family_members')
      AND tgname = 'family_members_tree_changed'
      AND tgattr = ''::int2vector
      AND tgenabled = 'O'
      AND NOT tgisinternal
  ) AS members_trigger_ready,
  EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = to_regclass('public.family_tree_node_preferences')
      AND tgname = 'family_node_preferences_tree_changed'
      AND tgenabled = 'O'
      AND NOT tgisinternal
  ) AS preferences_trigger_ready;
