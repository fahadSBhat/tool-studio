# Tool Studio — Master Plan (v2, updated)

Goal: portfolio / interview artifact. Hybrid generator: **spec by default, code as a consented escape hatch**, opt-in saved results, a **context-aware LangGraph agent**.

Companion file (authoritative for stack, auth, agent, database, Docker, schedule):
`C:\Users\ff300\.opencode\plan\tool-studio-architecture.md`
This file keeps product scope, the ToolSpec contract, saved results, code-tier sandbox, quality gates, demo and risks. If the two disagree, the architecture file wins.

References the structure is copied from: `C:\Users\ff300\Documents\new\affilathub` (primary) and `C:\Users\ff300\Downloads\nova\nova`.
Target folder: `C:\Users\ff300\Documents\new\tool-studio` (fresh). `Default Project` stays untouched.

---

## 0. Decisions (locked)

| Area              | Decision                                                                                                                                                                                                                                                                                                                              |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product           | Prompt → clarifying questions → plan → tool. Refine, version, restore, share, embed, export, gallery/fork, moderation, saved results.                                                                                                                                                                                                 |
| Tiers             | `spec` (default, declarative JSON, shared renderer) and `code` (TSX on the design system, sandboxed). Only a deterministic `fit` node picks the tier; user consents to code.                                                                                                                                                          |
| Monorepo          | **pnpm workspaces + Turborepo**, scope `@studio/*`, Node 22. Layout mirrors affilathub: `apps/{athena,hermes,hades}`, `packages/{daedalus,aegis,iris,hephaestus,themis,nike,*-config}`.                                                                                                                                               |
| API               | **NestJS on Fastify** (`athena`) with `main` / `worker.main` / `cron.main` entrypoints. Public API, cookie auth, CORS allowlist.                                                                                                                                                                                                      |
| Web               | **Next.js App Router** ×2: `hermes` (public + studio + share/embed/gallery) and `hades` (admin). Server Components by default, `proxy.ts` refreshes tokens on SSR.                                                                                                                                                                    |
| Auth              | **Access + refresh JWT in HttpOnly cookies** (15 min / 7 d), passport-jwt, global guards (Throttler → Auth → Active → Roles → Groups), argon2, stateless signup link, password login, forgot/reset. **No Google and no email-code (OTP) login in v1.** Extensions: guest sessions (`users.kind`), `token_version`, SSR refresh proxy. |
| DB                | PostgreSQL 17 in Docker, Drizzle + `pg`, 20 app tables + LangGraph schema, Redis for cache/throttle/queues/pub-sub.                                                                                                                                                                                                                   |
| Agent             | **LangGraph.js** + Gemini (`@langchain/google-genai`), Postgres checkpointer, interrupts for questions/consent, worker-run, events persisted for stream replay.                                                                                                                                                                       |
| Context awareness | Six layers assembled by `load_context`: conversation, current tool + last diff, live view state, saved-data shape (never raw rows), user memory (visible/deletable), platform capability manifest. Plus few-shot golden specs and date/timezone/locale.                                                                               |
| Docker            | Dev compose (athena, worker, compiler, cron, migration, studio, pg, redis) like the reference; prod via `turbo prune` + `pnpm deploy`, non-root, `entry.sh` (nova pattern). Web apps run on host in dev.                                                                                                                              |
| Models            | Gemini only. Model IDs live in `infra_settings.models`, discovered by `scripts/models.ts`; never hardcoded.                                                                                                                                                                                                                           |
| Not in scope      | Billing, teams, API keys, webhooks, i18n, mobile, analytics dashboards, live data feeds.                                                                                                                                                                                                                                              |

---

## 1. ToolSpec (spec tier)

```ts
ToolSpec = {
  v: 1, title, tagline, category, tags: string[],
  layout: 'form-result'|'tiles'|'table'|'timeline'|'board'|'checklist'|'chart',
  fields:  Field[],     // number, range, select, date, time, text, toggle
  compute: Compute[],   // {key, expr, label?, format?} resolved in declaration order
  content: unknown,     // per-layout authored data
  display: Display[],   // {key, as, label, emphasis?}
  store?:  { mode: 'none'|'local'|'remote', collections: Collection[] }
}
```

