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
