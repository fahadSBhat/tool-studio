# Tool creation decisions

## 009. Tool specs are data checked by `@studio/daedalus`, not generated code

- **Date:** 2026-12-13
- **Decision:** A simple tool is a JSON spec (fields, formulas, outputs, optional storage). The spec engine has no AI and no framework dependency: Zod schema, a whitelisted formula language, a verifier that stress-tests every formula at each field's bounds, and six templates. The server verifies a spec before saving it, and the browser uses the same package to render it.
- **Why:** A spec cannot run arbitrary code, so it needs no sandbox, can be verified exhaustively, and can be shown with a diff. Code is the fallback for what a spec cannot express (later, in a sandboxed iframe).
- **Spike S1 result (shipping as TypeScript source):** works for Nest. `daedalus` is loaded like `themis` (Node type stripping on a workspace-linked path, never under `node_modules`), erasable TypeScript only, `.ts` import extensions, and `allowImportingTsExtensions` in `apps/athena/tsconfig.json`. Built `dist/main` boots and serves it. Next.js works too: `@studio/daedalus` is in `transpilePackages`, `apps/hermes/tsconfig.json` allows `.ts` imports, `next build` passes, and the studio renders a spec in the browser. Docker: the dev image now copies `packages/daedalus` (rebuild it with `docker compose build`).

## Known gaps in this change

- The studio does not reload existing tools when the page is refreshed; the tool and its history are in Postgres but there is no tool picker yet (the "Your apps" menu shows only the current tool).
- Planner questions and the plan card are still simulated; only the build, refine, restore and saving steps are real.
- `store.mode = auto` is implemented in the renderer (saves 2 s after the last change, skipping unchanged values) but only unit-level reasoning covers it; the browser check exercised `manual`.
- The Gemini agent, code tier, sandbox, sharing and shared-visibility records are not part of this change.

## 010. Versions are immutable, enforced in the database

- **Date:** 2026-12-13
- **Decision:** `tool_versions` has a `BEFORE UPDATE OR DELETE` trigger that raises. Refine and restore always insert a new version (`restored_from` records the source). A check constraint requires `SPEC` rows to carry a spec and no source and `CODE` rows the reverse.
- **Exception to "migrations come from drizzle-kit":** the trigger is `0002_tool_versions_immutable.sql`, created with `drizzle-kit generate --custom`, because Drizzle cannot express triggers. Deleting a tool still cascades to its versions (tested); in practice tools are soft-deleted.

## 011. Saved results are recomputed on the server and carry an author snapshot

- **Date:** 2026-12-13
- **Decision:** `POST /tools/:id/records` accepts only inputs and extra fields. The server clamps inputs to the spec's limits, recomputes the outputs, and stores `{ inputs, outputs, extra }` as `jsonb` with `author_id` and `author_name`. A client cannot send outputs (the request is rejected).
- **Author name:** the display name, else the part of the email before `@`, else `Guest-` plus the last four characters of the user id. It is copied at save time, so later renames do not rewrite history.
- **Visibility:** records are private to their author for now; shared records come later.
- **Limits:** 16 KB per record (database check), 5000 per author per tool, 100 tools per guest and 1000 per member.

## 012. Template generator first; Gemini agent behind the same interface

- **Date:** 2026-12-13
- **Decision:** `ToolGenerator` turns a prompt into a verified spec. The first implementation matches keywords to the six verified templates, so tool creation works with no API key. The LangGraph and Gemini generator is added behind the same interface.
- **Status:** the agent, the code tier and the sandbox are not part of this change.
