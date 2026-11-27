# Play slice: shared-file requests and notes

## FOUNDATION REQUESTS

1. `apps/web/src/components/shells/public-shell.tsx`: add `{ href: "/scoreboard", label: "ตารางคะแนน" }` to `links`.
   Why: the public scoreboard list (`/scoreboard`, legacy `/events/dashboards`) is only reachable from the landing
   page schedule today. Not patched locally.
2. (Optional, PO Q10) `packages/db/prisma/schema/events.prisma`: `publicScoreboard Boolean @default(true)` on `Event`
   if some published events must keep their scoreboard private. Today: public = active + inside the publish window.

## Shared files touched (allowed or flagged as demo for this slice)

- `apps/api/src/app.ts`: the one import + `.use(playRoutes)` line.
- `apps/web/src/app/(public)/page.tsx`: demo schedule replaced with `GET /api/public/events` (the file said the play
  slice replaces it). Hero traces now show real events.
- `apps/web/src/app/(app)/home/page.tsx`: demo event panel replaced with `features/play/my-events.tsx`. The course
  panels are untouched demo data for the learn slice (expect a trivial merge there).

## Swap points for merge with admin-content

- File download: `resourceFor()` in `apps/api/src/features/play/service.ts` + route `GET /api/events/:id/files/:fileId`
  (board links to it). Replace with admin-content's `challengeFileDownloadUrl` / `/api/challenge-files/:id/download`.
- Flag check: `isCorrect()` in the same file (trims surrounding whitespace per the PO brief; not constant-time).
