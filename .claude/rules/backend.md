---
description: Rules for the NestJS API (apps/athena)
paths:
  - "apps/athena/**"
---

# Backend rules (`apps/athena`)

Read before changing the API. Reference feature to copy: `src/group/`.

## One folder per feature

Everything for a feature lives in `src/<feature>/`. Only create the files the feature needs; module, controller and service always exist.

```
src/<feature>/
  <feature>.module.ts
  <feature>.controller.ts
  <feature>.service.ts
  <feature>.entity.ts       Drizzle table(s), enums, relations
  <feature>.dto.ts          Zod schemas + z.infer types
  <feature>.types.ts
  <feature>.constants.ts
  <feature>.utility.ts
  <feature>.processor.ts    only when the feature owns a BullMQ queue
  __test__/                 unit tests next to the feature
```

A constant used by more than one module (a status, kind or action that other modules compare against) lives in `src/constants/<topic>.ts` and is exported from `src/constants/index.ts`; the feature's own `<feature>.constants.ts` keeps only what that feature alone uses. Never write a status, kind or action as a raw string in code: use its constant. Entities import the specific `src/constants/<topic>` file, not the barrel, so drizzle-kit can load them.

Cross-cutting code goes in `src/pipes`, `src/interceptors`, `src/exceptions`, `src/constants`, `src/types`, `src/utilities`. Register every module in `getAppModules()` (`src/app/app.common.ts`) exactly once.

## Controllers

- Versioned routes: `@Controller({ version: '1', path: '<feature>' })`. Served at `/api/v1/<feature>`.
- **Validation lives in the controller layer, never in the service.** Every body, query and route param goes through a pipe, and its Zod schema and `z.infer` type live in `<feature>.dto.ts` (see `user.dto.ts` and `auth.dto.ts`: `@Query(new ZodValidationPipe(listUsersQuerySchema))`, `@Param('id', new ZodValidationPipe(uuidSchema))`). No raw `@Body()`, `@Query()` or `@Param()`, and the service receives only validated, typed values. When a schema depends on runtime data (infra settings), write an injectable pipe in `<feature>.pipes.ts` that loads it and use it on the controller. The one exception is checking data that is already stored (not a request input).
- Thin: validate, call the service, return. Validate every input with `@Body(new ZodValidationPipe(Schema))` (same for params and query).
- **Request body and query schemas use `z.strictObject({...})`**, never `z.object`, so unknown keys are rejected instead of silently dropped (see `auth.dto.ts`). Nested objects inside a request schema are strict too. `z.object` is only for parsing data we do not control (env, third-party responses).
- Admin endpoints live under `/admin/...` and carry `@Groups(...)`.

## Services and data

- Database access only through `DatabaseService.db` (Drizzle). One Postgres driver (`pg`).
- A feature only touches its own tables. Need another feature's data? Inject that feature's service.
- Entities: uuid primary keys (`defaultRandom()`), `created_at` / `updated_at` (`$onUpdateFn`), soft delete with `is_deleted`, `pgEnum` for enums. Entities are picked up by `drizzle.config.ts` via `./src/**/*.entity.ts`.
- Every Drizzle `update` and `delete` needs a `where`.
- Translate Postgres duplicate-key errors into `BadRequestException` (see `constants/db-errors.ts`).
- **Every database call is wrapped in `try`/`catch`**, reads and transactions included. Handle the errors you can name (duplicate key, foreign key) inside the `catch`, then end it with `handleDatabaseError(error, this.logger, '<feature>.<method>')` from `src/exceptions`. It rethrows HTTP exceptions as they are, maps unique and foreign-key violations to `BadRequestException`, and logs anything else and throws a generic `InternalServerErrorException`. Never `throw error` raw and never leak SQL or driver messages to the client. Each service has its own `private readonly logger = new Logger(<Service>.name)`.
- Schema change flow: edit entity, `pnpm --filter @studio/athena db:generate`, review the SQL, `db:migrate`. Always create migrations with `drizzle-kit generate`, never write one by hand. Edit a generated migration only when Drizzle cannot express the change (triggers, partial-index predicates, custom checks), and say why in the decision log.

## Auth and RBAC

- Everything is protected by default. Public routes must say `@Public()` explicitly.
- Guard order (global): Throttler, Auth, UnProtected, Roles, Groups. Decorators: `@Public()`, `@Unprotected()`, `@Roles()`, `@Groups()`, `@Staff()`.
- Roles: `ADMIN`, `USER`. Accounts are `GUEST` or `MEMBER` (`users.kind`). Staff permissions come from groups (names in `@studio/themis`, created by `pnpm script:user`).
- Tokens are HTTP-only cookies (Bearer header also accepted). Login methods: guest session, email + password, email OTP (TOTP). No Google. The JWT carries `v` = `users.token_version`; bump it to revoke every session of a user.

## Queues, cache, mail

- BullMQ: producers in the owning feature; processors extend `WorkerHost` and run only in the worker process. **Always `await` the work** so failures retry.
- Cache through `@nestjs/cache-manager` (Keyv + Redis) with the `@Cacheable(namespace, ttlMs)` and `@CacheEvict(namespace)` decorators from `src/cache`, applied to service methods. Keys carry a namespace version, so `@CacheEvict` bumps the version after the method succeeds. Never cache per-user data.
- Mail goes through the `coms` queue and Resend. Templates are constants in the feature.

## Config and logging

- Read config through `ConfigService` using the typed `getEnvs()` shape. Do not read `process.env` in feature code.
- Use the Nest `Logger` / pino. No `console.*` outside `src/scripts` and `*.main.ts`.

## Tests

- Vitest with SWC (decorator metadata). Tests live in the feature's `__test__/`.
- Guards, pipes and utilities get unit tests; add e2e only for flows that cross modules.
