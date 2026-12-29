# Contributing to Guesstora

Thank you for contributing. Follow the workflow and checks below to keep changes clean and verified.

## Repository Layout

- `client/` — React + Vite frontend
- `server/` — Express 5 + Sequelize + MySQL backend with Node built-in `node:test` suites
- `docker-compose.yml` — Local MySQL 8.4, API, and web services

## Local Verification

### Client

```bash
cd client
npm ci
npm run build
```

### Server

```bash
cd server
npm ci
find src scripts -name '*.js' -print0 | xargs -0 -n1 node --check
node --test test/config.test.js test/database.test.js test/databaseBackup.test.js test/health.test.js test/migrations.test.js test/security.test.js test/seed.test.js
```

For full database-backed integration tests, run `npm test --prefix server` with MySQL configured.

## Security Guidelines

- Never commit `.env` files, database dumps, encryption keys, or JWT secrets.
- Always validate request payloads and guard `JSON.parse()` calls on stored strings.
- Use parameterized queries or Sequelize bindings; never interpolate untrusted identifiers into SQL.
