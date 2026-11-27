# Foundation requests from slice admin-users

1. FOUNDATION REQUEST: `packages/db/prisma/schema/auth.prisma` + migration - add
   `mustChangePassword Boolean @default(false) @map("must_change_password")` to `User` - admin
   password reset should force a change at next login, and nothing in the schema can carry that today
   (the `unregistered` status cannot be used: the `session.create.before` hook in `lib/auth.ts` blocks
   every non-active user, so they could never sign in to change it). Once it lands:
   `resetPassword` sets it to true; the accounts slice redirects users with the flag to change-password
   and clears it on success; expose it in `user.additionalFields` (`input: false`).

2. FOUNDATION REQUEST: `apps/web/src/components/ui/dialog.tsx` - use `useId()` for the title id
   instead of the fixed `id="dialog-title"` - with more than one `<Dialog>` on a page every dialog
   gets the first one's accessible name. Workaround in `features/admin-users/user-actions.tsx`:
   only the open dialog is mounted.
   ```diff
   -export function Dialog({ open, onClose, title, description, actions, children }: DialogProps) {
   -  const ref = useRef<HTMLDialogElement>(null);
   +export function Dialog({ open, onClose, title, description, actions, children }: DialogProps) {
   +  const ref = useRef<HTMLDialogElement>(null);
   +  const titleId = useId();
   ...
   -      aria-labelledby="dialog-title"
   +      aria-labelledby={titleId}
   ...
   -          <h2 id="dialog-title" ...
   +          <h2 id={titleId} ...
   ```

3. FOUNDATION NOTE: `apps/web/src/components/ui/field.tsx` `FormField` calls `Children.only` +
   `cloneElement`. A server component that passes `<Input>`/`<Select>` children crashes SSR with
   "React.Children.only expected to receive a single React element child" (the browser then
   recovers, so it looks fine). Either document "use FormField only from client components" in
   DESIGN.md or make it tolerate server children. Workaround here: `features/admin-users/filters.tsx`
   is a client component.
