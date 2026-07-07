# AWS Setup — Viir Trading Events Platform (V2)

| | |
|---|---|
| **Document** | AWS_SETUP.md |
| **Purpose** | Provision the AWS side of this platform from a blank account: the DynamoDB table, its indexes, and the credentials the app authenticates with |
| **Depends on** | `docs/DYNAMODB_SCHEMA.md` (why the schema looks like this), `docs/DEPLOYMENT.md` (how this fits into the overall deploy) |
| **Companion** | `docs/VERCEL_SETUP.md` (where these values get entered) |

---

## 1. What you're provisioning

One DynamoDB table per environment (production, and — recommended — a separate one for staging;
see `.env.staging.example`/`.env.production.example`), plus a way for the deployed app to
authenticate against it without ever putting a long-lived AWS secret in the client bundle. No
other AWS service is required — no Lambda, no API Gateway, no S3, no RDS. This app only talks to
DynamoDB.

## 2. Creating the table

**Table name:** matches `DYNAMODB_TABLE_NAME` (defaults to `ViirEventsPlatform` if unset — see
`lib/db/table.ts`). Use a distinct name per environment, e.g. `ViirEventsPlatform` (production),
`ViirEventsPlatform-staging`, `ViirEventsPlatform-dev`.

**Region:** `ap-south-1` (Mumbai) is the default (`AWS_REGION`, `lib/db/table.ts`) — matches the
business's primary user base. Change only if there's a specific reason to serve from elsewhere;
whatever you choose, set `AWS_REGION` to match everywhere the app runs.

**Billing mode:** On-demand (`PAY_PER_REQUEST`) — see §5 (Cost optimization) for why.

**Keys and indexes** (full rationale in `docs/DYNAMODB_SCHEMA.md` §3):

| Key | Type | Role |
|---|---|---|
| `PK` | String | Table partition key |
| `SK` | String | Table sort key |
| `GSI1PK` / `GSI1SK` | String | GSI1 — unique alternate-key lookups (event-by-slug, admin-by-email) |
| `GSI2PK` / `GSI2SK` | String | GSI2 — category listings sorted by time (events-by-status, campaign reporting, session listing, reminder polling) |
| `GSI3PK` / `GSI3SK` | String | GSI3 — registration lookup by phone |

All three GSIs project `ALL` attributes (see §5 for a future cost optimization on this).

### Option A — AWS CLI

```bash
aws dynamodb create-table \
  --table-name ViirEventsPlatform \
  --region ap-south-1 \
  --billing-mode PAY_PER_REQUEST \
  --attribute-definitions \
      AttributeName=PK,AttributeType=S \
      AttributeName=SK,AttributeType=S \
      AttributeName=GSI1PK,AttributeType=S \
      AttributeName=GSI1SK,AttributeType=S \
      AttributeName=GSI2PK,AttributeType=S \
      AttributeName=GSI2SK,AttributeType=S \
      AttributeName=GSI3PK,AttributeType=S \
      AttributeName=GSI3SK,AttributeType=S \
  --key-schema \
      AttributeName=PK,KeyType=HASH \
      AttributeName=SK,KeyType=RANGE \
  --global-secondary-indexes \
      '[
        {
          "IndexName": "GSI1",
          "KeySchema": [
            {"AttributeName": "GSI1PK", "KeyType": "HASH"},
            {"AttributeName": "GSI1SK", "KeyType": "RANGE"}
          ],
          "Projection": {"ProjectionType": "ALL"}
        },
        {
          "IndexName": "GSI2",
          "KeySchema": [
            {"AttributeName": "GSI2PK", "KeyType": "HASH"},
            {"AttributeName": "GSI2SK", "KeyType": "RANGE"}
          ],
          "Projection": {"ProjectionType": "ALL"}
        },
        {
          "IndexName": "GSI3",
          "KeySchema": [
            {"AttributeName": "GSI3PK", "KeyType": "HASH"},
            {"AttributeName": "GSI3SK", "KeyType": "RANGE"}
          ],
          "Projection": {"ProjectionType": "ALL"}
        }
      ]'
```

