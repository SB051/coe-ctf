-- AlterTable
ALTER TABLE "users" ADD COLUMN     "must_change_password" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "score_transaction_corrections" (
    "id" UUID NOT NULL,
    "transaction_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "deleted_by" UUID NOT NULL,
    "deleted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "score_transaction_corrections_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "score_transaction_corrections_event_id_deleted_at_idx" ON "score_transaction_corrections"("event_id", "deleted_at");

-- AddForeignKey
ALTER TABLE "score_transaction_corrections" ADD CONSTRAINT "score_transaction_corrections_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "score_transaction_corrections" ADD CONSTRAINT "score_transaction_corrections_deleted_by_fkey" FOREIGN KEY ("deleted_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ============================================================================
-- RAW SQL (not expressible in schema.prisma). Review every later generated migration:
-- it must not drop these (see CONVENTIONS.md "Raw SQL the schema cannot express").
-- ============================================================================

-- Display names are unique case-insensitively; empty = not chosen yet (Google sign-up -> /setup).
CREATE UNIQUE INDEX "users_display_name_lower_uq" ON "users" (lower("display_name"))
  WHERE "display_name" <> '';

-- Course type names are unique case-insensitively (the API pre-checks; this closes the race).
CREATE UNIQUE INDEX "course_types_name_lower_uq" ON "course_types" (lower("name"));

-- One active content per position per course. Deferred to commit, because renumbering inside a
-- transaction passes through duplicates; a partial unique index cannot be deferred, an EXCLUDE can.
ALTER TABLE "course_contents" ADD CONSTRAINT "course_contents_position_uq"
  EXCLUDE USING btree ("course_id" WITH =, "position" WITH =) WHERE ("status" = 'active')
  DEFERRABLE INITIALLY DEFERRED;
