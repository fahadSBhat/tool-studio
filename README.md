# Tool Studio

Describe a small tool in plain English and get a working one: calculators, planners, trackers, small interactive pages. An AI planner asks about anything that is missing, shows a plan you approve, and a builder makes the tool. Every change is a saved version you can refine, restore and switch between.

> **Status: early.** Authentication, the studio, tool creation with two interchangeable agent engines, and sandboxed custom tools are built and tested. Public sharing is still a demo, and agent progress is shown by time rather than streamed. A Gemini key is needed to create tools (see [AI setup](#ai-setup)).

## Compare LangGraph and Google ADK

Tool Studio runs the same planner and builders on two agent frameworks, **LangGraph** and **Google ADK**, so you can see how they differ on your own requests. Both use the same prompts, Gemini models and safety checks; only the framework changes.

- **In the studio**: pick an engine with the toggle in the composer, or choose **Generate with both**. One request is built on both engines in parallel from the same plan, each result is saved as a version, and the preview switches between LangGraph, Google ADK and a side-by-side view. Time, model calls, tokens and repairs are shown beside each result.
- **From the command line**: `pnpm --filter @studio/athena eval -- --engine=both` runs all 23 eval cases on each engine with the same judge and writes a side-by-side comparison report.

See [Comparing the engines](#comparing-the-engines) for the full commands and [decision 025](docs/decisions/tool-creation.md) for how the two engines are kept equivalent.

## How it works

1. **You describe a tool.** The planner (a fast Gemini model) decides what kind of tool it is, asks short questions only when they change what gets built, and keeps asking until the request is clear or you tell it to build as it is. Messages that are not tool requests, like a greeting, get a plain reply. Tools with their own interface also get a visual style choice.
2. **You approve a plan.** The plan card shows what the tool will do, a text wireframe and a flow diagram.
3. **A builder makes it.** There are two kinds of tool:
   - **Form-and-result tools** are data: fields, safe formulas and displays, checked by a verifier that stress-tests every formula. A spec cannot run code, so it needs no sandbox.
   - **Custom code tools** are one React component for things a form cannot express (a to-do list, a board, a timer). They are compiled with esbuild and run in a locked iframe with no network, and can only save data through a small validated `toolStore`.
4. **Nothing is saved unless it passes the checks.** A failed draft goes back to the builder with the exact problems, up to two repairs. Passing results become an immutable version in Postgres.

The model only drafts. Verifiers, safety scans and the compiler decide what is accepted.

## What works today

- **Auth** with cookie JWTs (short-lived access token, long-lived refresh token, both HttpOnly): guest sessions, email signup link, password login, email-code (TOTP) login, forgot and reset password, and session revocation. A guest who signs up keeps their account: the guest row is upgraded in place, so anything they owned stays theirs.
- **API** on NestJS and Fastify with Drizzle and PostgreSQL, Redis, and a BullMQ worker for email.
- **Web app** on Next.js App Router with a themeable UI kit (light and dark, all values in one CSS file).
- **Studio**: a chat with planner questions and the plan card, a framed live preview of the real saved tool, refine and restore, a version badge that lists every version so you can switch between them, and saved results that carry the author's name. The share dialog is a demo: it shows a placeholder link and there is no public page yet.
- **Two agent engines**: the planner and both builders run on **LangGraph** (the default) or **Google ADK**, chosen per request with an `engine` field and in the studio with a toggle. Both use the same prompts, models and checks, and report time, model calls, tokens and repairs, shown beside each plan and version. **Generate with both** builds one request on both engines from the same plan, runs them in parallel and saves each result as a version; the preview then switches between LangGraph, Google ADK and a side-by-side view, and "Keep this one" makes your pick the tool you carry on with. See [decision 025](docs/decisions/tool-creation.md).
- **Spec engine** (`@studio/daedalus`): the tool format, a safe formula language, a verifier, the custom-tool manifest and safety scan, and six templates used as fixtures. Shared by the API and the browser.
- **Evals**: 23 fixed requests run through the real agent and are scored by deterministic checks and an LLM judge. `--engine=both` runs the same cases on each engine and writes a side-by-side comparison.

Not built yet: public sharing and streaming of agent progress. Custom tools are styled with Tailwind and a fixed set of the app's shadcn components.

## Stack

| Layer    | Choice                                                                                      |
| -------- | ------------------------------------------------------------------------------------------- |
| Monorepo | pnpm workspaces, Turborepo                                                                  |
| API      | NestJS 12 on Fastify, Drizzle ORM, PostgreSQL 17, Redis, BullMQ, argon2, Zod                |
| Agents   | LangGraph and Google ADK on Gemini; esbuild compiles custom tools                           |
| Web      | Next.js (App Router), React 19, Tailwind CSS 4, shadcn/ui, TanStack Query, Zustand, Mermaid |
| Tooling  | TypeScript, ESLint, Prettier, Vitest, Docker Compose, GitHub Actions                        |
| Planned  | Public sharing, streaming agent progress                                                    |

## Quick start

Requirements: Node 22+, pnpm (the version is pinned in `package.json`; `corepack enable` picks it up), Docker.

```bash
pnpm install
cp apps/athena/.env.example apps/athena/.env
cp apps/hermes/.env.example apps/hermes/.env
pnpm dev:backend        # postgres, redis, API, worker, cron (Docker)
pnpm dev:migration      # applies the SQL in apps/athena/drizzle
pnpm dev:app            # web app on http://localhost:3001
pnpm script:user --email you@example.com   # creates RBAC groups and an admin; the password is prompted
```

The API listens on `http://localhost:3000/api/v1` (health check at `/api/v1/health`).
Without a `RESEND_API_KEY` the worker logs emails, including signup links and login codes, instead of sending them.

The secrets in `.env.example` are **development placeholders**. Generate your own for anything that is not local:

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

## AI setup

Creating a tool needs a Gemini key and model ids. Nothing falls back to canned tools: without them the API answers 503.

1. Put your key in `apps/athena/.env` as `GOOGLE_GENERATIVE_AI_API_KEY` (from aistudio.google.com/apikey).
2. Set the model ids in `infra_settings` under the key `ai.models`, as `{"fast": "<model id>", "strong": "<model id>"}` (`POST /api/v1/admin/infra-settings`). They live in settings, not code, because Google retires models often. `GEMINI_MODEL` is a one-model fallback for local use.
3. Optional switches in `infra_settings`: `tools.codeTierEnabled = false` turns custom code tools off, and `ai.adkEnabled = false` turns the ADK engine off. Settings are cached for ten minutes.

If a request fails with "The assistant is not available right now", the model call failed. The API log has Google's real reason: a quota limit (`429`) or a temporary overload (`503`, "high demand"). Free-tier keys have small daily limits per model.

## Comparing the engines

```bash
pnpm --filter @studio/athena eval                      # LangGraph, the default
pnpm --filter @studio/athena eval -- --engine=adk
pnpm --filter @studio/athena eval -- --engine=both     # same cases, models and judge, with a comparison report
pnpm --filter @studio/athena eval -- --only=spec-loan --no-judge   # a quick, cheaper run
```

Evals call Gemini with your key, so they cost tokens. Reports go to `apps/athena/evals/reports/` (gitignored). Each case runs once per engine and model output varies, so repeat a run before drawing conclusions from small differences.

## Repository layout

```
apps/athena           NestJS API, worker and cron entry points
  src/agent           planner and builders: LangGraph graphs, prompts, shared rules
  src/agent/adk       the same agents on Google ADK
  src/evals           agent evals and the engine comparison
apps/hermes           Next.js web app (landing, auth, studio)
packages/daedalus     tool format, formula language, verifier and custom-tool checks
packages/iris         UI kit: shadcn components and the Tailwind theme tokens
packages/hephaestus   HTTP client, React Query client, hooks
packages/themis       Constants shared by the API and the web app
packages/nike         Icons
docker/athena         Dev Docker stack
docs/                 Decision log
```

## Commands

```bash
pnpm lint          # ESLint
pnpm format        # Prettier check
pnpm typecheck
pnpm test          # Vitest
pnpm build
```

Schema changes: edit an `*.entity.ts` file, run `pnpm --filter @studio/athena db:generate`, review the SQL, then
`pnpm dev:migration`. Migrations are always generated by drizzle-kit; see [CONTRIBUTING.md](CONTRIBUTING.md).

## Documentation

- [docs/DECISIONS.md](docs/DECISIONS.md): the decision log, and the best account of why things are built the way they are. Details are in [docs/decisions](docs/decisions).
- [CLAUDE.md](CLAUDE.md) and [.claude/rules](.claude/rules): the coding conventions this repo follows.

## Contributing and security

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first. Report vulnerabilities privately as
described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
