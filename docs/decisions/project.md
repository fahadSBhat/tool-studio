# Project

Structure, tooling and workflow. Back to the [decision index](../DECISIONS.md).

---

## 001. Monorepo copied from Affiliate Hub, pnpm instead of Yarn

- Date: 2026-12-13
- Status: accepted
- Decision: `apps/athena` (NestJS on Fastify, Drizzle, Postgres, Redis, BullMQ), `apps/hermes` (Next.js App Router), shared packages `iris`, `hephaestus`, `themis`, `nike` and the tooling configs are copied from `C:\Users\ff300\Documents\new\affilathub`, scope renamed to `@studio/*`. Package manager is pnpm with `node-linker=hoisted` and `workspace:*` internal deps. Rule files in `.claude/rules` and the Docker dev stack are copied and adapted.
- Why: The user asked for the same architecture, rules and Docker layout, with pnpm. Hoisted linking keeps the reference's named-volume `node_modules` trick working in Docker.
- Rejected: Yarn 4 (user chose pnpm); pnpm's isolated linker (symlinked `node_modules` per package defeats the Docker volume setup).
- Result: Verified. `pnpm install` needs `allowBuilds` for argon2, @swc/core, esbuild and msgpackr-extract (pnpm 12 blocks build scripts otherwise). The Docker dev stack (pg, redis, migration, athena, worker) builds and runs; lint, typecheck and 98+ tests pass across the workspace.

## 002. Migrations come only from `drizzle-kit generate`

- Date: 2026-12-13
- Status: accepted
- Decision: Edit the entity, run `pnpm --filter @studio/athena db:generate`, review the SQL, apply with `db:migrate`. A generated migration is edited by hand only when Drizzle cannot express the change (triggers, partial-index predicates, custom checks); the reason is logged here.
- Why: Hand-written migrations drift from the Drizzle snapshot and break the next `generate`.
- Result: _pending_
