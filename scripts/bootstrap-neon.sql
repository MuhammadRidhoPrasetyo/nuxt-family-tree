-- Inisialisasi database Neon kosong hingga migrasi 0005.
-- Isi admin_email dan admin_password_hash di blok "Super admin pertama" sebelum menjalankan seluruh file.
-- admin_password_hash menerima hash scrypt Better Auth atau bcrypt $2a$, $2b$, atau $2y$.
-- Jalankan seluruh file sekaligus agar skema, role, dan akun dibuat dalam satu transaksi.

BEGIN;
SET LOCAL search_path = public;

DO $$
BEGIN
  IF to_regclass('public."user"') IS NOT NULL
    OR to_regclass('drizzle.__drizzle_migrations') IS NOT NULL THEN
    RAISE EXCEPTION 'Database aplikasi sudah terinisialisasi. Gunakan database kosong.';
  END IF;
END
$$;

-- Drizzle migration 0000_lazy_jazinda
CREATE TYPE "public"."date_precision" AS ENUM('FULL', 'YEAR_MONTH', 'YEAR', 'UNKNOWN');
CREATE TYPE "public"."donation_status" AS ENUM('PENDING', 'PAID', 'FAILED', 'REFUNDED');
CREATE TYPE "public"."family_role" AS ENUM('OWNER', 'ADMIN', 'EDITOR', 'VIEWER');
CREATE TYPE "public"."gender" AS ENUM('MALE', 'FEMALE', 'UNKNOWN');
CREATE TYPE "public"."invitation_role" AS ENUM('EDITOR', 'VIEWER');
CREATE TYPE "public"."marriage_status" AS ENUM('MARRIED', 'DIVORCED', 'WIDOWED', 'SEPARATED', 'UNKNOWN');
CREATE TYPE "public"."media_type" AS ENUM('PHOTO', 'DOCUMENT', 'VIDEO', 'OTHER');
CREATE TYPE "public"."member_relation" AS ENUM('BIOLOGICAL', 'ADOPTED', 'STEP', 'FOSTER', 'UNKNOWN');
CREATE TYPE "public"."parent_role" AS ENUM('FATHER', 'MOTHER', 'PARENT', 'GUARDIAN');
CREATE TYPE "public"."user_role" AS ENUM('USER', 'ADMIN', 'SUPER_ADMIN');
CREATE TYPE "public"."user_status" AS ENUM('ACTIVE', 'SUSPENDED', 'DELETED');
CREATE TYPE "public"."visibility" AS ENUM('PRIVATE', 'INVITE_ONLY', 'PUBLIC');
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text,
	"family_id" uuid,
	"action" varchar(100) NOT NULL,
	"table_name" varchar(100) NOT NULL,
	"record_id" varchar(255),
	"old_value" jsonb,
	"new_value" jsonb,
	"ip_address" varchar(50),
	"user_agent" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "donations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text,
	"family_id" uuid,
	"donor_name" varchar(150),
	"donor_email" varchar(255),
	"amount" numeric(12, 2) NOT NULL,
	"currency" varchar(10) DEFAULT 'IDR' NOT NULL,
	"payment_provider" varchar(50),
	"payment_reference" varchar(150),
	"status" "donation_status" DEFAULT 'PENDING' NOT NULL,
	"paid_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "families" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_user_id" text NOT NULL,
	"name" varchar(150) NOT NULL,
	"slug" varchar(180) NOT NULL,
	"description" text,
	"visibility" "visibility" DEFAULT 'PRIVATE' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
);

CREATE TABLE "family_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"full_name" varchar(150) NOT NULL,
	"nickname" varchar(100),
	"gender" "gender" DEFAULT 'UNKNOWN' NOT NULL,
	"birth_place" varchar(100),
	"birth_date" date,
	"birth_date_precision" date_precision DEFAULT 'UNKNOWN' NOT NULL,
	"is_alive" boolean DEFAULT true NOT NULL,
	"death_date" date,
	"death_place" varchar(100),
	"death_date_precision" date_precision DEFAULT 'UNKNOWN' NOT NULL,
	"occupation" varchar(100),
	"education" varchar(100),
	"religion" varchar(50),
	"phone" varchar(30),
	"email" varchar(150),
	"address" text,
	"bio" text,
	"notes_private" text,
	"photo_url" text,
	"created_by" text,
	"updated_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
);