Formula whitelist: field refs, earlier compute refs, `+ - * / %`, comparisons, `&& || !`, `iif`, `min max round abs floor ceil`, `sum(collection.key)`, `daysBetween`. No eval, no property access. Limits: ≤40 fields, expr ≤500 chars, valid ISO 4217.
Verifier runs at defaults **and every field min/max**; codes: `E_UNKNOWN_VAR E_FORBIDDEN_TOKEN E_NON_FINITE E_MISSING_DISPLAY_KEY E_RANGE E_CURRENCY E_TIMELINE E_STORE_FIELD E_MIGRATION_MISSING` + size caps.
One primitive, the **fold**, powers `table`, `timeline`, `board`. Time = minutes, dates = epoch days.
Lives in `packages/daedalus` (built with tsup, ESM+CJS, no framework imports) and is imported by hermes (renderer), athena (verifier, graph) and evals.

## 2. Saved results (opt-in)

Three state kinds: inputs → URL params · session → localStorage · saved results → Postgres (`tool_state`, `tool_records`).

- Mode set by intake via a deterministic keyword policy (track/log/keep/save/history/record/journal → `remote`; checklist/today/session → `local`; else `none`).
- Collection fields reuse the same `Field` schema. `ToolStore` interface (`list/add/update/remove`) with `MemoryStore`, `LocalStore`, `RemoteStore`; layouts never know which.
- "Save this calculation" = a record whose `data` is the frozen `values` map.
- **Additive record schemas.** Renames must be declared (`migrations:[{collection, rename}]`); API applies them in the same transaction as the new version; verifier rejects a removed field without a mapping. Data belongs to `tool_id`, not a version.
- Limits: 5,000 records/collection/tool · 16 KB/record · 60 writes/min/user. Export (CSV/JSON) and delete always available.
- Shared tools open **empty**; share numbers via URL with prefilled inputs.
- Code tier gets an injected `window.toolStore`; the host validates every message against the collection schema; code never sees cookies or DB.
- Guests may save (`remote`) with a "claim to keep" prompt; claiming is an `UPDATE` so `owner_id` never changes.

## 3. Agent pipeline (LangGraph) — summary

`load_context → intake → (clarify ⟲ ≤2) → fit → [SPEC: plan_spec | CODE: consent → plan_code → build_code] → verify → (repair ⟲ ≤2) → persist → learn → END`.
Interrupts: `clarify` (questions) and `consent` (code tier). Deterministic nodes: `fit`, `verify` (spec) and the compile/smoke gate (code). Worker runs the graph; API streams persisted events (`POST /generation/:id/stream`, replay + live). Refine reuses the graph with `baseVersion` and rejects out-of-scope changes. Full node table, state, event types and guardrails: architecture file §6–7.
Latency budget: intake 0.3–0.6 s · spec 2–4 s (7–12 s strong) · repair +2–4 s · code 8–15 s.

## 4. Code tier & sandbox

Component contract: `export default function Tool({values,onChange,store}: ToolProps)`; imports only from `@studio/iris` and a short allow-list.
Host (`packages/aegis`): `<iframe sandbox="allow-scripts">` (**no** `allow-same-origin`), `srcdoc`, CSP `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; form-action 'none'; frame-src 'none'; base-uri 'none'`; CSP `sandbox allow-scripts` also on any standalone response; watchdog tears down on unresponsiveness; bridge accepts only messages from the frame's `contentWindow` and validates schemas.
Compile happens in the `compiler` container (esbuild + Playwright/Chromium smoke test) through the BullMQ `compile` queue. `compiled` is a cache; bump `runtime` → recompile all from `source`.
Moderation from week 1 of the code tier: report button, `FLAGGED`, admin queue, takedown hides from gallery **and** share.
**Hostile-tool test (the security spec):** a tool that tries `fetch('https://evil')`, `parent.document.cookie`, `localStorage`, `while(true){}`, `window.top.location=…` — assert every one fails or is contained.

## 5. Backend, frontend, database

See architecture file: §4 auth, §5 module map and routes, §8 hermes/hades structure, §9 all 20 tables with columns/constraints/indexes, §9.8 Redis, §9.9 migration order, §10 env variables.

## 6. Schedule — 7 weeks (details and gates in architecture §11)

