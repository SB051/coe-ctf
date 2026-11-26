# Foundation requests from the admin-content slice

1. `apps/api/src/plugins/storage.ts` - let `signedUrl` take `contentType` (maps to `ResponseContentType`).
   Why: challenge files must always download as `application/octet-stream`. Today the slice relies on
   storing the object with that type and on MinIO adding `X-Content-Type-Options: nosniff` itself
   (verified in tests). A different S3 backend may not add nosniff; forcing the response type on the
   signed URL makes it independent of how the object was stored (e.g. migrated GridFS files).
   Proposed diff: `signedUrl(key, opts: { expiresIn?; downloadName?; contentType? })` ->
   `ResponseContentType: opts.contentType`.

2. `CONVENTIONS.md` section 8 lists `views/admin/organizations.py` under admin-events, but the
   coordinator assigned organizations to admin-content. This slice ships `/api/admin/organizations/*`
   and the public logo route `GET /api/organizations/:id/logo`; admin-events should not duplicate them.