CREATE TABLE "family_user_roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"role" "family_role" DEFAULT 'VIEWER' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "family_user_roles_family_user_unique" UNIQUE("family_id","user_id")
);

CREATE TABLE "invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"email" varchar(255) NOT NULL,
	"token" varchar(255) NOT NULL,
	"role" "invitation_role" DEFAULT 'VIEWER' NOT NULL,
	"invited_by" text NOT NULL,
	"expired_at" timestamp NOT NULL,
	"accepted_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "marriages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"partner_1_id" uuid NOT NULL,
	"partner_2_id" uuid NOT NULL,
	"marriage_date" date,
	"marriage_place" varchar(100),
	"status" "marriage_status" DEFAULT 'UNKNOWN' NOT NULL,
	"ended_at" date,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "marriages_partners_not_same_check" CHECK ("marriages"."partner_1_id" <> "marriages"."partner_2_id")
);

CREATE TABLE "media_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"family_member_id" uuid,
	"file_name" varchar(255) NOT NULL,
	"file_path" text NOT NULL,
	"mime_type" varchar(100) NOT NULL,
	"file_size" bigint NOT NULL,
	"media_type" "media_type" DEFAULT 'OTHER' NOT NULL,
	"uploaded_by" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "parent_child_relations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"parent_id" uuid NOT NULL,
	"child_id" uuid NOT NULL,
	"relation_type" "member_relation" DEFAULT 'BIOLOGICAL' NOT NULL,
	"parent_role" "parent_role" DEFAULT 'PARENT' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "parent_child_relation_unique" UNIQUE("parent_id","child_id","relation_type"),
	CONSTRAINT "parent_child_not_same_check" CHECK ("parent_child_relations"."parent_id" <> "parent_child_relations"."child_id")
);

CREATE TABLE "privacy_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"show_living_people" boolean DEFAULT false NOT NULL,
	"show_birth_date" boolean DEFAULT false NOT NULL,
	"show_death_date" boolean DEFAULT true NOT NULL,
	"show_contact" boolean DEFAULT false NOT NULL,
	"allow_export" boolean DEFAULT false NOT NULL,
	"allow_guest_view" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);

CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" varchar(150) NOT NULL,
	"email" varchar(255) NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"role" "user_role" DEFAULT 'USER' NOT NULL,
	"status" "user_status" DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);

CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "donations" ADD CONSTRAINT "donations_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "donations" ADD CONSTRAINT "donations_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "families" ADD CONSTRAINT "families_owner_user_id_user_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "family_members" ADD CONSTRAINT "family_members_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "family_members" ADD CONSTRAINT "family_members_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "family_members" ADD CONSTRAINT "family_members_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "family_user_roles" ADD CONSTRAINT "family_user_roles_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "family_user_roles" ADD CONSTRAINT "family_user_roles_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_invited_by_user_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "marriages" ADD CONSTRAINT "marriages_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "marriages" ADD CONSTRAINT "marriages_partner_1_id_family_members_id_fk" FOREIGN KEY ("partner_1_id") REFERENCES "public"."family_members"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "marriages" ADD CONSTRAINT "marriages_partner_2_id_family_members_id_fk" FOREIGN KEY ("partner_2_id") REFERENCES "public"."family_members"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "media_files" ADD CONSTRAINT "media_files_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "media_files" ADD CONSTRAINT "media_files_family_member_id_family_members_id_fk" FOREIGN KEY ("family_member_id") REFERENCES "public"."family_members"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "media_files" ADD CONSTRAINT "media_files_uploaded_by_user_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "parent_child_relations" ADD CONSTRAINT "parent_child_relations_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "parent_child_relations" ADD CONSTRAINT "parent_child_relations_parent_id_family_members_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."family_members"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "parent_child_relations" ADD CONSTRAINT "parent_child_relations_child_id_family_members_id_fk" FOREIGN KEY ("child_id") REFERENCES "public"."family_members"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "privacy_settings" ADD CONSTRAINT "privacy_settings_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
CREATE UNIQUE INDEX "families_slug_idx" ON "families" USING btree ("slug");
CREATE INDEX "families_owner_user_id_idx" ON "families" USING btree ("owner_user_id");
CREATE INDEX "families_visibility_idx" ON "families" USING btree ("visibility");
CREATE INDEX "family_members_family_id_idx" ON "family_members" USING btree ("family_id");
CREATE INDEX "family_members_full_name_idx" ON "family_members" USING btree ("full_name");
CREATE INDEX "family_members_is_alive_idx" ON "family_members" USING btree ("is_alive");
CREATE INDEX "family_members_birth_date_idx" ON "family_members" USING btree ("birth_date");
CREATE UNIQUE INDEX "invitations_token_idx" ON "invitations" USING btree ("token");
CREATE INDEX "invitations_email_idx" ON "invitations" USING btree ("email");
CREATE INDEX "invitations_family_id_idx" ON "invitations" USING btree ("family_id");
CREATE INDEX "marriages_family_id_idx" ON "marriages" USING btree ("family_id");
CREATE INDEX "marriages_partner_1_id_idx" ON "marriages" USING btree ("partner_1_id");
CREATE INDEX "marriages_partner_2_id_idx" ON "marriages" USING btree ("partner_2_id");
CREATE INDEX "media_files_family_id_idx" ON "media_files" USING btree ("family_id");
CREATE INDEX "media_files_family_member_id_idx" ON "media_files" USING btree ("family_member_id");
CREATE INDEX "media_files_uploaded_by_idx" ON "media_files" USING btree ("uploaded_by");
CREATE INDEX "parent_child_relations_family_id_idx" ON "parent_child_relations" USING btree ("family_id");
CREATE INDEX "parent_child_relations_parent_id_idx" ON "parent_child_relations" USING btree ("parent_id");
CREATE INDEX "parent_child_relations_child_id_idx" ON "parent_child_relations" USING btree ("child_id");
CREATE UNIQUE INDEX "privacy_settings_family_id_idx" ON "privacy_settings" USING btree ("family_id");

-- Drizzle migration 0001_careful_vermin
CREATE TABLE "permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100) NOT NULL,
	"description" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "permissions_name_unique" UNIQUE("name")
);

CREATE TABLE "role_permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role_id" uuid NOT NULL,
	"permission_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "role_permissions_role_permission_unique" UNIQUE("role_id","permission_id")
);

CREATE TABLE "roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(50) NOT NULL,
	"description" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "roles_name_unique" UNIQUE("name")
);

CREATE TABLE "user_roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"role_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_roles_user_role_unique" UNIQUE("user_id","role_id")
);

ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_permissions_id_fk" FOREIGN KEY ("permission_id") REFERENCES "public"."permissions"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;

-- Drizzle migration 0002_special_makkari
ALTER TABLE "family_members" ADD COLUMN "position_x" integer;
ALTER TABLE "family_members" ADD COLUMN "position_y" integer;

-- Drizzle migration 0003_parched_nekra
CREATE TYPE "public"."node_view_mode" AS ENUM('CLASSIC_CARD', 'COMPACT_MINIMAL', 'DETAILED_PROFILE', 'MEMORIAL_STYLE');
CREATE TABLE "family_tree_node_preferences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"member_id" uuid NOT NULL,
	"node_view_mode" "node_view_mode",
	"show_photos" boolean,
	"show_birth_dates" boolean,
	"show_nicknames" boolean,
	"color_by_gender" boolean,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "family_tree_node_preferences_family_user_member_unique" UNIQUE("family_id","user_id","member_id")
);

CREATE TABLE "family_tree_preferences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"node_view_mode" "node_view_mode" DEFAULT 'CLASSIC_CARD' NOT NULL,
	"show_photos" boolean DEFAULT true NOT NULL,
	"show_birth_dates" boolean DEFAULT true NOT NULL,
	"show_nicknames" boolean DEFAULT true NOT NULL,
	"color_by_gender" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "family_tree_preferences_family_user_unique" UNIQUE("family_id","user_id")
);