| Week                                                                                  | Theme                                                                                                 | Gate (short form)                                                                               |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 1                                                                                     | Monorepo, Docker, athena skeleton, **auth complete**, hermes login + `proxy.ts`, daedalus build spike | login → refresh → `/me` works in SSR after access expiry; daedalus imports in Next and Nest     |
| 2                                                                                     | daedalus engine, layouts, `/dev/preview`, DB migrations, tools/versions, workspace shell              | 60 formula cases; 7 layouts render; versions immutable (trigger test)                           |
| 3                                                                                     | **LangGraph agent**, worker, event replay, capability manifest, context layers 1–2,5,6                | 30-prompt eval ≥85% first-pass; stream survives refresh; interrupt resumes after worker restart |
| 4                                                                                     | Code tier + sandbox, hostile test, saved results, context layers 3–4, memory                          | hostile test green; expense log persists; rename migrates rows                                  |
| 5                                                                                     | Share/embed/OG/export, gallery + fork, guest→member claim, reports                                    | Slack card renders; revoked token 404s; claim keeps tools                                       |
| 6                                                                                     | hades admin, audit logs, quotas, cron, rate limits                                                    | report → takedown hides everywhere; kill switch disables code tier live                         |
| 7                                                                                     | E2E (6 flows), prod Dockerfiles, CI, docs/ADRs, eval RESULTS, demo                                    | fresh clone → running < 5 min; CI green; demo recorded                                          |
| Cut order if behind: gallery/fork → hades beyond reports → remote store (keep local). |

## 7. Portfolio artifacts

1. `docs/threat-model.md` — what the sandbox stops, what it doesn't (phishing page on your domain → moderation), why CSP `sandbox` is also on the response, cookie/CORS/CSRF stance, guest abuse limits.
2. `tests/security/hostile-tool.test.ts`.
3. `evals/RESULTS.md` — 30 prompts, expected tier, first-pass rate, repair success, p50/p95, two unfixed failures explained.
4. ADRs 0001–0011 (list in architecture §12).
5. README with the tier table: "code tools are frozen; spec tools get fixed for everyone."
6. `CLAUDE.md` + `.claude/rules/*` + `docs/DECISIONS.md` so any coding agent stays in the house style.

## 8. Demo (5 minutes)

1. "A pricing calculator with a currency toggle" → spec in ~3 s → share link unfurls.
2. "A kanban board with drag-and-drop" → `fit` routes to code → consent → ~10 s → works in the sandbox.
3. Refine calculator ("add a down payment") → v2 → one-field diff → restore v1.
4. Expense log: add rows → reload → persists → sign up (guest claimed) → open on phone.
5. Show the agent being context aware: "same as last time but monthly" and "why is my total 0?" answered from memory/view state.
6. Open hostile tool → report → disappears from gallery. Threat model + eval table (40 s).

## 9. Risks

| Risk                                                                                           | Mitigation                                                                                                 |
| ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Truncated / invalid model output                                                               | `finishReason` guard; structured output; repair ≤2; never persist failures                                 |
| Client/server evaluator drift                                                                  | single `daedalus` package, same tests both sides                                                           |
| Gemini JSON-schema subset                                                                      | flattened discriminated shapes; per-layout Zod on `content` after parse                                    |
| LangGraph API/option mismatches (custom schema, interrupts across restarts, structured output) | week-3 spikes listed in architecture §6.1; fallback is plain TS orchestration with the same node functions |
| Shared TS package consumed by Next and Nest                                                    | week-1 daedalus build spike (tsup dual output)                                                             |
| SSR breaks after 15 min                                                                        | `proxy.ts` refresh; test with a deliberately expired access cookie                                         |
| Rename destroys saved data                                                                     | additive schemas + explicit migrations + verifier rule                                                     |
| Code-tier abuse                                                                                | consent, sandbox, CSP, watchdog, report/queue/takedown, quotas, kill switch                                |
| Anonymous write abuse                                                                          | per-user limits, caps, Redis buckets, guest cleanup cron                                                   |
| Scope creep                                                                                    | 7-week table with cut order; "Not in scope" is binding                                                     |
| pnpm not installed here                                                                        | `corepack enable`; pin `packageManager` in week 1                                                          |

## 10. Open questions

Architecture §13, minus Google (decided: out of v1): naming (Greek vs plain), scope/folder, guest remote-save. Email provider is decided: Resend (dev logs emails when no key is set).

## 11. How to start

Switch to a build agent and say: "Execute Week 1 of `C:\Users\ff300\.opencode\plan\tool-studio-plan.md` using `tool-studio-architecture.md`." First actions: `corepack enable`, scaffold the pnpm/turbo workspace, copy the config packages pattern, Docker dev stack (pg + redis + athena), auth module, then the daedalus build spike.
