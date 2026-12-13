# Tool Studio — Architecture, Auth, Agent & Database (v2)

Supersedes the stack/auth/pipeline sections of `tool-studio-plan.md`. Product scope, week gates, hostile-tool test, demo script and artifacts in that file still stand unless this file says otherwise.

References read (not guessed):

- `C:\Users\ff300\Documents\new\affilathub` — primary template (NestJS+Fastify, Drizzle, Postgres, Redis, BullMQ, Next App Router ×2, cookie JWT auth, Docker dev stack).
- `C:\Users\ff300\Downloads\nova\nova` — secondary (same Turborepo + Greek-name convention, `turbo prune` production Dockerfile, api/worker/cron split).

What the user asked for: monorepo like these · frontend like these · **pnpm** · **Docker** · auth + JWT like these · **App Router** · **LangGraph** · agent must be **context aware** · detailed explanation · full database schema.

---

## 1. What changed vs the earlier plan (and why)

| Topic            | Earlier plan                          | Now                                                                            | Why                                                                                                                                                                                                    |
| ---------------- | ------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Package manager  | pnpm                                  | pnpm (references use Yarn 4)                                                   | You asked for pnpm. `*` deps become `workspace:*`; `.yarnrc.yml`/`.yarn/` disappear; Dockerfile uses corepack.                                                                                         |
| API exposure     | private behind Next, bearer handshake | **API is public; cookies set by the API directly** (affilathub pattern)        | Reference apps do this. Simpler: no proxy tier. Needs CORS allowlist + shared cookie domain in prod.                                                                                                   |
| Auth             | opaque session table                  | **Access + refresh JWT in HttpOnly cookies**, passport-jwt, global guards      | You asked for "auth and JWT like this".                                                                                                                                                                |
| Web apps         | one Next app                          | **Two Next App Router apps**: `hermes` (public + studio) and `hades` (admin)   | Matches references; admin has a different auth/role surface.                                                                                                                                           |
| API framework    | Nest (Express implied)                | **Nest on Fastify**, entrypoints `main` / `worker.main` / `cron.main`          | Matches references; worker is where esbuild/Playwright/LangGraph run.                                                                                                                                  |
| AI orchestration | plain `await` chain via AI SDK        | **LangGraph.js** (`@langchain/langgraph`) + Gemini (`@langchain/google-genai`) | Your decision. Earlier I argued against it for v1; it earns its place here because the flow has interrupts (questions, consent), a repair cycle, checkpoints and streaming. Logged as an ADR reversal. |
| Streaming        | `GET` SSE                             | `POST` streaming (fetch + ReadableStream)                                      | Body needed (prompt, consent); `EventSource` can't POST.                                                                                                                                               |
| Guests           | anonymous-first                       | **Kept**, implemented as `users.kind='GUEST'`                                  | References have no anonymous sessions — this is the one deliberate extension (see §4.6).                                                                                                               |

Deliberate deviations from the references (everything else is copied):

1. Guest sessions (`kind`).
2. `users.token_version` claim for revoking all sessions (references document this as "not built").
3. A Next `proxy.ts` that refreshes the access token on server renders (references have none — verified: no `middleware.ts`/`proxy.ts` in hermes or hades; their server `getMe` retries with the same stale `Cookie` header, so a hard reload after the 15-min access token expires would redirect to login even with a valid refresh cookie).
4. LangGraph + generation worker.
5. `packages/daedalus` is **built** (tsup, ESM+CJS) rather than consumed as raw `.ts`, because `athena` runs plain Node in production. (Reference `themis` ships source; its API needs a `types/themis.d.ts` workaround. Week-1 spike must prove the chosen approach in both Next and Nest.)

---

## 2. Monorepo

Name: `tool-studio`. Scope: `@studio/*`. Node 22 LTS (installed: v22.23.2; nova also uses 22). **pnpm is not installed here** → `corepack enable` then pin via `"packageManager"`.

```
tool-studio/
├─ apps/
│  ├─ athena/          NestJS + Fastify API. Entrypoints: main.ts, worker.main.ts, cron.main.ts
│  ├─ hermes/          Next.js App Router — landing, studio, share, embed, gallery, account  (:3001)
│  └─ hades/           Next.js App Router — admin console                                       (:3002)
├─ packages/
│  ├─ daedalus/        ToolSpec Zod, formula parser/evaluator, verifier, fold, formatters,
│  │                   ToolStore interface, capability manifest. Pure TS, zero framework deps.
│  ├─ aegis/           Sandbox host (iframe), CSP builder, postMessage bridge protocol + schemas
│  ├─ iris/            shadcn/ui kit + Tailwind v4 tokens (global.css is the only place for colors)
│  ├─ hephaestus/      HTTP client (refresh-on-401), React Query client, streaming helper, hooks
│  ├─ themis/          Shared constants: roles, groups, statuses, limits, route paths
│  ├─ nike/            Icons
│  └─ eslint-config/ prettier-config/ typescript-config/
├─ docker/
│  ├─ athena/Dockerfile                dev image (api, worker, cron, migration, studio)
│  ├─ athena/docker-compose-dev.yml
│  └─ prod/{Dockerfile.athena, Dockerfile.worker, Dockerfile.web}   turbo prune + pnpm deploy
├─ docs/  DECISIONS.md · REQUIREMENTS.md · architecture.md · threat-model.md · decisions/<module>.md
├─ .claude/rules/  project.md · backend.md · frontend-web.md · frontend-admin.md · agent.md
├─ .github/workflows/  build.yml · hygiene.yml · tests.yml
├─ bruno/  API collection
├─ evals/  30 prompts + RESULTS.md        seed/  six golden specs
├─ CLAUDE.md  package.json  pnpm-workspace.yaml  turbo.json  .npmrc  .nvmrc  .husky  .lintstagedrc.json
```

Root `package.json` scripts (mirrors the reference, yarn→pnpm):
`build, dev, lint, lint:fix, format, format:fix, typecheck, test` → `turbo run …`; `dev:app` → hermes; `dev:admin` → hades; Docker: `dev:athena | dev:worker | dev:cron | dev:compiler | dev:studio | dev:migration | dev:backend | stop:athena | logs:athena | logs:worker | kill:docker`; scripts `script:user`, `script:seed`.
`pnpm dev` = `turbo run dev --filter=!@studio/athena` (Next apps on host; API stack in Docker, same as reference).

Rules carried over verbatim (they are what make the references coherent): one folder per feature · packages never import apps, apps never import apps · no comments · no nested `if` · Zod everywhere with `z.strictObject` for request bodies · every DB call wrapped with `handleDatabaseError` · theme values only in `iris/global.css` · shadcn first · decisions logged in `docs/decisions/`.

