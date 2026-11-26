# Foundation requests from the admin-events slice

## 1. Audit table for score-ledger corrections (needed)

FOUNDATION REQUEST: `packages/db/prisma/schema/scoring.prisma` + new migration
- What: an append-only table that records every admin hard-delete of a `score_transactions` row.
- Why: the brief requires "log who and when, plus a required reason" (spec B-35). No table can hold
  this today. The slice currently writes one JSON line to the API log (`console.warn`, key
  `"audit":"score_transaction.delete"`) with the actor, time, reason and the full deleted row.
  See `apps/api/src/features/admin-events/service.ts` `deleteTransaction` (marked `shortcut:`).
- Proposed model:

```prisma
/// One row per admin ledger correction (the only DELETE on score_transactions). Never updated or deleted.
model ScoreTransactionCorrection {
  id            String   @id @default(uuid()) @db.Uuid
  transactionId String   @map("transaction_id") @db.Uuid   // no FK: the row is gone
  eventId       String   @map("event_id") @db.Uuid
  reason        String
  snapshot      Json                                        // the deleted row as it was
  deletedById   String   @map("deleted_by") @db.Uuid
  deletedAt     DateTime @default(now()) @map("deleted_at") @db.Timestamptz(3)

  event     Event @relation(fields: [eventId], references: [id])
  deletedBy User  @relation("ScoreTxCorrectionBy", fields: [deletedById], references: [id])

  @@index([eventId, deletedAt])
  @@map("score_transaction_corrections")
}
```
Once it exists, `deleteTransaction` should do the delete and this insert in one `$transaction`.
A ledger page panel can then list the corrections.

## 2. Contributor entry point in the player shell (nice to have)

FOUNDATION REQUEST: `apps/web/src/components/shells/player-shell.tsx`
- What: a nav link to `/manage/events` ("การแข่งขันที่ร่วมจัด"), shown only to users who hold an
  active `contributor` EventRole, or always shown if that is simpler.
- Why: contributors get a read-only view of their events at `/manage/events` (the admin route group
  is admin-only by layout). Without a link they need the URL.
