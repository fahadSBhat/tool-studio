# Security policy

## Reporting a vulnerability

Please report security problems privately. Do not open a public issue.

Use GitHub's private vulnerability reporting: open the **Security** tab of this repository and choose
**Report a vulnerability**. Include what you found, how to reproduce it, and the impact you expect.

You can expect an acknowledgement within a few days. Please give a reasonable time to fix the problem before
disclosing it.

## Scope

This project is early and not yet deployed anywhere by its author. The most security-relevant parts are:

- Authentication and sessions (`apps/athena/src/auth`): cookie JWTs, guest claiming, token revocation, OTP, password reset.
- Request validation and rate limiting in the API.
- The planned code tier (a sandboxed iframe for generated code) once it exists.

## Notes for deployers

- The values in `.env.example` files are **development placeholders**. Generate fresh secrets for every real
  environment (at least 32 random characters each, all different from one another). The API refuses to start
  when two secrets are equal or too short.
- Set `AUTH_COOKIE_DOMAIN`, use HTTPS, and keep `AUTH_COOKIE_SAMESITE=lax` unless you also enforce CSRF protection.
- Set `RESEND_API_KEY` in production; the API requires it there.
- Sessions are stateless JWTs. To revoke every session of a user, increase `users.token_version`.
