# Tool Studio

Monorepo for Tool Studio: describe a small tool in plain English and get a working, shareable one (spec-first, with a sandboxed code tier). Structure mirrors the Affiliate Hub monorepo (`C:\Users\ff300\Documents\new\affilathub`) with pnpm instead of Yarn.

## Layout

| Path                                           | What                                                                                   |
| ---------------------------------------------- | -------------------------------------------------------------------------------------- |
| `apps/athena`                                  | NestJS API (Fastify, Drizzle, PostgreSQL, Redis, BullMQ). Runs as API, worker and cron |
| `apps/hermes`                                  | Public site, guest/member studio app (Next.js App Router, port 3001)                   |
| `apps/hades`                                   | Admin console (Next.js App Router, port 3002) - added in a later phase                 |
| `packages/iris`                                | UI kit: shadcn/ui components and Tailwind v4 tokens                                    |
| `packages/hephaestus`                          | HTTP client, React Query client, shared hooks                                          |
| `packages/themis`                              | Shared constants (roles, groups)                                                       |
| `packages/nike`                                | Icons                                                                                  |
| `packages/{eslint,prettier,typescript}-config` | Shared tooling presets                                                                 |

## Commands

```bash
pnpm dev          # hermes + hades (the API runs in Docker: pnpm dev:athena)
pnpm dev:app      # only hermes, the public and studio site (port 3001)
pnpm dev:admin    # only hades, the admin console (port 3002)
pnpm lint         # eslint across the workspace
pnpm format       # prettier --check
pnpm typecheck
pnpm test
pnpm build
pnpm dev:athena   # docker: API + postgres + redis (dev:worker, dev:cron, dev:studio, dev:migration)
pnpm logs:athena  # follow container logs (logs:worker, logs:cron); stop:athena, kill:docker
pnpm script:user --email you@example.com  # create RBAC groups + admin (password prompted)
```

## Rules (read the matching file before touching an app)

- General, whole repo: @.claude/rules/project.md
- Backend `apps/athena`: @.claude/rules/backend.md
- Web `apps/hermes`: @.claude/rules/frontend-web.md
- Admin `apps/hades`: @.claude/rules/frontend-admin.md
- Decision log index: @docs/DECISIONS.md (entries live in `docs/decisions/<module>.md`)

## Hard rules

- One folder per feature, and everything for that feature lives inside it (see the rule files for the exact file set).
- Theme values (colors, radius, fonts) live only in `packages/iris/src/styles/global.css` as CSS variables for light and dark. Everywhere else use Tailwind token utilities: no hex/rgb values, no named palette colors, no arbitrary `[...]` values. Every UI must work in light and dark (see `project.md`, "Styling and theming").
- shadcn first: if shadcn has a component for the job, add it with the CLI and use it. It already handles mobile layout and animations, so never hand-build those (see `project.md`, "shadcn first").
- No code comments. Code must be self-explanatory through clear names and small functions. Add a comment only when the user asks for one.
- No nested `if`. Keep conditionals flat: combine conditions with `&&`, or return early with a guard clause (see `project.md`).
- Wrap every database call in try/catch and end the catch with `handleDatabaseError` (see `backend.md`).
- Validate every input with Zod, in the controller through a pipe, with the schema in `<feature>.dto.ts`. Request body and query schemas use `z.strictObject`, never `z.object`. Services never validate request input (see `backend.md`). No `console.*` (use the logger). No hard-coded credentials.
- Packages never import from apps; apps never import from other apps.
- After any significant decision (stack, structure, dependency major, auth, data model), append an entry to the module's file in `docs/decisions/` and add a row to the index `docs/DECISIONS.md`: what, why, what we rejected, and later the result.
- If something is unclear, ask the user. Do not assume.
