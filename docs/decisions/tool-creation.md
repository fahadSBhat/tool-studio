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

## 013. The tool agent is two LangGraph graphs behind the tools API; the template generator is gone

- **Date:** 2026-12-13
- **Supersedes:** 012 (template generator first). The keyword matcher, `TemplateGenerator` and `matchTemplate` are deleted. `@studio/daedalus` keeps the six verified specs only as test fixtures and as the worked example shown to the model (`EXAMPLE_SPECS`). With no key or no model ids configured, the API answers 503; nothing falls back to canned tools.
- **Decision:** `apps/athena/src/agent` runs LangGraph state graphs on Gemini (`@langchain/langgraph` 1.8, `@langchain/google-genai` 2.3).
  - **Plan graph** (`POST /tools/plan`): `understand` (intake, fast model) then either stops with up to 3 questions (only on the first round), stops as `unsupported` with a one-sentence reason, or continues to `plan` (fast model).
  - **Build graph** (`POST /tools`, `POST /tools/:id/refine`): `build` (strong model) then `verify` (the `daedalus` verifier, not the model) then up to 2 `repair` rounds that receive the issue codes and paths. An unreadable reply counts as a failed draft and is repaired like any other. Nothing is saved unless the verifier passes.
- **Why synchronous and stateless for now:** both graphs finish in 2 to 40 seconds, and the studio already holds the conversation state, so the API takes the prompt, answers and approved plan on each call. No checkpointer, queue or streaming yet; those are the next step if runs get longer or need to survive a restart. Planner, then builder, matches the studio's existing questions, plan card, build flow.
- **Safety:** user text is wrapped in `<request>`, `<answers>` and `<current_spec>` tags and declared to be data. The model cannot pick what is saved: the verifier decides. Provider errors are logged with keys redacted and answered with a generic 502; a failed build answers 422 with the verifier issues.
- **Known cost:** the strong model takes about 10 to 35 seconds to build a spec. The UI shows progress steps by time, not by real graph events.

## 014. Gemini model ids live in `infra_settings`, the key in the environment

- **Date:** 2026-12-13
- **Decision:** `infra_settings` key `ai.models` holds `{ "fast": "...", "strong": "..." }`. The API key is `GOOGLE_GENERATIVE_AI_API_KEY` (gitignored `.env`). `GEMINI_MODEL` is only a one-model fallback for local use. Models are never named in code.
- **Why:** models are retired often (`gemini-2.5-flash` already refuses new users), and changing a setting is cheaper than a deploy.
- **Dev setup used:** `fast = gemini-3.5-flash-lite`, `strong = gemini-3.5-flash`.

## 015. The planner tells the model what saving means, and prefers a simpler build to a refusal

- **Date:** 2026-12-13
- **Decision:** the capability list given to the model says explicitly that logs and trackers are supported as one saved record per entry, and that a to-do list (many items in one record), a web page, PDFs, charts and dates are not. When a simpler version fits, the planner chooses it and lists what it left out under "out of scope" instead of refusing.
- **Why:** the first version told a user that "a tracker for my gym workouts" needed unsupported data storage, which was wrong, and refused a request a single-entry form could serve.

## 016. Custom tools are React TSX compiled with esbuild, never single-file HTML

- **Date:** 2026-12-13
- **Decision:** when the form engine cannot express a request, the agent writes one TSX file (only `import ... from 'react'`, `export default function App()`) with a manifest describing the saved record. The server scans it (`scanCode`), compiles it with esbuild and stores source, compiled output and manifest on the version. The user must consent on the plan card. A kill switch `tools.codeTierEnabled` in `infra_settings` turns the tier off.
- **Why:** the product owner rejected single-file HTML. React gives real components and a checkable import surface. Code cannot be verified like a spec, so consent and the sandbox carry the safety.

## 017. Code tools run in a locked iframe, talking to the host through a validated bridge