ALTER TABLE "family_tree_node_preferences" ADD CONSTRAINT "family_tree_node_preferences_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "family_tree_node_preferences" ADD CONSTRAINT "family_tree_node_preferences_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "family_tree_node_preferences" ADD CONSTRAINT "family_tree_node_preferences_member_id_family_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."family_members"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "family_tree_preferences" ADD CONSTRAINT "family_tree_preferences_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "family_tree_preferences" ADD CONSTRAINT "family_tree_preferences_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
CREATE INDEX "family_tree_node_preferences_family_id_idx" ON "family_tree_node_preferences" USING btree ("family_id");
CREATE INDEX "family_tree_node_preferences_user_id_idx" ON "family_tree_node_preferences" USING btree ("user_id");
CREATE INDEX "family_tree_node_preferences_member_id_idx" ON "family_tree_node_preferences" USING btree ("member_id");
CREATE INDEX "family_tree_preferences_family_id_idx" ON "family_tree_preferences" USING btree ("family_id");
CREATE INDEX "family_tree_preferences_user_id_idx" ON "family_tree_preferences" USING btree ("user_id");

-- Drizzle migration 0004_global_donation_settings
CREATE TYPE "public"."donation_payment_method_type" AS ENUM('BANK_TRANSFER', 'QRIS');
CREATE TYPE "public"."donation_verification_status" AS ENUM('PENDING', 'UNDER_REVIEW', 'PAID', 'REJECTED');
CREATE TABLE "site_donation_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" "donation_payment_method_type" NOT NULL,
	"provider_name" varchar(100),
	"account_name" varchar(150),
	"account_number" varchar(50),
	"qr_image_url" text,
	"instructions" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

ALTER TABLE "donations" DROP CONSTRAINT "donations_family_id_families_id_fk";