Then enable point-in-time recovery (see §4):

```bash
aws dynamodb update-continuous-backups \
  --table-name ViirEventsPlatform \
  --region ap-south-1 \
  --point-in-time-recovery-specification PointInTimeRecoveryEnabled=true
```

Enable the TTL attribute (used by `Session` and the rate-limit counter items — see
`docs/DYNAMODB_SCHEMA.md` §8 — to self-clean expired items instead of an app-level cron job):

```bash
aws dynamodb update-time-to-live \
  --table-name ViirEventsPlatform \
  --region ap-south-1 \
  --time-to-live-specification "Enabled=true, AttributeName=ttl"
```

### Option B — AWS Console

1. DynamoDB → Tables → Create table.
2. Table name: `ViirEventsPlatform` (or your environment's variant). Partition key: `PK` (String).
   Sort key: `SK` (String).
3. Table settings: choose **Customize settings** → Capacity mode: **On-demand**.
4. Under Secondary indexes, add three Global Secondary Indexes, each with the partition/sort key
   pairs and `ALL` projection listed in the table above (`GSI1`/`GSI1PK`/`GSI1SK`, `GSI2`, `GSI3`).
5. Create the table, then: Backups tab → Turn on **Point-in-time recovery**. Additional settings
   tab → Time to Live (TTL) → enable with attribute name `ttl`.

## 3. Authenticating the deployed app

`lib/db/client.ts` builds its DynamoDB client from the AWS SDK's default behavior: if
`AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` are set, it uses them; otherwise it falls through to
the SDK's standard credential resolution. Vercel is not AWS-native compute, so there's no
automatic IAM role attached to a deployment the way there would be on Lambda/ECS — pick one of
the two options below.

### Option A — Scoped IAM user with an access key (simplest; the practical default)

1. IAM → Policies → Create policy → JSON, paste:

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Action": [
           "dynamodb:GetItem",
           "dynamodb:PutItem",
           "dynamodb:UpdateItem",
           "dynamodb:DeleteItem",
           "dynamodb:Query",
           "dynamodb:TransactWriteItems"
         ],
         "Resource": [
           "arn:aws:dynamodb:ap-south-1:<account-id>:table/ViirEventsPlatform",
           "arn:aws:dynamodb:ap-south-1:<account-id>:table/ViirEventsPlatform/index/*"
         ]
       }
     ]
   }
   ```

   Replace `<account-id>` and the table name for the environment this policy is for. Notice
   there is **no `dynamodb:Scan`** — every access pattern in this app is a `Query`, `GetItem`, or
   a keyed write (`docs/DYNAMODB_SCHEMA.md` §4). If a deployed role/user is ever asked to grant
   `Scan`, that's a signal something regressed from the intended design, not a normal requirement.
   Name it e.g. `ViirEventsPlatform-app-policy`.

2. IAM → Users → Create user (e.g. `viir-events-platform-prod`), no console access needed —
   this is a programmatic-only identity. Attach the policy from step 1.
3. Security credentials tab → Create access key → "Application running outside AWS" use case.
4. Put the resulting key pair into Vercel as `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY`, scoped
   to the matching Vercel environment (Production keys → Production env vars only; a separate
   user/key pair for staging).
5. Create a **second** user + key pair, scoped to the staging table, for the staging
   environment — never reuse the production key pair for staging.

Trade-off, stated plainly: this is a long-lived static credential sitting in Vercel's encrypted
environment variable store. It's the practical, widely-used approach for a non-AWS-native host,
and is safe as long as the policy stays scoped to exactly this table (step 1) and the key is
rotated if ever suspected of leaking. It is a deliberately narrower blast radius than an
account-wide credential — losing this key exposes only this one table's rows, not the AWS
account.

### Option B — Vercel AWS OIDC federation (no static keys, more setup)

If your Vercel plan supports OIDC federation to AWS (Vercel issues a short-lived identity token
per invocation that AWS IAM can trust directly, via `sts:AssumeRoleWithWebIdentity`), this
removes the static-key trade-off in Option A entirely:

1. In AWS IAM, create an OIDC identity provider trusting Vercel's OIDC issuer for this project
   (see Vercel's own "Secure Backend Access to AWS" documentation for the exact issuer URL and
   audience value for your account, since these are Vercel-account-specific).
2. Create an IAM role with a trust policy restricted to this project's Vercel OIDC subject claim,
   and attach the same least-privilege policy from Option A step 1.
3. Configure the integration in Vercel's project settings; no `AWS_ACCESS_KEY_ID`/
   `AWS_SECRET_ACCESS_KEY` are set at all — the AWS SDK's default credential provider chain picks
   up the federated role automatically at runtime.

Use Option B if your team already has this configured or has the Vercel plan tier to set it up;
otherwise Option A is the correct pragmatic choice — don't block launch on setting up federation.

### Local development

Neither option applies locally. Point `DYNAMODB_ENDPOINT` at DynamoDB Local and use dummy
credentials (`AWS_ACCESS_KEY_ID=local` / `AWS_SECRET_ACCESS_KEY=local`) — see `.env.example` and
`docs/HANDOVER.md` §4. These must never be set in a deployed environment.

## 4. Backup recommendations

- **Point-in-time recovery (PITR)** — enabled in §2 above. Continuous, automatic, 35-day
  retention, zero application changes, restore to any point in that window. This is the primary
  safety net against an accidental bad write (a bug, a mistaken bulk operation, human error in
  the admin UI) — treat it as mandatory on every environment that holds real data, not just
  production.
- **On-demand backups** — before a major change (a schema-affecting migration, a large manual
  data operation), take an explicit on-demand backup in addition to PITR: DynamoDB console →
  table → Backups → Create on-demand backup. These are retained indefinitely until deleted, so
  prune old ones periodically once no longer needed.
- **Restoring:** a PITR or on-demand restore always creates a **new** table — there is no
  in-place restore. Recovering from a bad deploy that wrote bad data means restoring to a new
  table, verifying it, then repointing `DYNAMODB_TABLE_NAME` at it and redeploying. See
  `docs/RUNBOOK.md` for the operational procedure.
- There is no cross-region replication configured or recommended at this traffic scale — revisit
  only if multi-region availability becomes a real business requirement.

## 5. Cost optimization

- **On-demand (`PAY_PER_REQUEST`) billing** is the right mode at this stage: traffic is
  ad-spend-driven and bursty (a Meta Ads campaign going live can spike registrations quickly),
  which on-demand absorbs automatically with no capacity planning. Provisioned capacity with
  autoscaling only becomes worth revisiting once traffic is steady and predictable enough to
  forecast a baseline — premature provisioning would mean paying for idle capacity between
  campaigns.
- **TTL-based cleanup** (§2) means expired `Session` and rate-limit-counter items are deleted by
  DynamoDB automatically at no additional cost or code — no cron/cleanup job to run or pay for.
- **GSI projections** are all `ALL` for simplicity today. Once real item sizes and query
  patterns are known in production, tightening any GSI to `INCLUDE` (only the attributes that
  specific index's queries actually read) is a pure storage-cost optimization with no
  application-code change — revisit if the DynamoDB bill's storage line item becomes significant,
  not before (`docs/DYNAMODB_SCHEMA.md` §6).
- **No `Scan` anywhere** (§3) already avoids the single most common source of DynamoDB cost
  surprises — a scan's cost scales with total table size, not result size, and this app never
  issues one.
- **Budget alert:** set an AWS Budgets alert on the account (or just this table's estimated
  charges) at a threshold you'd want to know about — a runaway registration-abuse pattern that
  got past rate limiting would show up here before it shows up anywhere else.
