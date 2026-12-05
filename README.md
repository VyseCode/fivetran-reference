# Fivetran Reference

A local-only Fivetran-style data integration workspace built for product reference and interaction testing. It includes a connector catalog and setup wizard, destination mapping, incremental/full schedule controls, schema explorer, usage analytics, alerts, and detailed sync logs.

## Run locally

Requirements: Node.js 20.9+, npm, and local MongoDB.

```bash
npm install
cp .env.example .env.local
npm run seed
npm run dev
```

Open [http://127.0.0.1:4032](http://127.0.0.1:4032). The default database is `fivetran_ref` at `mongodb://127.0.0.1:27017/fivetran_ref`. Override `MONGODB_URI` in `.env.local` to use another local MongoDB database.

`npm run seed` uses safe upserts. Running it repeatedly updates the same four synthetic connector fixtures and baseline sync records; it does not drop collections or reset local data.

## Local workflows

- Add, configure, pause, resume, search, filter, and delete mock connectors.
- Map sources to the included Snowflake, BigQuery, Redshift, or Databricks demo destinations.
- Browse source tables and columns; syncs can record a synthetic schema addition in persistent schema-change history.
- Run incremental or full fixture syncs, inspect logs, and choose a deterministic failure scenario to exercise retry.
- Review recent sync history, connector status, latency labels, usage charts, and workspace alerts.

Every connector reads a fixed synthetic fixture. A successful sync merges deterministic keys into a stable local destination row count, so repeating it does not grow the destination count. “Rows synced” describes the simulated work for that run. Failure scenarios leave destination counts unchanged.

## API

- `GET /api/dashboard`, `GET /api/connectors`, `GET /api/destinations`, `GET /api/runs`
- `POST /api/connectors`, `GET|PATCH|DELETE /api/connectors/:id`
- `POST /api/connectors/:id/sync` with optional `{ "mode": "incremental" | "full", "simulateFailure": boolean, "schemaChange": boolean }`
- `GET /api/runs/:id`

Requests are validated with Zod; connector and sync history data are persisted in MongoDB through Mongoose.

## Safety and scope

This is an unauthenticated, single-user local reference, intended to run on loopback. It does not extract data, store credentials, contact source APIs, connect to a real warehouse, or perform external syncs. Destinations, schedules, billing labels, records, and usage charts are illustrative demo state only. Do not expose it to an untrusted network.

## Checks

```bash
npm run lint
npm run typecheck
npm test
npm run build
```
