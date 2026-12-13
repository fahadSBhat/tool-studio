# UI

Design system and screens. Back to the [decision index](../DECISIONS.md).

---

## 008. Studio design ported from the app builder, themed only through tokens

- Date: 2026-12-13
- Status: accepted
- Decision: The workspace look from `harmony-app-builder/static/index.html` (top bar with apps menu and device toggle, chat pane with planner and executor cards, browser-framed preview, shimmer loading, share dialog) is rebuilt in `apps/hermes` under `/studio` with iris components. Every value lives in `packages/iris/src/styles/global.css`: zinc surfaces and the violet primary as `--background`, `--card`, `--primary` and the rest, the logo gradient as `--brand-from` and `--brand-to`, the animations as `--animate-*` tokens with `@keyframes`, and `shimmer` and `stagger-*` as `@utility` classes. Components use only token utilities (`bg-primary`, `text-muted-foreground`, `border-success/20`, `from-brand-from`). The device toggle and the expiry picker use shadcn `toggle-group`, added with the CLI and fixed up per the rules.
- Why: The user asked for the app builder's design and for all theme values to stay in `global.css`.
- Rejected: copying the original Tailwind CDN markup (hard-coded zinc, violet and amber classes, arbitrary pixel values, inline styles).
- Result: Verified in the browser in dark and light, at tablet width and in the small-screen tabs layout; the `studio.state` reducer has unit tests. A scan of the new files found no hex or named colors, no arbitrary values and no inline styles.
- Caveat: the generate flow is a **demo**. `studio.demo.ts` and the timers in `studio.hooks.ts` fake the planner, questions and build, and the preview is a sample EMI calculator. Share creates a local placeholder link that is not stored. All of it is replaced when the generation API and agent land.
