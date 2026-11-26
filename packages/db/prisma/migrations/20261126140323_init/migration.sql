-- CreateEnum
CREATE TYPE "RecordStatus" AS ENUM ('active', 'deleted');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('active', 'suspended', 'unregistered');

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('admin', 'staff', 'user');

-- CreateEnum
CREATE TYPE "EventType" AS ENUM ('solo', 'team');

-- CreateEnum
CREATE TYPE "EventRoleKind" AS ENUM ('competitor', 'contributor');

-- CreateEnum
CREATE TYPE "AnswerType" AS ENUM ('flag', 'plaintext');

-- CreateEnum
CREATE TYPE "HardLevel" AS ENUM ('easy', 'medium', 'hard');

-- CreateEnum
CREATE TYPE "ScoreTransactionType" AS ENUM ('answer', 'hint');

-- CreateEnum
CREATE TYPE "ScoreTransactionStatus" AS ENUM ('first_blood', 'success', 'fail', 'hint');

-- CreateEnum
CREATE TYPE "CourseContentType" AS ENUM ('header', 'section', 'question');

-- CreateEnum
CREATE TYPE "CourseTransactionType" AS ENUM ('section', 'question');

-- CreateEnum
CREATE TYPE "CourseTransactionResult" AS ENUM ('success', 'failed');

