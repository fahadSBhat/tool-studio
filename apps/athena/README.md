# @studio/athena

The Tool Studio API: NestJS 12 on Fastify, Drizzle ORM on PostgreSQL, Redis, BullMQ.
One codebase, three processes:

| Process | Entry point          | Dev command       | What it does                         |
| ------- | -------------------- | ----------------- | ------------------------------------ |
| API     | `src/main.ts`        | `pnpm dev`        | HTTP server, `/api/v1/...` routes    |
| Worker  | `src/worker.main.ts` | `pnpm dev:worker` | Consumes BullMQ jobs (email and OTP) |
| Cron    | `src/cron.main.ts`   | `pnpm dev:cron`   | Runs scheduled tasks (none yet)      |

## Getting started

```bash
cp apps/athena/.env.example apps/athena/.env   # then edit
pnpm db:migrate     # applies the committed migrations in ./drizzle
pnpm db:generate    # after you change a *.entity.ts file: creates the next SQL migration
pnpm script:user --email you@example.com   # creates the groups + an admin; the password is prompted
pnpm dev            # API on http://localhost:3000, health at /api/v1/health
```

Docker (Postgres, Redis, API, worker, cron, migration, studio): `pnpm dev:backend` from the repo
root. See `docker/athena/docker-compose-dev.yml`.

Generated migrations in `drizzle/` are committed (`0000_init` creates every table in this app).
After changing an entity, run `pnpm db:generate`, review the SQL and commit it with the change.

## Scripts

`build`, `dev`, `dev:worker`, `dev:cron`, `start:prod`, `start:prod:worker`, `start:prod:cron`,
`lint`, `lint:fix`, `format`, `format:fix`, `typecheck`, `test`, `db:generate`, `db:migrate`,
`db:studio`, `script:user`, `script:static-data`.

## Layout

Each feature lives in `src/<feature>/` as `<feature>.{module,controller,service,dto,entity,types,constants,utility,processor}.ts`
with tests in `__test__/`. Only the files a feature needs exist; module, controller and service always do.

- Infrastructure: `app`, `config`, `database`, `redis`, `cache`, `throttle`, `bullMq`, `logger`, `health`, `processor`.
- Identity: `auth` (see `src/auth/readme.md`), `user`, `group`, `otp`.
- Messaging: `coms` (BullMQ `coms` queue producer and processor), `email` (Resend).
- Reference data: `infra-settings`, `country`, `state`, `city`, `upload` (Cloudflare Images), `bucket` (Railway bucket, presigned uploads).
- Empty shells for later work: `profile`, `affiliate-profile`, `recruiter-profile`, `verification`,
  `audit-log`, `search`, `recommendation`, `offer`, `review`, `chat`, `subscription`,
  `notification`, `support-ticket`, `report`, `faq`.
- Shared: `pipes` (Zod validation), `interceptors`, `exceptions`, `constants`, `types`, `utilities`, `scripts`.

`group` is the reference CRUD feature: copy it when adding a new one.

## Conventions

- Routes are versioned (`/api/v1/...`). Admin routes live under `/admin/...` and carry `@Roles()`, `@Staff()`
  and `@Groups()`.
- Everything is protected by default. Use `@Public()` explicitly for open routes.
- Validate every input with `@Body(new ZodValidationPipe(Schema))` (also for `@Query` and `@Param`).
- Use `import type` for types that appear in decorated signatures (DTO types, `FastifyRequest`).
- Use relative imports only (SWC does not resolve `src/...` aliases).
- BullMQ processors must `await` all their work so failures are retried.
- Reads are cached with `CACHE_MANAGER`; invalidate through `bumpCacheVersion` (see `cache.utility.ts`).
- No `console.*` outside `src/scripts` and `*.main.ts`: use the Nest `Logger`.

## Operations notes

- Bull Board is served at `/api/bullmq` behind HTTP basic auth. It answers 404 until
  `BULL_BOARD_USER` and `BULL_BOARD_PASSWORD` are set.
- Rate limits are stored in Redis (shared across API instances). Auth routes have a stricter limit.
- `GET /api/v1/health` returns 200 when Postgres and Redis answer, 503 otherwise.