- **Date:** 2026-12-13
- **Decision:** `sandbox="allow-scripts allow-forms"`, a strict CSP meta tag (no network, `form-action 'none'`), no same-origin, popups, modals or top navigation. `allow-forms` is needed or React `onSubmit` never fires; the CSP stops any form from sending. The only way out is `toolStore.save/list/remove` through a bridge that checks the message source, origin `null`, shape, 20 KB size and 20 calls per 10 s. The React runtime is served by the API at `GET /api/v1/tools/runtime`.
- **Why:** model-written code is untrusted. Live probes of fetch, XHR, images, websockets, cookies, storage, parent access, navigation, popups, alerts, eval and form posts were all blocked.

## 018. Saved records are private per user and tool, with write guardrails

- **Date:** 2026-12-13
- **Decision:** records are scoped by owner and author, so another user gets 404. Only flat records matching the manifest are accepted (`validateCodeRecord`). Limits: 30 writes per minute per user, 5000 records per author per tool, 16 KB per record, and a daily cap on model-built versions (guest 20, member 100; restores are free).
- **Why:** the sandbox is the only caller we cannot trust, so the server enforces the schema and the rate itself.

## 019. Code builds use the fast model

- **Date:** 2026-12-13
- **Decision:** `CODE_MODEL_TIER = 'fast'`, with 16384 output tokens.
- **Why:** the strong model took 34 to 158 s on code builds (thinking tokens, hitting the token cap); the fast model took 6 to 9 s with comparable results on the to-do test.

## 020. Agent evals use an LLM as judge with a fixed pass rule

- **Date:** 2026-12-13
- **Decision:** `pnpm --filter @studio/athena eval` runs 23 cases through the real agent and scores tier choice, repairs, render smoke and a judge on relevance, completeness, correctness, usability and safety. The pass rule is fixed in code, not left to the judge. Reports go to `apps/athena/evals/reports/` (gitignored).
- **Why:** prompt and model changes need a number, not an impression. The free Gemini tier rate-limits, so the runner retries with backoff and reports errors separately from failures.

## 021. The planner keeps asking until the request is clear, and always asks for a style for UI tools

- **Date:** 2026-12-13
- **Decision:** the one-round limit is gone. The planner asks round after round (never repeating a question) until it is clear, and stops when the user says "build it as is", picks "You choose for me", or after 10 answers. Any code tool gets a "Which style should it have?" question added by the graph (not left to the model) with five presets (Modern, Minimal, Creative, Professional, Friendly), each with a one-line description, unless the user already named a style. The chosen style's guidance goes to the builder; Modern is the default.
- **Why:** a "build me a page" request was built without asking what kind of page or what it should look like.

## 022. A message that is not a tool request is answered in the same single call

- **Date:** 2026-12-13
- **Decision:** the intake step can return `fit: "chat"` with the answer in `reason`. The API returns `status: "reply"` and nothing is planned or built. Never used when the user is changing an existing tool. Prompts as short as one character are accepted.
- **Why:** "hi" should get a greeting, not a failed build. It costs one model call.

## 023. UI design rules come from UI Skills, trimmed to the sandbox

- **Date:** 2026-12-13
- **Decision:** `npx ui-skills get` for `baseline-ui`, `fixing-accessibility` and `fixing-motion-performance` (MIT, ibelick/skills) was read and condensed into `DESIGN_RULES` in `agent.prompts.ts`, added to every code build prompt. Tailwind and `motion/react` advice was dropped because the sandbox has neither. Fetched skill text is reviewed before use, never passed through as instructions.
- **Why:** gives the builder concrete rules (accessible names, keyboard, reduced motion, compositor-only animation, no gradients) instead of "make it nice".

## 024. Plans carry a wireframe and a Mermaid flow diagram, drawn as an image

- **Date:** 2026-12-13
- **Decision:** the plan has `sketch` (plain-text wireframe) and `diagram` (Mermaid flowchart source). The server keeps a diagram only if it starts with `flowchart`/`graph`, is at most 24 lines, and has no directives, click handlers, HTML, links or styling; otherwise it is empty. The web app draws it with `mermaid` (strict security level, no HTML labels) and shows it as an `<img>` data URL, so nothing in it can run as a script. The Markdown source is one click away. If Mermaid cannot draw it, the source is shown instead.
- **Why:** the plan card should show how the tool flows and looks before the user approves a build, using model text we never trust.