ALTER TABLE "donations" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "donations" ALTER COLUMN "status" SET DATA TYPE "public"."donation_verification_status" USING (
	CASE
		WHEN "status"::text IN ('FAILED', 'REFUNDED') THEN 'REJECTED'
		ELSE "status"::text
	END
)::"public"."donation_verification_status";
ALTER TABLE "donations" ALTER COLUMN "status" SET DEFAULT 'PENDING';
ALTER TABLE "donations" ADD COLUMN "payment_method_id" uuid;
ALTER TABLE "donations" ADD COLUMN "is_anonymous" boolean DEFAULT false NOT NULL;
UPDATE "donations" SET "donor_name" = 'Anonim', "is_anonymous" = true WHERE "donor_name" IS NULL;
ALTER TABLE "donations" ALTER COLUMN "donor_name" SET NOT NULL;
ALTER TABLE "donations" ADD COLUMN "transfer_sender_name" varchar(150);
ALTER TABLE "donations" ADD COLUMN "transfer_note" text;
ALTER TABLE "donations" ADD COLUMN "proof_file_url" text;
ALTER TABLE "donations" ADD COLUMN "admin_note" text;
ALTER TABLE "donations" ADD COLUMN "verified_by" text;
ALTER TABLE "donations" ADD COLUMN "verified_at" timestamp;
ALTER TABLE "donations" ADD COLUMN "updated_at" timestamp DEFAULT now() NOT NULL;
ALTER TABLE "site_donation_settings" ADD CONSTRAINT "site_donation_settings_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
CREATE INDEX "site_donation_settings_type_idx" ON "site_donation_settings" USING btree ("type");
CREATE INDEX "site_donation_settings_is_active_idx" ON "site_donation_settings" USING btree ("is_active");
ALTER TABLE "donations" ADD CONSTRAINT "donations_payment_method_id_site_donation_settings_id_fk" FOREIGN KEY ("payment_method_id") REFERENCES "public"."site_donation_settings"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "donations" ADD CONSTRAINT "donations_verified_by_user_id_fk" FOREIGN KEY ("verified_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
CREATE INDEX "donations_user_id_idx" ON "donations" USING btree ("user_id");
CREATE INDEX "donations_payment_method_id_idx" ON "donations" USING btree ("payment_method_id");
CREATE INDEX "donations_status_idx" ON "donations" USING btree ("status");
CREATE INDEX "donations_created_at_idx" ON "donations" USING btree ("created_at");
ALTER TABLE "donations" DROP COLUMN "family_id";
ALTER TABLE "donations" DROP COLUMN "payment_provider";
ALTER TABLE "donations" DROP COLUMN "payment_reference";
DROP TYPE "public"."donation_status";

-- Drizzle migration 0005_absent_bedlam
CREATE TABLE "family_share_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"token" varchar(64) NOT NULL,
	"created_by" text,
	"expires_at" timestamp,
	"revoked_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);

ALTER TABLE "family_share_links" ADD CONSTRAINT "family_share_links_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "family_share_links" ADD CONSTRAINT "family_share_links_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
CREATE UNIQUE INDEX "family_share_links_token_idx" ON "family_share_links" USING btree ("token");
CREATE INDEX "family_share_links_family_id_idx" ON "family_share_links" USING btree ("family_id");

-- Riwayat ini sesuai dengan file migrasi sumber agar Drizzle bisa melanjutkan dari 0005.
CREATE SCHEMA IF NOT EXISTS drizzle;

CREATE TABLE drizzle.__drizzle_migrations (
  id serial PRIMARY KEY,
  hash text NOT NULL,
  created_at bigint
);

INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
VALUES
  ('66c8fdce86bf0ceb702ea1ace584b0b2ba4d3f481f5bae8410d55fcfbe2f5f57', 1782549776726),
  ('53f8eaea20d9477f680a5e2f6a8d77674aa6f3f0df1d79dbc8e7d47dc3bcca61', 1782566865445),
  ('df73e7a6ec8833a9188da7dc2ce36946acc1bde076b7db11837c187bdcf9317d', 1782599122539),
  ('1f2fa48cfd8745a5e80b804f82b27c31281ba0a1d3e8f23ae2aba6025da8a6d3', 1783254098081),
  ('370a8f8ce112f4143bbd424ebd5d90e75ed5e49a8283bbb9f26f67a67fe4fb11', 1797140520594),
  ('d12cb9f6b9fe6beff0cfdc0c62f3f30f9c2912c30ce069b6dd25000f67c19727', 1797141492061);

-- Super admin pertama
DO $$
DECLARE
  admin_email text := 'GANTI_EMAIL_SUPER_ADMIN';
  admin_password_hash text := 'GANTI_HASH_PASSWORD_BETTER_AUTH';
  admin_user_id text := gen_random_uuid()::text;
  super_admin_role_id uuid;
BEGIN
  admin_email := lower(btrim(admin_email));
  IF length(admin_email) > 255 OR admin_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' THEN
    RAISE EXCEPTION 'Isi admin_email dengan alamat email super admin.';
  END IF;

  IF admin_password_hash !~ '^[0-9a-f]{32}:[0-9a-f]{128}$'
    AND admin_password_hash !~ '^[$]2[aby][$](0[4-9]|[12][0-9]|3[01])[$][./A-Za-z0-9]{53}$' THEN
    RAISE EXCEPTION 'Isi admin_password_hash dengan hash scrypt Better Auth atau bcrypt yang valid.';
  END IF;

  INSERT INTO roles (name, description)
  VALUES
    ('ADMIN', 'Administrator role with full RBAC control'),
    ('USER', 'Default regular user role');

  INSERT INTO roles (name, description)
  VALUES ('SUPER_ADMIN', 'Super administrator role')
  RETURNING id INTO super_admin_role_id;

  INSERT INTO "user" (id, name, email, email_verified, role, status)
  VALUES (admin_user_id, 'Super Admin Family Tree', admin_email, true, 'SUPER_ADMIN', 'ACTIVE');

  INSERT INTO account (id, account_id, provider_id, user_id, password)
  VALUES (gen_random_uuid()::text, admin_user_id, 'credential', admin_user_id, admin_password_hash);

  INSERT INTO user_roles (user_id, role_id)
  VALUES (admin_user_id, super_admin_role_id);
END
$$;

COMMIT;
