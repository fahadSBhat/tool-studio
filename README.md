# Tool Studio

Describe a small tool in plain English and get a working, shareable one.
See `docs/architecture.md` and `docs/plan.md` for the design, `CLAUDE.md` and `.claude/rules/` for the house rules.

## Run it

```bash
corepack enable   # or: npm install -g pnpm
pnpm install
cp apps/athena/.env.example apps/athena/.env
cp apps/hermes/.env.example apps/hermes/.env
pnpm dev:backend            # docker: postgres, redis, API, worker, cron
pnpm dev:migration          # applies apps/athena/drizzle
pnpm dev:app                # hermes on http://localhost:3001
pnpm script:user --email you@example.com   # RBAC groups + admin (password prompted)
```

API: http://localhost:3000/api/v1 (health at `/health`). In development the worker logs emails, including
signup and reset links and OTP codes, instead of sending them.

## Layout

`apps/athena` NestJS API, worker and cron · `apps/hermes` Next.js app · `packages/{iris,hephaestus,themis,nike}` shared
code · `docker/athena` dev stack.