## 025. Google ADK runs the same agents beside LangGraph, chosen per request

- **Date:** 2026-12-13
- **Decision:** `@google/adk` (pinned 1.6.0) implements the planner and both builders next to the LangGraph graphs, in `apps/athena/src/agent/adk`. `POST /tools/plan`, `POST /tools` and `POST /tools/:id/refine` take an optional `engine` (`langgraph` default, or `adk`). Both engines implement one `AgentEngine` interface and report the same `RunMetrics` (time, model calls, tokens, repairs, trace), which the studio shows beside each plan and version, with an engine toggle in the composer.
- **What is shared:** the prompts (`agent.prompts.ts`), model ids and sampling settings, `decideIntake` (`agent.rules.ts`), `verifySpec`, `checkCodeDraft` and the esbuild compile. The model only drafts; the verifier and checks decide, as in 013. In ADK the checks are non-LLM agents (`PlanGate`, `SpecVerifier`, `CodeChecker`) and the build is a `LoopAgent` with the same budget as LangGraph: one build and two repairs.
- **Where ADK differs, and what we did about it:**
  - ADK catches a failed model call and turns it into an event. The runner rethrows it, so a quota or outage is a 502 as before and never a misleading 422.
  - ADK fills `{key}` in string instructions and replays conversation history. Prompts are full of JSON braces and each call is built fresh, so instructions come from provider functions and agents use `includeContents: 'none'`.
  - ADK adds one identity line (`You are an agent. Your internal name is "X".`) to every system prompt. It is not configurable and costs about a dozen tokens a call; the LangGraph side does not send it.
  - LangGraph's Gemini client retries once on a transient error (`maxRetries: 1`); ADK's does not. Found in local testing, where one ADK code build died on a "high demand" 503 that LangGraph rode out. The ADK models are now wrapped in `RetryingLlm`, one retry after one second, so both behave alike.
  - ADK's `outputSchema` is not used. Replies are parsed with the same `parseJsonReply` and schemas as LangGraph, with the same one retry on unusable JSON.
- **Recording and limits:** a version's `generator` is `gemini` for LangGraph (unchanged) and `gemini-adk` for ADK, so no migration. The daily build limit now counts both values; counting only `gemini` would have let ADK builds past it. `ai.adkEnabled = false` in `infra_settings` switches ADK off (503), like `tools.codeTierEnabled`.
- **Comparing them:** `pnpm --filter @studio/athena eval -- --engine=both` runs every eval case on each engine with the same models and judge, and writes `<stamp>-compare.md` next to the per-engine reports. ADK gets the same transient-error retry as LangGraph, applied per model call.
- **Not verified:** everything above is tested offline with fake models and a stubbed `fetch` against the real Gemini client. No live Gemini run has compared the two engines yet, so there are no quality or latency results to report.

## 026. Generate with both engines and compare the saved versions in the preview

- **Date:** 2026-12-14
- **Decision:** `POST /tools/compare` (new tool) and `POST /tools/:id/compare` (a change) build the same approved plan with LangGraph and ADK at the same time and save each result as a version, LangGraph's first. The response lists one entry per engine: the saved version and its run metrics, or why that engine failed. The studio shows the two with a switch between LangGraph, Google ADK and side by side, and "Keep this one" makes a result the tool you continue with.
- **Why versions and not throwaway candidates:** the versions API is already immutable and every version is tagged with its engine, so the comparison needs no new table or save endpoint, and nothing is lost when you leave. Keeping the older result copies it forward with the existing restore.
- **Why one endpoint and not two calls:** building one engine and then "refining" with the other would hand the second builder the first one's output as its starting point, so the results would not be independent. The server builds both from the same input, in parallel.
- **Details:** the daily build limit needs two builds free, not one. If one engine fails the other's result is still saved and the failure is reported; if both fail it answers like a single failed build. The request has no `engine` field and rejects one. Only the builders are compared: the plan is made once, by the engine selected in the studio.
- **Verified:** a comparison took 2.6 s while the two builds took 1.9 s and 2.6 s alone, so they do run in parallel. Tested with the API and in the studio on live Gemini; unit tests cover one engine failing, both failing and ordering.