`turbo.json`: copy affilathub's (`globalPassThroughEnv` incl. `ACCESS_TOKEN_COOKIE_NAME`, `REFRESH_TOKEN_COOKIE_NAME`, `NEXT_PUBLIC_API_HOST`, `NEXT_PUBLIC_HOST`; tasks build/lint/typecheck/test/dev/start:prod/start:prod:worker/start:prod:cron).

---

## 3. Docker

**Dev** (`docker/athena/docker-compose-dev.yml`, project name `studio-athena`), same shape as the reference:

| Service     | Image / command                                | Notes                                                                                |
| ----------- | ---------------------------------------------- | ------------------------------------------------------------------------------------ |
| `athena`    | dev image → `pnpm --filter @studio/athena dev` | :3000, healthcheck `/api/v1/health`                                                  |
| `worker`    | same image → `dev:worker`                      | BullMQ: `generation`, `coms`; runs LangGraph                                         |
| `compiler`  | Playwright-based image → `dev:compiler`        | BullMQ `compile` queue: esbuild + Chromium smoke. Separate because Chromium is heavy |
| `cron`      | same image → `dev:cron`                        | maintenance jobs                                                                     |
| `migration` | → `db:migrate`                                 | `restart: no`, runs `CREATE EXTENSION pg_trgm` then drizzle migrations               |
| `studio`    | → `db:studio`                                  | 127.0.0.1:4983                                                                       |
| `pg`        | `postgres:17`                                  | 127.0.0.1:5432, named volume, healthcheck `pg_isready`                               |
| `redis`     | `redis:7-alpine`                               | cache, throttle, BullMQ, generation pub/sub                                          |

- Bind-mount repo; **named volumes for `node_modules`** (root + `apps/athena`) so the container keeps its musl modules (reference does exactly this). With pnpm the store lives under `node_modules/.pnpm`; same volume trick applies.
- `x-athena` YAML anchor shares build/env/volumes; `env_file`: `apps/athena/.env.example` then optional `.env`; DB creds set once via `${DATABASE_USER:-…}` defaults.
- Dev Dockerfile: `corepack enable` → copy **manifests only** (`package.json` per workspace + `pnpm-lock.yaml` + `pnpm-workspace.yaml`) → `pnpm install --frozen-lockfile` → copy sources. Layer cache survives source edits.

