# Operational scripts

Not part of the running app — nothing under `app/` or `lib/` imports anything here. These are
one-off tools for provisioning and bootstrapping the DynamoDB table. Full narrative
documentation: `docs/AWS_SETUP.md`. Run in this order:

## 1. Create the table

```bash
TABLE_NAME=ViirEventsPlatform AWS_REGION=ap-south-1 ./scripts/aws/create-dynamodb-table.sh
```

Creates the table (if it doesn't already exist) with `PK`/`SK`, all three GSIs, on-demand
billing, then enables Point-in-Time Recovery and TTL (on the `ttl` attribute). Safe to re-run.
Requires the AWS CLI (v2) configured with credentials that can create tables — broader
permissions than the app's own runtime IAM policy (`docs/AWS_SETUP.md` §3), since this is a
one-time DDL operation, not something the deployed app ever does itself.

## 2. Verify it's ready

```bash
TABLE_NAME=ViirEventsPlatform AWS_REGION=ap-south-1 ./scripts/aws/verify-dynamodb-table.sh
```

Confirms table status, all three GSIs are `ACTIVE`, billing mode, PITR, and TTL — then does a
real `PutItem`/`GetItem`/`DeleteItem` round trip (against a throwaway `PK=HEALTHCHECK` item) to
confirm whatever credentials are active can actually read and write, not just that the table
exists. Exits non-zero if anything fails. Uses `jq` for readable output if installed; falls back
to a plain-text check otherwise.

## 3. Seed initial data

```bash
SEED_ADMIN_EMAIL=admin@viirtrading.com \
SEED_ADMIN_PASSWORD='<a-long-random-password>' \
npx tsx scripts/seed.ts
```

Creates, in order: the default `SiteSettings` row, one `super_admin` account, and one sample
published `Event` — using the app's own real repositories/services (`@/lib/db/repositories`,
`@/lib/services`), not hand-rolled `PutItem` calls, so the data is guaranteed to match the real
schema (correct GSI population, the `capacity`-absent-means-unlimited trick, etc.). Every step
checks for an existing record first, so it's safe to re-run against an already-seeded table.

Needs the same environment the app itself needs to reach DynamoDB (`DYNAMODB_TABLE_NAME`,
`AWS_REGION`, and either real credentials or `DYNAMODB_ENDPOINT` for DynamoDB Local) — see
`.env.example`. Full variable reference is in `scripts/seed.ts`'s header comment.

After this step: log into `/admin/login` with the seeded admin's email/password, then follow
`docs/LAUNCH_CHECKLIST.md` Stage 2 step 4 onward (Site Settings branding, attaching a
Venue/Speaker to the sample event if wanted, etc.).
