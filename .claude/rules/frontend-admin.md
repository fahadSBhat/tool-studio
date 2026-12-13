---
description: Rules for the admin console (apps/hades)
paths:
  - "apps/hades/**"
---

# Admin rules (`apps/hades`)

Read before changing the admin console. It follows `frontend-web.md` (feature folders, thin routes, `@/services/http`, Zod everywhere) with the differences below. Reference feature: `src/features/login/`; reference authorization: `src/components/sidenav/`.

## One folder per feature

Same file set as web: `src/features/<feature>/<feature>.{tsx,components.tsx,constants.ts,schema.ts,services.ts,query.ts,utils.ts}`, `index.ts`, `__test__/`. Admin features are screens for the review queue, profiles, badges, subscriptions, tickets, plans, settings.

## Routing and access

- Route groups: `(auth)` for login, `(dashboard)` for everything else.
- The `(dashboard)` layout requires a session AND membership of the `staff` group; otherwise it redirects to `/login`. Authorization is also enforced by the API, never rely on the UI alone.
- Sidenav items are declared in `components/sidenav/sidenav.constants.ts` with an `auth: GroupName[]` list and filtered with `useAuthorization().hasAccess()`. A new admin page needs a menu entry with the right groups. `super_admin` sees everything.
- Group names come from `@studio/themis` (`GROUPS`); never type group strings by hand.

## Screens

- List screens (queue, tickets, subscriptions) are generic and driven by a route param (e.g. `/queue?type=recruiter`), not one page per status.
- Destructive or irreversible actions (reject, revoke badge) confirm first and write an audit-log entry through the API.
- Styling, light/dark and "shadcn first" rules are in `project.md`. Use shadcn components (`Card`, `Table`, `Tabs`, `Dialog`, ...) for admin screens. The `ThemeToggle` lives at the bottom of the sidenav and on the login page.
- Port 3002. API at `NEXT_PUBLIC_API_HOST`.