**Prod** (nova pattern): `turbo prune @studio/athena --docker` → `out/json` + `out/full` → stages `installer` (deps) → `builder` (`pnpm --filter @studio/athena build`) → `pnpm deploy --prod` into a slim runtime → non-root user → `entry.sh` selecting `main | worker | cron | migrate` (like nova's `entry.sh`, `CMD ["main"]`). Targets: `api`, `worker` (same image, different command), `compiler` (Playwright base), `web` (Next `output: 'standalone'`, one image per app). Drizzle migration SQL copied into `dist/`.

---

## 4. Auth & JWT (copied from `athena/src/auth`, with the three flagged extensions)

### 4.1 Tokens and cookies

|                                       | Access                              | Refresh                                   |
| ------------------------------------- | ----------------------------------- | ----------------------------------------- |
| Cookie name (env)                     | `ACCESS_TOKEN_COOKIE_NAME` (`actn`) | `REFRESH_TOKEN_COOKIE_NAME` (`rfrn`)      |
| Secret (env, ≥32 chars, all distinct) | `ACCESS_TOKEN_SECRET`               | `REFRESH_TOKEN_SECRET`                    |
| Lifetime                              | 900 s                               | 604 800 s                                 |
| Cookie path                           | `/`                                 | `/api/v1/auth` (sent only to auth routes) |
| Claims                                | `{ sub, type:'access', v }`         | `{ sub, type:'refresh', v }`              |

`v` = `users.token_version` (**extension**). HS256 only (`algorithms:['HS256']`). Cookies: `HttpOnly`, `Secure` in prod or when SameSite=none, `SameSite` from env (default `lax`), `Domain` from `AUTH_COOKIE_DOMAIN` (empty on localhost; `.yourdomain.com` in prod so `app.` and `api.` share it). Tokens never appear in response bodies. Passport strategy also accepts `Authorization: Bearer` (for Bruno/tests).

### 4.2 Request pipeline

Global guards, in order (as the reference): `ThrottlerGuard` (Redis, windows short/medium/long) → `AuthGuard` (passport-jwt; skipped for `@Public()`) → `UnProtectedGuard` (user must be `ACTIVE`; skipped for `@Public()`/`@Unprotected()`) → `RolesGuard` → `GroupsGuard`. **Everything is protected by default.**
Decorators: `@Public()`, `@Unprotected()`, `@Roles('ADMIN')`, `@Groups(...)`, `@Staff()`.
`JwtStrategy.validate` loads `AuthUser` (id, role, kind, status, groups, locale, timezone, defaultCurrency, tokenVersion) via `UserService.findAuthUserById`, `@Cacheable` 60 s in Redis; login / group change / suspension evict it. **Extension:** reject if `payload.v !== user.tokenVersion`.

### 4.3 Endpoints (all `/api/v1/auth`)

| Method | Path                                                                                                                                                                                                                            | Guard                   | Behaviour                                                                                                                                                |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/guest`                                                                                                                                                                                                                        | public, strict throttle | **Extension.** Creates `GUEST` user, sets both cookies. Idempotent if a valid session cookie exists.                                                     |
| POST   | `/signup` `{email}`                                                                                                                                                                                                             | public, strict          | Stateless: emails AES-256-GCM sealed link (`SIGNUP_TOKEN_SECRET`, 60 min), writes nothing. 409 if account exists. Redis cooldown 60 s/email.             |
| POST   | `/verify-email/preview` `{token}`                                                                                                                                                                                               | public                  | Returns `{email}` without consuming.                                                                                                                     |
| POST   | `/verify-email` `{token}`                                                                                                                                                                                                       | public                  | Creates `MEMBER` ACTIVE verified, no password, sets cookies. **If a guest session cookie is present: claims it (`UPDATE`) instead of inserting** (§4.6). |
| POST   | `/password` `{password}`                                                                                                                                                                                                        | session                 | First password only (`where password_hash is null`).                                                                                                     |
| POST   | `/login` `{email,password}`                                                                                                                                                                                                     | public, strict          | argon2; dummy-hash timing equalisation for unknown emails.                                                                                               |
| —      | _Deferred past v1:_ `/otp/request`, `/otp/verify` (email code login) and `/google` (Google ID token). Not built; the reference implementations in `athena/src/auth` and `auth/providers/google.ts` are the template when added. |                         |                                                                                                                                                          |
| POST   | `/forgot-password`, `/reset-password/preview`, `/reset-password`                                                                                                                                                                | public, strict          | `auth_tokens` (SHA-256 hash, single use, 1 h, new request voids older). Reset bumps `token_version`.                                                     |
| POST   | `/refresh`                                                                                                                                                                                                                      | public                  | Verifies refresh cookie + `type` + `v` + status ACTIVE; issues a new pair.                                                                               |
| POST   | `/logout`                                                                                                                                                                                                                       | public                  | Clears both cookies.                                                                                                                                     |
| GET    | `/me`                                                                                                                                                                                                                           | unprotected             | `{ user }` incl. groups, `kind`, `hasPassword`.                                                                                                          |

### 4.4 Frontend wiring (App Router)

- `hephaestus/http`: `fetch` with `credentials:'include'`; on 401 → `POST /auth/refresh` → retry once; failure → `onUnauthorized` (redirect to `/login`). Zod `responseSchema` on every call. Server-side calls forward `Cookie` via `getServerContext()`.
- **Extension `proxy.ts` (Next 16 name for middleware)** in hermes and hades: if the access cookie is missing/expired and a refresh cookie exists → call `/auth/refresh` server-side, copy the returned `Set-Cookie` headers onto the outgoing request **and** the response, so the render that follows (and the browser) have fresh tokens. Without this, server-rendered pages break after 15 min idle.
- Route groups: `(public)` marketing/gallery/`/s/[slug]`/`/e/[slug]`; `(auth)` login/signup/verify/forgot/reset/set-password; `(app)` signed-in — layout loads `getMe`, redirects to `/login` if none. **Guests are allowed in `(app)`** (guest is a real session); member-only actions show an "Create account to keep this" gate.
- Global store: Zustand `user`, seeded from the server layout; `useUserQuery` refetches `/auth/me` on focus and every 5 min (decision 019 pattern).
- Hades: same cookies, plus layout requires `role==='ADMIN'` and `staff` group; per-page `@Groups` mirrored by hiding nav items (server still authoritative).

### 4.5 Security notes

- CORS: `credentials:true`, origin allowlist from `CORS_ORIGINS`. CSRF: SameSite=lax + allowlist (as reference; `@fastify/csrf-protection` registered but not enforced). **Never set SameSite=none without enforcing CSRF first.**
- SSE/streaming endpoints authenticate with the same cookie (fetch with credentials).
- Reference limitation retained and documented: refresh tokens are stateless; `token_version` is the kill switch.

### 4.6 Guest → member claim

`POST /auth/guest` → `users(kind='GUEST', email=null, status='ACTIVE')`. On `verify-email` with a valid guest cookie: single transaction `UPDATE users SET email=…, kind='MEMBER', email_verified_at=now(), claimed_at=now(), token_version=token_version+1` then reissue cookies. **No row copies; `owner_id` on every tool and record never changes.** If the email already belongs to an existing member: do not merge silently — sign in as that member and offer "move my guest tools" (`POST /tools/transfer`, one transaction re-owning tools + `tool_state` + `tool_records`). Guest limits (lower generation quota, no publish to gallery, no code tier) come from `infra_settings.limits`. Cron deletes guests with no tools inactive 30 days.

---

## 5. Backend module map (`apps/athena/src/<feature>/`, same file set as the reference)

Infrastructure (copied): `app`, `config` (Zod env, fail fast), `database`, `redis`, `cache` (`@Cacheable/@CacheEvict`), `bullMq`, `throttle`, `logger` (pino), `exceptions`, `interceptors`, `pipes` (ZodValidationPipe), `health`, `email`+`coms` (Resend, queue-sent), `constants`, `utilities` (crypto: `sealPayload/openPayload/sha256Hex/generateToken`).

Domain modules:

| Module                  | Owns tables                                      | Key routes (`/api/v1/…`)                                                                                                                                                             |
| ----------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `auth`, `user`, `group` | users, auth_tokens, groups, user_groups          | §4; `PATCH /users/me` (locale, timezone, currency, name); admin user/group routes                                                                                                    |
| `tool`                  | tools, tool_stats                                | `GET/POST /tools`, `GET/PATCH/DELETE /tools/:id`, `POST /tools/:id/publish                                                                                                           | unpublish`, `POST /tools/transfer` |
| `tool-version`          | tool_versions                                    | `GET /tools/:id/versions`, `GET …/:n`, `POST …/:n/restore`, `GET …/diff?from&to`, `GET …/:n/export?format=html                                                                       | json                               | ics` |
| `tool-share`            | tool_shares                                      | `POST/GET/DELETE /tools/:id/shares`, `GET /public/tools/:slug`, `GET /public/shares/:token`                                                                                          |
| `tool-store`            | tool_state, tool_records                         | `GET/PUT /tools/:id/state/:scope`, `GET/POST /tools/:id/records`, `PATCH/DELETE …/:rid`, `GET …/export?format=csv                                                                    | json`, `DELETE /tools/:id/data`    |
| `generation`            | generations, generation_events, generation_cache | `POST /generation` (start), `POST /generation/:id/stream` (SSE replay+live), `POST /generation/:id/resume` (answers / consent), `POST /generation/:id/cancel`, `GET /generation/:id` |
| `agent`                 | agent_memories (+ langgraph schema)              | graph, nodes, prompts, context builder, memory service. `GET/DELETE /me/memory`                                                                                                      |
| `conversation`          | conversations, messages                          | `GET /tools/:id/conversation`, `GET …/messages`                                                                                                                                      |
| `compile`               | — (BullMQ `compile`)                             | esbuild + smoke test service used by the graph                                                                                                                                       |
| `gallery`               | — (queries tools/tool_stats)                     | `GET /gallery`, `GET /gallery/:category`, `POST /gallery/:slug/fork`, sitemap data                                                                                                   |
| `report`, `audit-log`   | reports, audit_logs                              | `POST /reports`; admin `GET/PATCH /admin/reports`, `GET /admin/audit-logs`                                                                                                           |
| `usage`                 | usage_daily                                      | `GET /me/usage`; admin `GET /admin/usage`                                                                                                                                            |
| `infra-settings`        | infra_settings                                   | admin CRUD; public flags                                                                                                                                                             |

Entities picked up by `drizzle.config.ts` glob `./src/**/*.entity.ts`; migrations via `drizzle-kit generate` + `db:migrate` (`tsx src/database/migrate.ts`). Custom SQL migrations (immutability trigger, `pg_trgm`) are the one allowed exception to "never hand-edit generated SQL" — created with `drizzle-kit generate --custom`.

---

## 6. The agent — LangGraph.js

### 6.1 Why it fits here

Flow has: human-in-the-loop pauses (clarifying questions, code-tier consent), a bounded repair cycle, deterministic + LLM nodes mixed, per-step streaming to the UI, resumability after a refresh. Those are LangGraph's native features (interrupts, checkpointer, conditional edges, `stream`). Deterministic steps (`fit`, `verify_spec`) stay as plain functions inside nodes — LangGraph is the _controller_, not an excuse to put an LLM in everything.

Stack: `@langchain/langgraph`, `@langchain/core`, `@langchain/google-genai` (`ChatGoogleGenerativeAI` + `.withStructuredOutput(zodSchema)`), `@langchain/langgraph-checkpoint-postgres` (`PostgresSaver`). Model IDs come from `infra_settings.models` (discovered by `scripts/models.ts`), never hardcoded.
Week-2 spikes to confirm before depending on them: (a) `PostgresSaver` accepts a custom schema (target: `langgraph`, so drizzle-kit never sees those tables); (b) `interrupt()` / `Command({resume})` round-trip across worker restarts; (c) Gemini structured output accepts our flattened ToolSpec JSON schema (subset: no recursive refs/discriminated unions).

### 6.2 Execution model

```
POST /generation            API: validate, insert generations row (QUEUED), enqueue BullMQ `generation`, return {id}
POST /generation/:id/stream API: replay generation_events (seq > lastSeq) then subscribe Redis pub/sub `gen:{id}`; stream as SSE frames
worker (processor)          graph.stream({...}, {configurable:{thread_id: id}, streamMode:['updates','custom']})
                            each event -> INSERT generation_events + PUBLISH gen:{id}
interrupt                   graph pauses; generation.status=ASKING|AWAITING_APPROVAL; checkpoint saved in Postgres
POST /generation/:id/resume API: enqueue job with Command({resume: payload}); worker continues same thread_id
```

`thread_id = generation.id`. Because events are persisted, a refresh/reconnect resumes the stream with `?lastSeq=`. Worker holds the graph; API stays stateless.

### 6.3 Graph

State (`Annotation.Root`): `generationId, userId, conversationId, toolId?, baseVersion?, prompt, context, intake, questions, answers, round, tier, consent, plan, draft{spec|source}, issues[], repairCount, result, error`.

```
START
 └─ load_context        (deterministic) build ToolContext (§7)
 └─ intake              (LLM fast, structured)  -> {understood, missing[], complexity, category, wantsStore, fitHints}
 └─ route_intake        missing essentials && round<2 ? clarify : fit
 ├─ clarify             interrupt({questions}) -> resume(answers) -> back to intake (round+1)
 └─ fit                 (deterministic) layout match + capability flags -> tier SPEC|CODE; store-mode policy
 └─ route_tier
     ├─ SPEC:  plan_spec (LLM std/strong by complexity: reasoning field BEFORE spec)  -> build is one call
     └─ CODE:  consent    interrupt({explain}) -> resume(true|false); false -> downgrade to SPEC
               plan_code -> build_code (LLM strong)
 └─ verify              SPEC: daedalus.verify (defaults + every min/max, ~15 codes)
                        CODE: compile queue (esbuild) + Playwright smoke  (awaits job result)
 └─ route_verify        ok ? persist : repairCount<2 ? repair : fail
 ├─ repair              (LLM) prompt built from issue codes only / compile+runtime errors -> back to verify
 ├─ persist             (transaction) tool + version + diff + store_migrations + generation row + usage_daily
 ├─ learn               (LLM fast, optional) extract memories -> agent_memories upsert
 └─ END                 emit {type:'done', toolId, versionNumber}
 fail -> emit {type:'error', code} -> END (nothing stored; generation FAILED with error_code)
```

Refine = same graph with `baseVersion` set: `load_context` includes the current spec; `plan_spec` outputs a patch intent; `persist` computes diff and **rejects changes outside the requested scope** (tolerance rule) and enforces additive store schema / explicit `migrations`.
Escalation stays deterministic: only `fit` chooses the tier; the LLM never does. Max rounds/repairs are constants in `themis`.

### 6.4 Streamed event types

`status`, `questions`, `plan`, `consent_required`, `spec_partial`, `verify`, `repair`, `compile`, `done`, `error` — typed in `themis`, Zod-parsed by `hephaestus` before the UI sees them.

### 6.5 Guardrails

Prompt length cap; user text and saved data always inside delimited blocks and declared as DATA; `finishReason` checked on every call (truncation = error, never stored); secrets redacted from logs/errors; per-user throttle + daily quota (`usage_daily`) checked at `POST /generation`; kill switches in `infra_settings.flags` (`codeTierEnabled`, `generationEnabled`).

---

## 7. Making the agent context aware

"Context aware" is built as six explicit layers assembled by `load_context` into one typed `ToolContext`, each with a token budget and a priority. Nothing is implicit; every layer is unit-tested with golden snapshots.

| #   | Layer                     | Source                                     | What the agent gets                                                                                                     | Budget rule                                                                                   |
| --- | ------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| 1   | **Conversation**          | `messages` + LangGraph thread              | Last N turns verbatim + rolling `conversations.summary` of older turns                                                  | summary refreshed by `learn`/cron when > N messages                                           |
| 2   | **Current tool**          | `tool_versions` (current or `baseVersion`) | Full spec (≈1.4 KB — always whole), manifest, version count, **diff of the last change**, what the user asked last time | never truncated                                                                               |
| 3   | **Live view state**       | client sends `viewState` with the request  | Current input values, selected tab/scope, validation errors the user sees                                               | clamped, schema-validated                                                                     |
| 4   | **Saved-data shape**      | `tool_state`, `tool_records`               | Collection schemas, row **counts**, date range, ≤3 redacted sample rows                                                 | **never raw data by default**; raw only if user explicitly asks to analyse their data         |
| 5   | **User memory**           | `agent_memories`                           | Top-K preferences/facts (default currency, locale, tone, industry), by kind then recency/weight                         | ≤ ~400 tokens; user can view/edit/delete (`/me/memory`)                                       |
| 6   | **Platform capabilities** | `daedalus.capabilityManifest()`            | Layouts, field types, formula functions, limits, store modes, **explicit "cannot do" list**                             | generated from code, hashed into the cache key — the model cannot invent unsupported features |

Also injected (cheap, deterministic): current date/time + the user's timezone, locale, plan limits; **2 golden specs** chosen by `intake.category`/`layout` as few-shot examples (from `seed/`, later also top gallery tools).

How context changes behaviour:

- _"add a down payment"_ resolves against the real spec (layer 2) → patch, not regeneration.
- _"same as last time but monthly"_ resolves via memory + conversation (layers 1, 5).
- _"why is my total 0?"_ uses view state + spec (layers 2, 3) to explain, without a build.
- Fit/consent decisions use capability manifest (6), so "drag-and-drop" is routed correctly instead of hallucinated.
- Data safety: layer 4 gives shape, not contents → no accidental exfiltration of user rows into a prompt or logs.

Memory write path: `learn` node runs on `done`, extracts at most a few durable facts (explicit statements like "I work in INR", repeated choices), upserts by `(user_id, kind, key)`. User-visible and deletable; guests' memories are dropped with the guest.

**The development agent is also context aware** (the other reading of the question): the repo ships `CLAUDE.md` + `.claude/rules/{project,backend,frontend-web,frontend-admin,agent}.md` + `docs/DECISIONS.md`, exactly like affilathub, so any coding agent reads the matching rule file before editing and logs significant decisions. `agent.md` documents graph nodes, prompts, context layers and the eval gate.

---

## 8. Frontend (hermes) structure

```
apps/hermes/src/
  app/
    layout.tsx  (Providers: Theme, QueryClient, Toaster)
    (public)/  page.tsx (landing + live demo)  gallery/  gallery/[category]/  s/[token]/  t/[slug]/  e/[slug]/  pricing/
    (auth)/    login  signup  verify-email  forgot-password  reset-password  set-password
    (app)/     layout.tsx (getMe → redirect; guests allowed)
               new/  tools/  tools/[id]/ (workspace)  settings/  settings/memory/  usage/
  features/<feature>/  <feature>.tsx · .components.tsx · .constants.ts (API_ENDPOINTS) · .schema.ts · .services.ts · .query.ts · .utils.ts · index.ts · __test__/
    studio-new  studio-workspace  version-rail  refine-chat  share-dialog  gallery  tool-renderer  data-table-store  login  signup  …
  components/ services/ queries/ schemas/ store/global/ config/ constants/ providers/ utils/ styles/
  proxy.ts
```

Renderer lives in `features/tool-renderer` (layouts) and imports `@studio/daedalus`; code-tier tools mount through `@studio/aegis`. `hades`: users, groups, reports queue, tool moderation, generations (graph traces, errors), usage, infra settings (models, limits, flags), audit logs.
Share/embed pages are Server Components: SSR, `generateMetadata`, `opengraph-image.tsx`, `noindex` for unlisted/shared-by-token.

---

## 9. Database

PostgreSQL 17 (Docker), Drizzle ORM + `pg`, extensions `pg_trgm`. uuid PKs (`gen_random_uuid()`), `timestamptz` everywhere, `created_at`/`updated_at` (`$onUpdateFn`), enums via `pgEnum`. **20 application tables** + LangGraph's own schema. Redis holds ephemeral state (below).

### 9.1 Enums

| Enum                | Values                                                                                                                                                                           |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `user_role`         | `USER`, `ADMIN`                                                                                                                                                                  |
| `user_kind`         | `GUEST`, `MEMBER`                                                                                                                                                                |
| `user_status`       | `PENDING`, `ACTIVE`, `SUSPENDED`                                                                                                                                                 |
| `auth_token_type`   | `EMAIL_VERIFICATION`, `PASSWORD_RESET`                                                                                                                                           |
| `tool_status`       | `ACTIVE`, `FLAGGED`, `DELETED`                                                                                                                                                   |
| `tool_visibility`   | `PRIVATE`, `UNLISTED`, `PUBLIC`                                                                                                                                                  |
| `version_kind`      | `SPEC`, `CODE`                                                                                                                                                                   |
| `generation_status` | `QUEUED`, `ASKING`, `PLANNING`, `AWAITING_APPROVAL`, `BUILDING`, `VERIFYING`, `REPAIRING`, `COMPLETED`, `FAILED`, `CANCELLED`                                                    |
| `generation_tier`   | `SPEC`, `CODE`                                                                                                                                                                   |
| `message_role`      | `USER`, `ASSISTANT`, `SYSTEM`                                                                                                                                                    |
| `message_kind`      | `TEXT`, `QUESTIONS`, `ANSWERS`, `PLAN`, `CONSENT`, `RESULT`, `ERROR`                                                                                                             |
| `memory_kind`       | `PREFERENCE`, `FACT`, `STYLE`                                                                                                                                                    |
| `report_reason`     | `SPAM`, `PHISHING`, `MALWARE`, `ABUSE`, `COPYRIGHT`, `OTHER`                                                                                                                     |
| `report_status`     | `OPEN`, `ACTIONED`, `DISMISSED`                                                                                                                                                  |
| `audit_action`      | `TOOL_FLAGGED`, `TOOL_RESTORED`, `TOOL_DELETED`, `TOOL_FEATURED`, `REPORT_ACTIONED`, `REPORT_DISMISSED`, `USER_SUSPENDED`, `USER_REINSTATED`, `GROUP_CHANGED`, `SETTING_CHANGED` |

### 9.2 Entity relationship overview

```
users ─┬─< user_groups >─ groups
       ├─< auth_tokens
       ├─< tools ─┬─< tool_versions >── generations (generation_id)
       │          ├─< tool_shares (→ tool_versions pinned)
       │          ├─< tool_state      (also → users as owner)
       │          ├─< tool_records    (also → users as owner)
       │          ├─1 tool_stats
       │          ├─1 conversations ─< messages
       │          ├─< reports
       │          └─ forked_from_tool_id / forked_from_version_id (self / versions)
       ├─< generations ─< generation_events
       ├─< agent_memories
       ├─< usage_daily
       └─< audit_logs (actor)
generation_cache   (standalone, keyed by hash)        infra_settings (standalone key/value)
tools.current_version_id ──> tool_versions  (deferrable initially deferred)
```

### 9.3 Identity & access

**`users`**

| Column                                                                                                                    | Type         | Constraints / default          | Purpose                                                         |
| ------------------------------------------------------------------------------------------------------------------------- | ------------ | ------------------------------ | --------------------------------------------------------------- |
| id                                                                                                                        | uuid         | PK                             |                                                                 |
| email                                                                                                                     | varchar(255) | null, unique on `lower(email)` | null for guests                                                 |
| password_hash                                                                                                             | text         | null                           | argon2; null until the first password is set after verify-email |
| role                                                                                                                      | user_role    | not null, `USER`               |                                                                 |
| kind                                                                                                                      | user_kind    | not null, `GUEST`              | guest → member via UPDATE                                       |
| status                                                                                                                    | user_status  | not null, `ACTIVE`             |                                                                 |
| display_name                                                                                                              | varchar(100) | null                           |                                                                 |
| avatar_url                                                                                                                | text         | null                           |                                                                 |
| locale                                                                                                                    | varchar(16)  | not null, `en`                 | context layer                                                   |
| timezone                                                                                                                  | varchar(64)  | not null, `UTC`                | context layer (scheduler tools)                                 |
| default_currency                                                                                                          | char(3)      | null                           | ISO 4217; context layer                                         |
| token_version                                                                                                             | integer      | not null, 0                    | revoke all sessions                                             |
| email_verified_at                                                                                                         | timestamptz  | null                           |                                                                 |
| last_login_at                                                                                                             | timestamptz  | null                           |                                                                 |
| claimed_at                                                                                                                | timestamptz  | null                           | guest→member time                                               |
| is_deleted                                                                                                                | boolean      | not null, false                | soft delete (reference convention)                              |
| created_at / updated_at                                                                                                   | timestamptz  | not null                       |                                                                 |
| Checks: `kind='GUEST' or email is not null`. Indexes: unique `(lower(email))`; `(kind, last_login_at)` for guest cleanup. |

**`groups`**: id uuid PK · name varchar(50) unique · description varchar(255) · created_at · updated_at.
**`user_groups`**: user_id → users (cascade) · group_id → groups (restrict) · created_at · **PK (user_id, group_id)**.
Seeded groups: `super_admin`, `staff`, `users_admin`, `moderation_admin`, `moderation_viewer`, `infrasetting_admin`, `infrasetting_viewer`, `usage_viewer`, `generation_viewer`.

**`auth_tokens`** (password reset / email verification, single use): id · user_id → users (cascade) · type auth_token_type · token_hash text **unique** (SHA-256) · expires_at · consumed_at null · created_at. Index `(user_id, type)`.

### 9.4 Tools and versions

**`tools`**

| Column                                                                                                                                                                                                                                                   | Type            | Constraints                                        | Notes                                                           |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | -------------------------------------------------- | --------------------------------------------------------------- |
| id                                                                                                                                                                                                                                                       | uuid            | PK                                                 |                                                                 |
| owner_id                                                                                                                                                                                                                                                 | uuid            | → users, restrict                                  |                                                                 |
| slug                                                                                                                                                                                                                                                     | varchar(80)     | unique, not null                                   | `kebab-title-xxxxxx`; public URL                                |
| title                                                                                                                                                                                                                                                    | varchar(120)    | not null                                           | denormalised from manifest                                      |
| tagline                                                                                                                                                                                                                                                  | varchar(200)    | null                                               |                                                                 |
| category                                                                                                                                                                                                                                                 | varchar(40)     | not null, `other`                                  |                                                                 |
| tags                                                                                                                                                                                                                                                     | text[]          | not null, `{}`                                     |                                                                 |
| layout                                                                                                                                                                                                                                                   | varchar(30)     | null                                               | null for CODE tools                                             |
| kind                                                                                                                                                                                                                                                     | version_kind    | not null                                           | kind of current version (denormalised)                          |
| status                                                                                                                                                                                                                                                   | tool_status     | not null, `ACTIVE`                                 |                                                                 |
| visibility                                                                                                                                                                                                                                               | tool_visibility | not null, `PRIVATE`                                |                                                                 |
| store_mode                                                                                                                                                                                                                                               | varchar(10)     | not null, `none`                                   | `none                                                           | local | remote` (denormalised for filtering) |
| current_version_id                                                                                                                                                                                                                                       | uuid            | → tool_versions, **deferrable initially deferred** | set after first version insert                                  |
| forked_from_tool_id                                                                                                                                                                                                                                      | uuid            | → tools, set null                                  | attribution                                                     |
| forked_from_version_id                                                                                                                                                                                                                                   | uuid            | → tool_versions, set null                          |                                                                 |
| is_featured                                                                                                                                                                                                                                              | boolean         | not null, false                                    | staff-curated                                                   |
| published_at                                                                                                                                                                                                                                             | timestamptz     | null                                               |                                                                 |
| deleted_at                                                                                                                                                                                                                                               | timestamptz     | null                                               | status=DELETED; links to live shares keep working until revoked |
| created_at / updated_at                                                                                                                                                                                                                                  | timestamptz     |                                                    |                                                                 |
| Indexes: `(owner_id, updated_at desc) where status <> 'DELETED'` · `(published_at desc) where visibility='PUBLIC' and status='ACTIVE'` · `(layout, category) where visibility='PUBLIC' and status='ACTIVE'` · GIN `(tags)` · GIN `(title gin_trgm_ops)`. |

**`tool_versions`** (immutable)

| Column                                                                                                                                                             | Type         | Constraints             | Notes                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ | ----------------------- | --------------------------------------------------------------------------------- |
| id                                                                                                                                                                 | uuid         | PK                      |                                                                                   |
| tool_id                                                                                                                                                            | uuid         | → tools, cascade        |                                                                                   |
| number                                                                                                                                                             | integer      | not null                | 1,2,3…                                                                            |
| kind                                                                                                                                                               | version_kind | not null                |                                                                                   |
| spec                                                                                                                                                               | jsonb        | null                    | SPEC tier                                                                         |
| spec_version                                                                                                                                                       | integer      | null                    | for `migrateSpec()`                                                               |
| source                                                                                                                                                             | text         | null                    | CODE tier TSX — source of truth                                                   |
| compiled                                                                                                                                                           | text         | null                    | CODE tier esbuild output — **cache, mutable**                                     |
| code_hash                                                                                                                                                          | char(64)     | null                    | dedupe / compile cache                                                            |
| runtime                                                                                                                                                            | varchar(16)  | null                    | bump → recompile; **mutable**                                                     |
| deps                                                                                                                                                               | text[]       | not null, `{}`          | allow-listed imports                                                              |
| manifest                                                                                                                                                           | jsonb        | **not null**            | title, tagline, category, tags, layout, field summary, store summary — both tiers |
| store_schema                                                                                                                                                       | jsonb        | null                    | collection definitions snapshot                                                   |
| store_migrations                                                                                                                                                   | jsonb        | null                    | declared renames applied by this version                                          |
| prompt                                                                                                                                                             | text         | not null                | user request that produced it                                                     |
| change_summary                                                                                                                                                     | varchar(300) | null                    |                                                                                   |
| diff                                                                                                                                                               | jsonb        | null                    | ops vs previous version                                                           |
| plan                                                                                                                                                               | jsonb        | null                    |                                                                                   |
| generation_id                                                                                                                                                      | uuid         | → generations, set null |                                                                                   |
| model                                                                                                                                                              | varchar(100) | null                    |                                                                                   |
| restored_from_number                                                                                                                                               | integer      | null                    | restore = new version                                                             |
| created_by                                                                                                                                                         | uuid         | → users, restrict       |                                                                                   |
| created_at                                                                                                                                                         | timestamptz  | not null                |                                                                                   |
| Constraints: **unique (tool_id, number)**; check `(kind='SPEC' and spec is not null and source is null) or (kind='CODE' and source is not null and spec is null)`. |
| Indexes: `(tool_id, number desc)` · `(code_hash)`.                                                                                                                 |
| **Trigger** `tool_versions_immutable` (custom migration): `BEFORE UPDATE` raises unless only `compiled`/`runtime` changed.                                         |

**`tool_shares`**
id uuid PK · tool_id → tools (cascade) · token_hash char(64) **unique** (raw token shown once) · version_id → tool_versions (null = follow latest; set = pinned, default) · expires_at null · revoked_at null · view_count int default 0 · last_viewed_at null · created_by → users · created_at. Index `(tool_id) where revoked_at is null`.

**`tool_stats`**: tool_id uuid **PK**, → tools (cascade) · views bigint 0 · opens bigint 0 · forks int 0 · last_viewed_at. Counters accumulate in Redis, flushed by cron (no write per page view).

### 9.5 Saved results (opt-in)

**`tool_state`** (one document per scope): tool_id → tools (cascade) · owner_id → users (cascade) · scope varchar(32) (`''`, `2026-12-13`, `2026-12`) · payload jsonb · revision int default 1 · updated_at · **PK (tool_id, owner_id, scope)**.

**`tool_records`** (append-style rows)
id uuid PK · seq bigint **generated always as identity** (stable ordering) · tool_id → tools (cascade) · owner_id → users (cascade) · collection varchar(60) · scope varchar(32) default `''` · data jsonb · schema_version integer (version `number` at write time) · created_at · updated_at · deleted_at null.
Checks: `octet_length(data::text) <= 16384`. Index `(tool_id, owner_id, collection, scope, seq) where deleted_at is null`.
Record-count cap (5,000/collection) and 60 writes/min enforced in service + Redis throttle. Data belongs to `tool_id`, never to a version.

### 9.6 Conversation, generation, agent

**`conversations`**: id · user_id → users (cascade) · tool_id → tools (set null; **unique where not null**) · title varchar(120) · summary text null (rolling) · summary_through_message_id uuid null · created_at · updated_at · archived_at null.
**`messages`**: id · conversation_id → conversations (cascade) · role message_role · kind message_kind default `TEXT` · content text · payload jsonb null (questions/options, plan, consent) · generation_id → generations (set null) · version_id → tool_versions (set null) · token_count int null · created_at. Index `(conversation_id, created_at)`.

**`generations`** (one graph run; `thread_id = id`)
id · user_id → users (restrict) · conversation_id → conversations (set null) · tool_id → tools (set null) · base_version_id → tool_versions (set null) · status generation_status · tier generation_tier null · prompt text · intake jsonb null · plan jsonb null · result_version_id → tool_versions (set null) · rounds smallint 0 · repair_count smallint 0 · consent_given_at null · cache_hit boolean false · model_fast varchar(100) · model_build varchar(100) · tokens_in int 0 · tokens_out int 0 · latency_ms int null · error_code varchar(40) null · error_message text null · started_at · finished_at · created_at.
Indexes: `(user_id, created_at desc)` · `(conversation_id, created_at)` · `(status) where status not in ('COMPLETED','FAILED','CANCELLED')`.

**`generation_events`**: id bigint identity PK · generation_id → generations (cascade) · seq integer · type varchar(30) · payload jsonb · created_at · **unique (generation_id, seq)**. Enables stream replay after reconnect. Cron prunes > 7 days.

**`generation_cache`**: cache_key char(64) **PK** (hash of normalised prompt + answers + capability-manifest hash + spec_version) · spec jsonb · spec_version int · model varchar(100) · hits int 0 · created_at · last_hit_at. SPEC tier only.

**`agent_memories`**: id · user_id → users (cascade) · kind memory_kind · key varchar(80) · content varchar(500) · weight real default 1 · source_generation_id → generations (set null) · last_used_at null · created_at · updated_at · **unique (user_id, kind, key)**. User-visible and deletable.

**LangGraph tables** — owned by `@langchain/langgraph-checkpoint-postgres` (`checkpoints`, `checkpoint_blobs`, `checkpoint_writes`, `checkpoint_migrations`), created by `PostgresSaver.setup()` in schema **`langgraph`** (spike to confirm option). Excluded from drizzle-kit; `migrate.ts` calls `setup()`. Prune checkpoints for finished generations after 14 days.

### 9.7 Moderation, usage, config

**`reports`**: id · tool_id → tools (cascade) · reporter_id → users (set null) · reason report_reason · details text null · status report_status default `OPEN` · resolved_by → users null · resolved_at null · resolution_note text null · created_at. **Partial unique `(tool_id, reporter_id) where status='OPEN'`**. Index `(status, created_at)`.
**`audit_logs`** (same shape as reference): id · actor_id → users · action audit_action · target_type varchar(50) · target_id uuid · reason text null · metadata jsonb null · created_at. Index `(target_type, target_id)`.
**`usage_daily`**: user_id → users (cascade) · day date · generations int · repairs int · cache_hits int · code_builds int · tokens_in bigint · tokens_out bigint · **PK (user_id, day)**.
**`infra_settings`** (as reference): id · key varchar(100) unique · value jsonb · description · is_public boolean false · created_by → users · updated_by → users null · created_at · updated_at. Seed keys: `models` (fast/standard/strong IDs), `limits` (guest/member daily generations, record caps, share expiry max), `flags` (`codeTierEnabled`, `generationEnabled`, `galleryEnabled`), `moderation` (blocked terms).

### 9.8 Redis (not in Postgres)

Throttle windows · signup/reset cooldowns · `@Cacheable` auth-user (60 s) · BullMQ queues `generation`, `compile`, `coms`, `maintenance` · pub/sub `gen:{generationId}` · view/open counters for `tool_stats` · write-rate buckets for `tool_records`. Key prefix `REDIS_PREFIX=studio:`.

### 9.9 Migration & seed order

1. `0000` extensions (`pg_trgm`) + enums + identity tables.
2. `0001` tools, tool_versions (+ deferred FK `tools.current_version_id`), tool_shares, tool_stats.
3. `0002` tool_state, tool_records.
4. `0003` conversations, messages, generations, generation_events, generation_cache, agent_memories.
5. `0004` reports, audit_logs, usage_daily, infra_settings.
6. `0005` custom SQL: immutability trigger, record size check, partial indexes Drizzle can't express.
7. `migrate.ts` also runs LangGraph `setup()`.
   Seeds (`script:seed`, idempotent): groups; infra_settings defaults; six golden specs as featured public tools owned by a system admin user. `script:user --email …` creates groups + admin (password prompted), as the reference.

### 9.10 Retention & privacy

Soft-deleted tools purged after 30 days unless a live share exists · guests with no tools purged after 30 days inactive · `generation_events` 7 days · checkpoints 14 days · account deletion cascades tools-state/records and memories; tools are anonymised if published and forked, else deleted · `GET /me/export` returns user + tools + records as JSON.

---

## 10. Environment (athena `.env.example` — names only, validated by Zod at boot)

Copied from reference: `NODE_ENV PORT APP_NAME LOG_LEVEL WEB_APP_URL CORS_ORIGINS TRUST_PROXY` · `DATABASE_{HOST,PORT,USER,PASSWORD,NAME,SSL,POOL_MAX}` · `REDIS_{HOST,PORT,USERNAME,PASSWORD,TTL,PREFIX}` · `THROTTLE_{SHORT,MEDIUM,LONG}_{TTL,LIMIT}` · `ACCESS_TOKEN_SECRET REFRESH_TOKEN_SECRET COOKIE_SECRET SIGNUP_TOKEN_SECRET ACCESS_TOKEN_TTL_SECONDS REFRESH_TOKEN_TTL_SECONDS ACCESS_TOKEN_COOKIE_NAME REFRESH_TOKEN_COOKIE_NAME AUTH_COOKIE_DOMAIN AUTH_COOKIE_SAMESITE` · `RESEND_API_KEY RESEND_FROM` (+ SMTP optional) · `BULL_BOARD_USER BULL_BOARD_PASSWORD`.
New: `GOOGLE_GENERATIVE_AI_API_KEY` · `GENERATION_MAX_ROUNDS=2 GENERATION_MAX_REPAIRS=2 GENERATION_TIMEOUT_MS` · `COMPILE_TIMEOUT_MS COMPILE_MAX_BYTES COMPILE_CONCURRENCY` · `LANGGRAPH_SCHEMA=langgraph`.
Web: `NEXT_PUBLIC_API_HOST`, `NEXT_PUBLIC_HOST`, cookie-name vars. No real values committed; `.env*` gitignored; secrets ≥32 chars and mutually different (validated).

---

## 11. Revised schedule (≈ 7 weeks; heavier than before: two web apps, worker, LangGraph)

| Week                                                                                                                                     | Build                                                                                                                                                                                                                                                                                                 | Gate                                                                                                                                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1                                                                                                                                        | pnpm+turbo monorepo, configs, Docker dev stack, athena skeleton (config, DB, Redis, health, logger, exceptions), **auth complete, simple** (guest, signup link, password login, forgot/reset, refresh, logout, guards, throttle), hermes login/signup flow + `proxy.ts`, daedalus package build spike | `pnpm dev:athena` healthy; login → refresh → `/me` works from hermes SSR **after** access token expiry; daedalus imports in both Next and Nest; boundary + rules docs written |
| 2                                                                                                                                        | daedalus (schema, formula, verifier, fold), iris tokens + layouts, `/dev/preview`, Drizzle schema + migrations 0000–0003, tool/version modules, workspace shell                                                                                                                                       | 60 formula cases; all 7 layouts render seeds; versions immutable (trigger test)                                                                                               |
| 3                                                                                                                                        | **LangGraph agent**: `load_context`, intake, clarify interrupt, fit, plan+spec, verify, repair, persist; BullMQ worker; event persistence + SSE replay; capability manifest; context layers 1–2,5,6                                                                                                   | 30-prompt eval ≥85% first-pass; stream survives page refresh mid-run; interrupt resumes after worker restart                                                                  |
| 4                                                                                                                                        | Code tier (consent interrupt, `compile` queue, esbuild, Playwright smoke, aegis sandbox), hostile-tool test, saved results (`tool_state/records`, store modes, migrations), context layers 3–4, memory (`learn`)                                                                                      | hostile test green; expense log persists; rename migrates rows                                                                                                                |
| 5                                                                                                                                        | Share (pinned/revoke/expiry), SSR share/embed/OG, export, gallery + fork, guest→member claim + transfer, reports                                                                                                                                                                                      | Slack card renders; revoked token 404s; claim keeps all tools                                                                                                                 |
| 6                                                                                                                                        | hades admin (users, groups, reports, generations traces, settings), audit logs, usage/quotas, cron jobs, rate limits                                                                                                                                                                                  | report → takedown hides from gallery+share; kill switch disables code tier live                                                                                               |
| 7                                                                                                                                        | E2E (6 flows), prod Dockerfiles (`turbo prune`), CI, docs, ADRs (add: LangGraph, cookie-JWT, pnpm, guest sessions), eval RESULTS, demo                                                                                                                                                                | fresh clone → running in <5 min; CI green; demo recorded                                                                                                                      |
| Cut order if behind: gallery/fork → hades beyond reports → remote store (keep local). Google and email-code login are already out of v1. |

---

## 12. ADRs to write (docs/decisions/)

0001 spec-first · 0002 hybrid escalation · 0003 Nest/Fastify over FastAPI · 0004 immutable versions · 0005 fold primitive · 0006 additive store schemas · **0007 LangGraph orchestration (reverses earlier "plain awaits")** · **0008 cookie JWT auth, API public, proxy.ts refresh** · **0009 pnpm + Turborepo + Docker** · **0010 guest sessions as `users.kind`** · **0011 context layers & memory transparency**.

## 13. Open questions (need your answer before building)

1. App names: use reference-style Greek names (`athena/hermes/hades/iris/…` as above), or plain (`api/web/admin/ui`)?
2. Scope `@studio/*` and project folder `C:\Users\ff300\Documents\new\tool-studio` — OK?
3. Guests allowed to save to the server (`remote` store) and use the studio without signup? (Recommended yes; code tier and gallery publish members-only.)
4. ~~Google login~~ — **decided: not in v1.** Simple login only: email + password after a signup link, plus forgot/reset.
5. ~~Email provider~~ — **decided: Resend**, as in the reference. Emails go through the BullMQ `coms` queue and the worker. In dev with no `RESEND_API_KEY`, the worker logs the email (including the signup/reset link) instead of sending. Still needed before real emails: a Resend API key and a verified sender domain.
