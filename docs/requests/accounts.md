# Foundation requests from the accounts slice

1. `apps/api/src/plugins/auth.ts` - `currentUser()` should reject users whose `status !== "active"`
   (401). Why: ACC-T10 / X-6, a user suspended mid-session must be treated as anonymous on the next
   request. Today only new sign-ins are blocked (session.create.before). Proposed diff: select
   `status` in the session user (it is an additionalField) and `if (u.status !== "active") throw new
   ApiError(401, "UNAUTHENTICATED", "กรุณาเข้าสู่ระบบก่อน")`. Until then admin-users should delete the
   user's sessions when suspending.

2. `apps/web/src/app/(app)/layout.tsx` - redirect to `/setup` when `user.name` is empty, except on
   `/setup` itself (ACC-T12). Why: a Google user who skips the setup page can still browse with no
   display name. Workaround in place: Google sign-in uses `newUserCallbackURL: "/setup"`, password
   login and `/profile` redirect there when the name is empty, and registration requires a name.
