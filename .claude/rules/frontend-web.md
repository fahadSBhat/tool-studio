---
description: Rules for the public site and studio app (apps/hermes)
paths:
  - "apps/hermes/**"
---

# Web rules (`apps/hermes`)

Read before changing the public site or the studio app. Reference feature to copy: `src/features/login/`.

## One folder per feature

Everything for a screen or domain lives in `src/features/<feature>/`:

```
src/features/<feature>/
  <feature>.tsx              the screen (composes components)
  <feature>.components.tsx   presentational pieces
  <feature>.constants.ts
  <feature>.schema.ts        Zod schemas (forms, payloads)
  <feature>.services.ts      HTTP calls for this feature
  <feature>.query.ts         React Query hooks
  <feature>.utils.ts
  index.ts                   barrel: export only what routes need
  __test__/
```

Shared, non-feature code: `src/components` (shared UI and layout), `src/services/<domain>` (HTTP used by several features), `src/queries`, `src/schemas` (API response schemas), `src/store/global` (Zustand, split into `global.ts`, `selectors.ts`, `hooks.ts`, `provider.tsx`, `index.ts`; read with `useGlobalStore(selector)` or `useUser()`; add middleware only when a feature needs it), `src/config`, `src/constants`, `src/types`, `src/utils`, `src/providers`.

## App Router

- Route files in `src/app/` are thin: they render a feature and nothing else.
- Route groups: `(public)` marketing/directory/pricing, `(auth)` login/signup flows, `(app)` signed-in area. The `(app)` layout loads the user on the server and redirects to `/login` when there is no session.
- Server Components by default. Add `"use client"` only for state, effects, event handlers or browser APIs; keep client components small.
- Server-side API calls forward cookies with `getServerContext()` (`src/utils/server-context.ts`).

## Data, forms, styling

- All HTTP goes through `@/services/http` (it sets the API base URL for server and client alike) with a Zod `responseSchema`. Never call `fetch` directly for API requests, and never import `http` from the package directly in features.
- **API routes are constants.** Every URL lives in `API_ENDPOINTS` in the feature's `<feature>.constants.ts` (shared services: `src/services/<domain>/<domain>.constants.ts`), as Nova does. Path params are `:name` placeholders filled with `.replace(':id', id)`. Services never write a URL string.
- Client data: React Query (`@studio/hephaestus/query`). Global client state: Zustand through `useGlobalStore` selectors. Do not duplicate server data in the store, with one exception: the signed-in user. The server layout loads it, `GlobalStoreProvider` seeds `useUserQuery` with it, and the query refreshes it on tab focus and every 5 minutes, copying each result into the store (decision 019). A login must remove the cached user query.
- Forms: shadcn `Form` (`@studio/iris/components/form`) on react-hook-form with `zodResolver` and the feature's schema. Build each field with `FormField` > `FormItem` > `FormLabel` + `FormControl` (shadcn `Input`, `Select`, `Checkbox`, ...) + `FormMessage`; do not hand-roll labels or error text. Reference: `features/login/login.components.tsx`.
- UI comes from `@studio/iris/components/*`, and **shadcn first**: if shadcn has a component for it, use it (it already handles mobile layout and animations, so do not hand-build those). See "shadcn first" in `project.md`. Need a new shared component? Add it to `packages/iris`, not here.
- Tailwind v4 with tokens from `@studio/iris/global.css`. No `tailwind.config` file. **No hard-coded colors or arbitrary values anywhere; follow "Styling and theming" in `project.md`.** Every layout includes the `ThemeToggle`.
- Icons from `@studio/nike`.
- Layouts must work in phone browsers (the product is web-only, responsive).

## Tests

- Vitest + Testing Library in each feature's `__test__/`. Test schemas and logic first.
