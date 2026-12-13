# Decision log

Append-only. Entries live in `docs/decisions/<module>.md`, numbered globally and dated. Add a row here for every new entry.

| #   | Module  | Decision                                                               | Date       |
| --- | ------- | ---------------------------------------------------------------------- | ---------- |
| 001 | project | Monorepo structure copied from Affiliate Hub; pnpm replaces Yarn       | 2026-12-13 |
| 002 | project | Migrations come from `drizzle-kit generate`; hand edits only if needed | 2026-12-13 |
| 003 | auth    | Cookie JWT auth copied from Affiliate Hub, with guest sessions         | 2026-12-13 |
| 004 | auth    | `token_version` claim revokes every session of a user                  | 2026-12-13 |
| 005 | auth    | Refresh cookie path is `/` so `proxy.ts` can refresh during SSR        | 2026-12-13 |
| 006 | auth    | Email OTP uses the reference TOTP design; no Google login in v1        | 2026-12-13 |
| 007 | auth    | Credential routes never trigger refresh-and-redirect                   | 2026-12-13 |
| 008 | ui      | Studio design ported from the app builder, themed only through tokens  | 2026-12-13 |
| 009 | tools   | Tool specs are data checked by `daedalus`, not generated code          | 2026-12-13 |
| 010 | tools   | Versions are immutable, enforced by a database trigger                 | 2026-12-13 |
| 011 | tools   | Saved results are recomputed server-side with an author name snapshot  | 2026-12-13 |
| 012 | tools   | Template generator first; Gemini agent behind the same interface       | 2026-12-13 |
| 013 | tools   | Tool agent is two LangGraph graphs; template generator removed         | 2026-12-13 |
| 014 | tools   | Gemini model ids in `infra_settings`, key in the environment           | 2026-12-13 |
| 015 | tools   | Planner states what saving means and prefers simpler builds            | 2026-12-13 |
| 016 | tools   | Custom tools are React TSX compiled with esbuild, not single-file HTML | 2026-12-13 |
| 017 | tools   | Code tools run in a locked iframe behind a validated bridge            | 2026-12-13 |
| 018 | tools   | Saved records private per user and tool, with write guardrails         | 2026-12-13 |
| 019 | tools   | Code builds use the fast model                                         | 2026-12-13 |
| 020 | tools   | Agent evals use an LLM as judge with a fixed pass rule                 | 2026-12-13 |
| 021 | tools   | Planner asks until clear; always asks a style for UI tools             | 2026-12-13 |
| 022 | tools   | Non-tool messages get a one-call reply                                 | 2026-12-13 |
| 023 | tools   | UI design rules from UI Skills, trimmed to the sandbox                 | 2026-12-13 |
| 024 | tools   | Plan card shows a wireframe and a Mermaid flow diagram (as an image)   | 2026-12-13 |
| 025 | tools   | Google ADK beside LangGraph, chosen per request with shared metrics    | 2026-12-13 |
| 026 | tools   | Generate with both engines and compare the saved versions in preview   | 2026-12-14 |
| 027 | tools   | Custom tools use Tailwind and a fixed shadcn kit, compiled server-side | 2026-12-14 |