-- CreateEnum
CREATE TYPE "MediaType" AS ENUM ('image', 'file');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "display_name" VARCHAR(255) NOT NULL DEFAULT '',
    "email" VARCHAR(128) NOT NULL,
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "picture_url" TEXT,
    "username" VARCHAR(64),
    "display_username" VARCHAR(64),
    "first_name" VARCHAR(128) NOT NULL DEFAULT '',
    "last_name" VARCHAR(128) NOT NULL DEFAULT '',
    "phone_number" VARCHAR(10) NOT NULL DEFAULT '',
    "avatar_key" TEXT,
    "roles" "UserRole"[] DEFAULT ARRAY['user']::"UserRole"[],
    "status" "UserStatus" NOT NULL DEFAULT 'active',
    "organization_id" UUID,
    "resources" JSONB NOT NULL DEFAULT '{}',
    "last_login_at" TIMESTAMPTZ(3),
    "legacy_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "token" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accounts" (
    "id" UUID NOT NULL,
    "account_id" TEXT NOT NULL,
    "provider_id" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "access_token" TEXT,
    "refresh_token" TEXT,
    "id_token" TEXT,
    "access_token_expires_at" TIMESTAMPTZ(3),
    "refresh_token_expires_at" TIMESTAMPTZ(3),
    "scope" TEXT,
    "password" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verifications" (
    "id" UUID NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "level_configs" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL DEFAULT 'level_config',
    "level_exp_table" JSONB NOT NULL,
    "legacy_id" TEXT,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "level_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categories" (
    "id" UUID NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "legacy_id" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "updated_by" UUID,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "challenges" (
    "id" UUID NOT NULL,
    "name" VARCHAR(256) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "category_id" UUID,
    "hard_level" "HardLevel",
    "hint" TEXT NOT NULL DEFAULT '',
    "answer" VARCHAR(512) NOT NULL,
    "answer_type" "AnswerType" NOT NULL DEFAULT 'flag',
    "challenge_url" TEXT NOT NULL DEFAULT '',
    "legacy_id" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "updated_by" UUID,

    CONSTRAINT "challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "challenge_resources" (
    "id" UUID NOT NULL,
    "challenge_id" UUID NOT NULL,
    "file_key" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "content_type" TEXT NOT NULL DEFAULT 'application/octet-stream',
    "size" INTEGER NOT NULL DEFAULT 0,
    "legacy_id" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "updated_by" UUID,

    CONSTRAINT "challenge_resources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_types" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "legacy_id" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "updated_by" UUID,

    CONSTRAINT "course_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "courses" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "level" TEXT NOT NULL DEFAULT '',
    "owner_id" UUID NOT NULL,
    "type_id" UUID NOT NULL,
    "cover_media_id" UUID,
    "legacy_id" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "updated_by" UUID,

    CONSTRAINT "courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_contents" (
    "id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "type" "CourseContentType" NOT NULL,
    "exp" INTEGER NOT NULL DEFAULT 0,
    "position" INTEGER NOT NULL,
    "header" TEXT NOT NULL,
    "header_description" TEXT NOT NULL DEFAULT '',
    "header_media_id" UUID,
    "content" TEXT NOT NULL DEFAULT '',
    "question_challenge_id" UUID,
    "legacy_id" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "updated_by" UUID,

    CONSTRAINT "course_contents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enrollments" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 1,
    "last_accessed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "legacy_id" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_transactions" (
    "id" UUID NOT NULL,
    "type" "CourseTransactionType" NOT NULL,
    "course_id" UUID NOT NULL,
    "content_id" UUID NOT NULL,
    "question_challenge_id" UUID,
    "user_id" UUID NOT NULL,
    "result" "CourseTransactionResult" NOT NULL DEFAULT 'success',
    "answer" TEXT NOT NULL DEFAULT '',
    "legacy_id" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "events" (
    "id" UUID NOT NULL,
    "code" VARCHAR(256) NOT NULL,
    "name" VARCHAR(256) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "type" "EventType" NOT NULL DEFAULT 'solo',
    "flag_prefix" TEXT NOT NULL,
    "started_at" TIMESTAMPTZ(3) NOT NULL,
    "ended_at" TIMESTAMPTZ(3) NOT NULL,
    "register_started_at" TIMESTAMPTZ(3) NOT NULL,
    "register_ended_at" TIMESTAMPTZ(3) NOT NULL,
    "publish_started_at" TIMESTAMPTZ(3) NOT NULL,
    "publish_ended_at" TIMESTAMPTZ(3) NOT NULL,
    "legacy_id" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "updated_by" UUID,

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_challenges" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "challenge_id" UUID NOT NULL,
    "first_blood_score" INTEGER NOT NULL DEFAULT 0,
    "success_score" INTEGER NOT NULL DEFAULT 0,
    "hint_score" INTEGER NOT NULL DEFAULT 0,
    "fail_score" INTEGER NOT NULL DEFAULT 0,
    "legacy_id" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "updated_by" UUID,

    CONSTRAINT "event_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_roles" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "EventRoleKind" NOT NULL DEFAULT 'competitor',
    "legacy_id" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "updated_by" UUID,

    CONSTRAINT "event_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_competitors" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "team_id" UUID,
    "team_name" TEXT NOT NULL DEFAULT '',
    "legacy_id" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "updated_by" UUID,

    CONSTRAINT "event_competitors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media" (
    "id" UUID NOT NULL,
    "file_key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "MediaType" NOT NULL,
    "content_type" TEXT NOT NULL DEFAULT 'application/octet-stream',
    "size" INTEGER NOT NULL DEFAULT 0,
    "is_encrypted" BOOLEAN NOT NULL DEFAULT false,
    "ip_address" TEXT NOT NULL DEFAULT '0.0.0.0',
    "owner_id" UUID,
    "legacy_id" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organizations" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "province" TEXT NOT NULL DEFAULT '',
    "image_key" TEXT,
    "legacy_id" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "updated_by" UUID,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "score_transactions" (
    "id" UUID NOT NULL,
    "type" "ScoreTransactionType" NOT NULL,
    "status" "ScoreTransactionStatus" NOT NULL DEFAULT 'fail',
    "score" INTEGER NOT NULL,
    "event_id" UUID NOT NULL,
    "event_challenge_id" UUID NOT NULL,
    "answer" TEXT NOT NULL DEFAULT '',
    "team_id" UUID,
    "user_id" UUID NOT NULL,
    "legacy_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "score_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "organization_id" UUID,
    "organization_name" TEXT NOT NULL DEFAULT '',
    "picture_key" TEXT,
    "legacy_id" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "updated_by" UUID,

    CONSTRAINT "teams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_members" (
    "team_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "joined_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_members_pkey" PRIMARY KEY ("team_id","user_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE UNIQUE INDEX "users_legacy_id_key" ON "users"("legacy_id");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_key" ON "sessions"("token");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "accounts_user_id_idx" ON "accounts"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_provider_id_account_id_key" ON "accounts"("provider_id", "account_id");

-- CreateIndex
CREATE INDEX "verifications_identifier_idx" ON "verifications"("identifier");

-- CreateIndex
CREATE UNIQUE INDEX "level_configs_key_key" ON "level_configs"("key");

-- CreateIndex
CREATE UNIQUE INDEX "level_configs_legacy_id_key" ON "level_configs"("legacy_id");

-- CreateIndex
CREATE UNIQUE INDEX "categories_name_key" ON "categories"("name");

-- CreateIndex
CREATE UNIQUE INDEX "categories_legacy_id_key" ON "categories"("legacy_id");

-- CreateIndex
CREATE INDEX "categories_status_idx" ON "categories"("status");

-- CreateIndex
CREATE UNIQUE INDEX "challenges_legacy_id_key" ON "challenges"("legacy_id");

-- CreateIndex
CREATE INDEX "challenges_category_id_status_idx" ON "challenges"("category_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "challenge_resources_legacy_id_key" ON "challenge_resources"("legacy_id");

-- CreateIndex
CREATE INDEX "challenge_resources_challenge_id_status_idx" ON "challenge_resources"("challenge_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "course_types_legacy_id_key" ON "course_types"("legacy_id");

-- CreateIndex
CREATE UNIQUE INDEX "courses_legacy_id_key" ON "courses"("legacy_id");

-- CreateIndex
CREATE INDEX "courses_status_idx" ON "courses"("status");

-- CreateIndex
CREATE UNIQUE INDEX "course_contents_legacy_id_key" ON "course_contents"("legacy_id");

-- CreateIndex
CREATE INDEX "course_contents_course_id_status_position_idx" ON "course_contents"("course_id", "status", "position");

-- CreateIndex
CREATE UNIQUE INDEX "enrollments_legacy_id_key" ON "enrollments"("legacy_id");

-- CreateIndex
CREATE UNIQUE INDEX "enrollments_user_id_course_id_key" ON "enrollments"("user_id", "course_id");

-- CreateIndex
CREATE UNIQUE INDEX "course_transactions_legacy_id_key" ON "course_transactions"("legacy_id");

-- CreateIndex
CREATE INDEX "course_transactions_user_id_created_at_idx" ON "course_transactions"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "course_transactions_course_id_user_id_idx" ON "course_transactions"("course_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "events_code_key" ON "events"("code");

-- CreateIndex
CREATE UNIQUE INDEX "events_legacy_id_key" ON "events"("legacy_id");

-- CreateIndex
CREATE INDEX "events_status_publish_started_at_idx" ON "events"("status", "publish_started_at");

-- CreateIndex
CREATE UNIQUE INDEX "event_challenges_legacy_id_key" ON "event_challenges"("legacy_id");

-- CreateIndex
CREATE UNIQUE INDEX "event_challenges_event_id_challenge_id_key" ON "event_challenges"("event_id", "challenge_id");

-- CreateIndex
CREATE UNIQUE INDEX "event_roles_legacy_id_key" ON "event_roles"("legacy_id");

-- CreateIndex
CREATE UNIQUE INDEX "event_roles_event_id_user_id_key" ON "event_roles"("event_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "event_competitors_legacy_id_key" ON "event_competitors"("legacy_id");

-- CreateIndex
CREATE INDEX "event_competitors_event_id_idx" ON "event_competitors"("event_id");

-- CreateIndex
CREATE UNIQUE INDEX "media_legacy_id_key" ON "media"("legacy_id");

-- CreateIndex
CREATE INDEX "media_owner_id_status_idx" ON "media"("owner_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "organizations_legacy_id_key" ON "organizations"("legacy_id");

-- CreateIndex
CREATE INDEX "organizations_status_idx" ON "organizations"("status");

-- CreateIndex
CREATE UNIQUE INDEX "score_transactions_legacy_id_key" ON "score_transactions"("legacy_id");

-- CreateIndex
CREATE INDEX "score_transactions_event_id_team_id_score_idx" ON "score_transactions"("event_id", "team_id", "score");

-- CreateIndex
CREATE INDEX "score_transactions_event_id_user_id_score_idx" ON "score_transactions"("event_id", "user_id", "score");

-- CreateIndex
CREATE INDEX "score_transactions_event_id_created_at_idx" ON "score_transactions"("event_id", "created_at");

-- CreateIndex
CREATE INDEX "score_transactions_event_challenge_id_status_idx" ON "score_transactions"("event_challenge_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "teams_legacy_id_key" ON "teams"("legacy_id");

-- CreateIndex
CREATE INDEX "teams_event_id_status_idx" ON "teams"("event_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "teams_id_event_id_key" ON "teams"("id", "event_id");

-- CreateIndex
CREATE UNIQUE INDEX "team_members_event_id_user_id_key" ON "team_members"("event_id", "user_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "categories" ADD CONSTRAINT "categories_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "categories" ADD CONSTRAINT "categories_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenge_resources" ADD CONSTRAINT "challenge_resources_challenge_id_fkey" FOREIGN KEY ("challenge_id") REFERENCES "challenges"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenge_resources" ADD CONSTRAINT "challenge_resources_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenge_resources" ADD CONSTRAINT "challenge_resources_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_types" ADD CONSTRAINT "course_types_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_types" ADD CONSTRAINT "course_types_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "course_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_cover_media_id_fkey" FOREIGN KEY ("cover_media_id") REFERENCES "media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_contents" ADD CONSTRAINT "course_contents_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_contents" ADD CONSTRAINT "course_contents_header_media_id_fkey" FOREIGN KEY ("header_media_id") REFERENCES "media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_contents" ADD CONSTRAINT "course_contents_question_challenge_id_fkey" FOREIGN KEY ("question_challenge_id") REFERENCES "challenges"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_contents" ADD CONSTRAINT "course_contents_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_contents" ADD CONSTRAINT "course_contents_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_transactions" ADD CONSTRAINT "course_transactions_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_transactions" ADD CONSTRAINT "course_transactions_content_id_fkey" FOREIGN KEY ("content_id") REFERENCES "course_contents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_transactions" ADD CONSTRAINT "course_transactions_question_challenge_id_fkey" FOREIGN KEY ("question_challenge_id") REFERENCES "challenges"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_transactions" ADD CONSTRAINT "course_transactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_challenges" ADD CONSTRAINT "event_challenges_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_challenges" ADD CONSTRAINT "event_challenges_challenge_id_fkey" FOREIGN KEY ("challenge_id") REFERENCES "challenges"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_challenges" ADD CONSTRAINT "event_challenges_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_challenges" ADD CONSTRAINT "event_challenges_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_roles" ADD CONSTRAINT "event_roles_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_roles" ADD CONSTRAINT "event_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_roles" ADD CONSTRAINT "event_roles_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_roles" ADD CONSTRAINT "event_roles_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_competitors" ADD CONSTRAINT "event_competitors_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_competitors" ADD CONSTRAINT "event_competitors_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_competitors" ADD CONSTRAINT "event_competitors_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_competitors" ADD CONSTRAINT "event_competitors_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media" ADD CONSTRAINT "media_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "score_transactions" ADD CONSTRAINT "score_transactions_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "score_transactions" ADD CONSTRAINT "score_transactions_event_challenge_id_fkey" FOREIGN KEY ("event_challenge_id") REFERENCES "event_challenges"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "score_transactions" ADD CONSTRAINT "score_transactions_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "score_transactions" ADD CONSTRAINT "score_transactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_team_id_event_id_fkey" FOREIGN KEY ("team_id", "event_id") REFERENCES "teams"("id", "event_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ============================================================================
-- RAW SQL: things schema.prisma cannot express. Prisma ignores CHECK constraints,
-- but it does NOT know these partial indexes. Every future migration generated by
-- `prisma migrate dev` must be reviewed: delete any `DROP INDEX "score_tx_*"` /
-- `DROP INDEX "course_tx_*"` lines it adds. See CONVENTIONS.md.
-- ============================================================================

-- Scoring bounds (legacy IntField min/max)
ALTER TABLE "event_challenges"
  ADD CONSTRAINT "event_challenges_first_blood_score_check" CHECK ("first_blood_score" >= 0),
  ADD CONSTRAINT "event_challenges_success_score_check"     CHECK ("success_score" >= 0),
  ADD CONSTRAINT "event_challenges_hint_score_check"        CHECK ("hint_score" <= 0),
  ADD CONSTRAINT "event_challenges_fail_score_check"        CHECK ("fail_score" <= 0);

-- Ledger shape: team events always carry team_id is enforced in the API; here only type/status pairing.
ALTER TABLE "score_transactions"
  ADD CONSTRAINT "score_transactions_type_status_check" CHECK (
    ("type" = 'hint' AND "status" = 'hint') OR ("type" = 'answer' AND "status" <> 'hint')
  );

-- First blood: exactly one per event challenge, whoever's INSERT commits first wins.
CREATE UNIQUE INDEX "score_tx_first_blood_uq" ON "score_transactions" ("event_challenge_id")
  WHERE "status" = 'first_blood';

-- One solve per team (team events) / per user (solo events).
CREATE UNIQUE INDEX "score_tx_team_solve_uq" ON "score_transactions" ("event_challenge_id", "team_id")
  WHERE "status" IN ('first_blood', 'success') AND "team_id" IS NOT NULL;
CREATE UNIQUE INDEX "score_tx_user_solve_uq" ON "score_transactions" ("event_challenge_id", "user_id")
  WHERE "status" IN ('first_blood', 'success') AND "team_id" IS NULL;

-- Hint penalty charged once per team / user.
CREATE UNIQUE INDEX "score_tx_team_hint_uq" ON "score_transactions" ("event_challenge_id", "team_id")
  WHERE "type" = 'hint' AND "team_id" IS NOT NULL;
CREATE UNIQUE INDEX "score_tx_user_hint_uq" ON "score_transactions" ("event_challenge_id", "user_id")
  WHERE "type" = 'hint' AND "team_id" IS NULL;

-- Course page completion is idempotent (EXP counted once).
CREATE UNIQUE INDEX "course_tx_success_uq" ON "course_transactions" ("content_id", "user_id")
  WHERE "result" = 'success';
