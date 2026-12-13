# Contributing

Thanks for helping. This project is early, so please open an issue before starting anything large.

## Set up

Follow the quick start in the [README](README.md). You need Node 22+, pnpm and Docker.

## Before you change code

Read [CLAUDE.md](CLAUDE.md) and the rule file for the area you touch in [.claude/rules](.claude/rules):

| Area                | Rule file                       |
| ------------------- | ------------------------------- |
| Anything            | `.claude/rules/project.md`      |
| API (`apps/athena`) | `.claude/rules/backend.md`      |
| Web (`apps/hermes`) | `.claude/rules/frontend-web.md` |

The short version:

- One folder per feature, with everything for that feature inside it.
- Validate every request with Zod in the controller (`z.strictObject` for bodies and queries).
- Wrap every database call in `try`/`catch` ending with `handleDatabaseError`.
- No comments, no nested `if`, no `console.*`.
- Theme values (colors, radius, fonts, animations) live only in `packages/iris/src/styles/global.css`. Use Tailwind
  token utilities everywhere else: no hex values, no named palette colors, no arbitrary values, no inline styles.
- shadcn first: add components with the CLI from `packages/iris`, then apply the fixes described in `project.md`.
- Packages never import apps, and apps never import each other.

## Database migrations

Always generate them: edit the entity, run `pnpm --filter @studio/athena db:generate`, review the SQL, apply it with
`pnpm dev:migration`. Edit a generated migration by hand only when Drizzle cannot express the change (triggers,
partial-index predicates, custom checks), and record the reason in `docs/decisions/`.

## Checks

Run these before opening a pull request. CI runs the same ones.

```bash
pnpm lint
pnpm format
pnpm typecheck
pnpm test
pnpm build
```

Add tests with your change. Guards, pipes, reducers and utilities get unit tests next to the feature in `__test__/`.

## Decisions

Record every significant decision (stack, structure, dependency major, auth, data model) as an entry in
`docs/decisions/<module>.md` and add a row to `docs/DECISIONS.md`: what, why, what you rejected, and later the result.

## Pull requests

- Keep them small and focused. Describe what changed and why.
- Commit messages: imperative, short subject, the reason in the body when it is not obvious.
- Do not commit secrets or `.env` files. Only `.env.example` files are tracked.

By contributing you agree that your contributions are licensed under the [MIT License](LICENSE).
