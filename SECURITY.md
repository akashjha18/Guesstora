# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in Guesstora, please report it privately through GitHub Security Advisories or directly to the repository owner before disclosing it publicly.

## Security Expectations

- Never commit `.env` files, database credentials, JWT secrets, or payment gateway keys.
- Use `JWT_SECRET` values meeting production strength checks enforced in `server/src/config.js`.
- Always validate public payloads and SQL identifiers before executing queries.
- Keep dependencies updated via the configured weekly Dependabot checks.
