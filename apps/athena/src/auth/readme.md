# Authentication

Sessions are JWTs in HTTP-only cookies. Login methods: guest session, email and password, email OTP.
There is no Google login.

## Tokens and cookies

| Token   | Cookie (env name)           | Secret                 | Lifetime (env)              | Cookie path (env)                        |
| ------- | --------------------------- | ---------------------- | --------------------------- | ---------------------------------------- |
| Access  | `ACCESS_TOKEN_COOKIE_NAME`  | `ACCESS_TOKEN_SECRET`  | `ACCESS_TOKEN_TTL_SECONDS`  | `/`                                      |
| Refresh | `REFRESH_TOKEN_COOKIE_NAME` | `REFRESH_TOKEN_SECRET` | `REFRESH_TOKEN_TTL_SECONDS` | `AUTH_REFRESH_COOKIE_PATH` (default `/`) |

- Each JWT carries `{ sub, type, v }`. `v` is `users.token_version`. A token whose `v` differs from the user's
  current value is rejected, so bumping it revokes every session of that user. A password reset and a
  guest claim bump it.
- A refresh token cannot be used as an access token, or the other way round.
- The refresh cookie path is `/` so the Next `proxy.ts` can refresh an expired access token while a page is
  server rendered. The API only reads the refresh cookie on `POST /auth/refresh`.
- The strategy (`auth.jwt.ts`) also accepts `Authorization: Bearer <access token>`.
- `findAuthUserById` is `@Cacheable` for 60 seconds. Login, claim, password and group changes evict it.

## Guards (global, in order)

Throttler, Auth (skipped for `@Public()`), UnProtected (account must be `ACTIVE`; skipped for `@Public()` and
`@Unprotected()`), Roles, Groups. Everything is protected by default.

## Guests

- `POST /auth/guest` creates a `users` row with `kind=GUEST`, no email, and sets both cookies. If a valid session
  cookie is present it reuses that user.
- `POST /auth/verify-email` with a guest session claims that row: `UPDATE users SET email, kind='MEMBER',
claimed_at, token_version = token_version + 1`. `id` never changes, so everything the guest owns stays theirs.
  Without a guest session it creates a new `MEMBER`.

## Routes (`/api/v1/auth`)

| Route                                                                 | Notes                                                                       |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `POST /guest`                                                         | public, strict throttle                                                     |
| `POST /signup` `{ email }`                                            | stores nothing; emails an AES-256-GCM link valid 60 minutes; 409 if taken   |
| `POST /verify-email/preview` / `POST /verify-email`                   | preview does not consume; verify creates or claims the member, sets cookies |
| `POST /password` `{ password }`                                       | session needed; first password only                                         |
| `POST /login` `{ email, password }`                                   | argon2; unknown email costs the same time as a wrong password               |
| `POST /otp/request` / `POST /otp/verify`                              | TOTP (`otpauth`, 120 s step) per email; Redis lockout after 5 failures      |
| `POST /forgot-password`, `/reset-password/preview`, `/reset-password` | single-use hashed tokens in `auth_tokens`, 1 hour                           |
| `POST /refresh`, `POST /logout`, `GET /me`                            | `refresh` and `logout` are `@Public()`; `me` is `@Unprotected()`            |

Credential routes use `AUTH_STRICT_THROTTLE` (10 per minute). Their 401 answers mean bad credentials, not an
expired session, so the web HTTP client never refreshes or redirects on them.

## Emails

Auth emails go through the BullMQ `coms` queue and are sent by the worker (Resend or SMTP). With no provider
configured the worker logs the email, including the link or code, in development.
