---
description: General rules for the whole monorepo
---

# Project rules

Read this for any change. Area-specific rules: `backend.md`, `frontend-web.md`, `frontend-admin.md`.

## Monorepo

- pnpm workspaces + Turborepo. Node version in `.nvmrc`. Use `pnpm`, never npm or yarn. Run package scripts with `pnpm --filter <name> <script>`.
- Package scope is `@studio/*`. Internal deps use the `workspace:*` range.
- Dependency direction: `apps/*` may import `packages/*`. `packages/*` never import `apps/*`. Apps never import each other.
- Shared packages ship TypeScript source (no build step); Next apps list them in `transpilePackages`.
- Shared constants that exist in both API and frontends (roles, group names) live in `@studio/themis`.

## Naming and files

- Files are kebab-case. Feature files are `<feature>.<kind>.ts` (e.g. `group.service.ts`, `login.schema.ts`).
- No typos in folder or file names; check before creating.
- Named exports, except where a framework needs a default export (Next `page.tsx`, `layout.tsx`).

## TypeScript and quality

- **No comments.** Name things so the code explains itself; split a function instead of annotating it. Write a comment only when the user explicitly asks for one. This covers `//`, `/* */` and JSDoc, in every app and package.
- `strict` is on. No `any` without a comment, no `@ts-ignore`.
- **No nested `if`.** Keep conditionals flat: combine conditions with `&&`, or return early with a guard clause. Never put an `if` inside another `if`.
- Zod is the single validation and schema tool (API DTOs, env, forms, API response parsing).
- No `console.*` (ESLint error). API uses the pino logger; frontends use the toast/error boundary.
- Unused vars must start with `_`.

## Styling and theming (applies to `packages/iris`, `apps/hermes`, `apps/hades`)

- **All theme values live in `packages/iris/src/styles/global.css`**: colors, radius, fonts, state colors. Each is a CSS variable defined for `:root` (light) and `.dark`, then exposed to Tailwind in `@theme inline` as `--color-*`, `--radius-*`, `--font-*`. This file is the only place a literal color value is allowed.
- **Everywhere else use Tailwind utilities backed by those tokens**: `bg-primary`, `text-muted-foreground`, `border-border`, `bg-success`, `rounded-lg`, and the standard spacing/size scale.
- **Never write a hard value** in a component, page or CSS file: no hex/rgb/hsl/oklch, no named palette colors (`text-white`, `bg-blue-500`), no arbitrary values (`w-[137px]`, `text-[#333]`, `ring-[3px]`, `bg-[var(--x)]`), no inline `style` with colors or sizes. Use the scale instead (`ring-3`, `min-w-32`). Allowed: structural selectors and layout templates, as the shadcn CLI generates them (`data-[state=open]:`, `[&_svg]:`, `grid-cols-[1fr_auto]`, container queries) and Radix CSS variables (`max-h-(--radix-...)`). They carry no colors, lengths or font sizes.
- **Need a new color or value?** Add the variable to `:root` and `.dark` and the matching `--color-*` to `@theme inline` in `global.css`, then use the generated utility. Every color token has a `-foreground` partner for text on top of it (`bg-success text-success-foreground`).
- **Light and dark must both work.** Use semantic tokens only, so a component adapts to the theme automatically. Check every new screen and component in both themes with the theme toggle before calling it done.
- **Theme toggle:** `ThemeToggle` from `@studio/iris/components/theme-toggle` (Light / Dark / System) must be reachable from every layout: public header, signed-in header, auth pages, admin sidenav. `ThemeProvider` is mounted once in each app's `Providers`.
- **Exception, HTML email** (`apps/athena/src/email`): email clients cannot read CSS variables, so colors there are literal values. Keep them in the single `EMAIL_COLORS` constant, nowhere else.
- **shadcn components:** add them with the CLI from the UI package (`cd packages/iris && npx shadcn@latest add <name>`), never by copy-pasting. After adding, change any `from "cn"` import to `from "@studio/iris/lib/utils"`, remove a `cn` entry the CLI adds to `package.json`, replace arbitrary values with scale utilities, and add any new color tokens the component uses to `global.css`. See decision 017.

## shadcn first

- **Before writing any UI, check whether shadcn has a component for it, and use it.** Buttons, inputs, cards, dialogs, sheets, sidebar, navigation menu, tabs, tables, select, tooltip, toast and the rest of the shadcn set are never rebuilt by hand.
- **Why:** shadcn components already handle responsive/mobile behavior, keyboard use, accessibility and animations. So do not write your own breakpoints, mobile menus, open/close animations or focus handling for something shadcn covers. Compose shadcn pieces instead (for example `Sidebar` for the admin menu, `NavigationMenu` plus `Sheet` for a site header, `Card` for panels).
- **Only when no shadcn component exists** write a custom component, build it out of shadcn components and theme tokens, and put it in `packages/iris` if more than one screen uses it.
- **Add components with the CLI** (`cd packages/iris && npx shadcn@latest add <name>`), then apply the post-add fixes under "shadcn components" above. A hand-written look-alike is not acceptable; if one exists, replace it with the CLI version.
- Plain layout wrappers (`section`, `div` with Tailwind spacing) and page headings are fine; shadcn has no component for them.

## Environment

- Every app has a `.env.example` listing every variable. Real `.env*` files are gitignored.
- API env is validated with Zod at startup. Add a variable to the schema and `.env.example` together.
- Never hard-code credentials, emails or tokens, including in seed scripts.

## Git and checks

- Pre-commit runs `lint-staged` (eslint --fix + prettier on staged files).
- CI runs lint, format, typecheck, test, build. Keep all green.
- Commit messages: imperative, short subject, why in the body when not obvious.

## Decisions

- Record every significant decision in `docs/decisions/<module>.md` (append-only, numbered globally, dated) and add a row to the index `docs/DECISIONS.md`.
- Never silently downgrade a dependency major. Ask first, then log the decision.
