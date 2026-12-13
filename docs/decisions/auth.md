# Auth

Sessions, login methods, guests. Back to the [decision index](../DECISIONS.md).

---

## 003. Cookie JWT auth copied from Affiliate Hub, with guest sessions

- Date: 2026-12-13
- Status: accepted
- Decision: Access (15 min) and refresh (7 days) JWTs in HttpOnly cookies, passport-jwt, global guards (Throttler, Auth, Active, Roles, Groups), argon2, stateless signup link, forgot/reset password. Added `POST /auth/guest`, which creates a `users` row with `kind=GUEST` and no email. Verifying a signup link while holding a guest session claims that row with an `UPDATE` (`kind=MEMBER`), so tools and records keep their owner.
- Why: Anyone can build a tool without signing up, and signing up keeps their work.
- Rejected: a separate anonymous-device table (needs a re-parent migration on signup).
- Result: Verified against the running API and in the browser. A guest cookie plus a signup link produced the same `users.id` as `MEMBER` (no new row), a replayed link got 400, and the old guest cookie got 401. Rate limit: 10 strict-route calls pass, the 11th gets 429. Roles: admin 200, user 403, anonymous 401.

## 004. `token_version` revokes sessions

- Date: 2026-12-13
- Status: accepted
- Decision: `users.token_version` is copied into both JWTs as `v`. The JWT strategy and `/auth/refresh` reject a token whose `v` differs. A password reset and a guest claim bump it.
- Why: The reference keeps sessions stateless, so a stolen refresh token lives until it expires. This adds a kill switch without a session table.
- Result: Verified. After a password reset both the old access cookie and the old refresh token got 401, and `token_version` went from 1 to 2.

## 005. Refresh cookie path is `/`

- Date: 2026-12-13
- Status: accepted
- Context: The reference scopes the refresh cookie to `/api/v1/auth`. A Next page request never carries it, so server rendering cannot refresh an expired access token and sends the user to login.
- Decision: `AUTH_REFRESH_COOKIE_PATH` defaults to `/`. Hermes `proxy.ts` calls `/auth/refresh` when the access cookie is gone and the refresh cookie is present, then forwards the new cookies to the render and the browser.
- Trade-off: the refresh token is sent with every request to the web origin (HttpOnly, SameSite lax). The API only reads it on `/auth/refresh`.
- Result: Verified against the running Hermes. With only a refresh cookie, `/dashboard` rendered the member's page (200); with no cookies or a garbage refresh cookie it redirected to `/login` (307). Not checked: a real 15-minute expiry in a browser (the access cookie is HttpOnly, so the test sent the refresh cookie alone).

## 006. Email OTP restored, no Google login in v1

- Date: 2026-12-13
- Status: accepted
- Decision: Email OTP uses the reference design: per-email TOTP derived from `OTP_SECRET` (`otpauth`, 120 s step, window 1), Redis lockout after 5 failures and single use per code. Google login is not built.
- Result: Verified in the browser and the API: request code, wrong code (401, stays on the form), correct code signs in, reuse of a used code gets 401, an unknown email gets the same 202.

## 007. Credential routes never trigger refresh-and-redirect

- Date: 2026-12-13
- Status: accepted
- Context: The shared HTTP client treated every 401 as an expired session: it called `/auth/refresh`, and when that failed it redirected to `/login`. A wrong OTP (401) therefore threw the user off the code form. The reference has the same behaviour. Found while testing in the browser.
- Decision: In `@studio/hephaestus/http` a 401 from a route under `/api/v1/auth/` (except `/auth/me`) is returned as an error and does not refresh or redirect.
- Result: Regression tests added (3). Browser: a wrong code keeps the user on `/login-code` with the API message; the right code signs in.
