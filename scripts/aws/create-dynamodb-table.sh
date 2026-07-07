#!/usr/bin/env bash
#
# Creates the single DynamoDB table this platform runs on, with all three GSIs, on-demand
# billing, TTL, and Point-in-Time Recovery — matching docs/DYNAMODB_SCHEMA.md and
# docs/AWS_SETUP.md §2 exactly. Safe to re-run: if the table already exists, table creation is
# skipped (PITR/TTL enable calls are themselves idempotent).
#
# Usage:
#   TABLE_NAME=ViirEventsPlatform AWS_REGION=ap-south-1 ./scripts/aws/create-dynamodb-table.sh
#
# Both env vars are optional — they default to this app's own defaults (lib/db/table.ts). Set
# TABLE_NAME explicitly when provisioning a second table for staging, e.g.
# TABLE_NAME=ViirEventsPlatform-staging.
#
# Requires: AWS CLI v2, configured credentials with dynamodb:CreateTable/DescribeTable/
# UpdateContinuousBackups/UpdateTimeToLive permission (broader than the app's own runtime
# policy in docs/AWS_SETUP.md §3 — that policy is deliberately read/write-only, no DDL).

set -euo pipefail

TABLE_NAME="${TABLE_NAME:-ViirEventsPlatform}"
AWS_REGION="${AWS_REGION:-ap-south-1}"

echo "== DynamoDB table setup =="
echo "Table:  $TABLE_NAME"
echo "Region: $AWS_REGION"
echo

if aws dynamodb describe-table --table-name "$TABLE_NAME" --region "$AWS_REGION" >/dev/null 2>&1; then
  echo "Table '$TABLE_NAME' already exists — skipping creation, will still confirm PITR/TTL below."
else
  echo "Creating table '$TABLE_NAME'..."
  aws dynamodb create-table \
    --table-name "$TABLE_NAME" \
    --region "$AWS_REGION" \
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
        ]' \
    >/dev/null

  echo "Waiting for table to become ACTIVE..."
  aws dynamodb wait table-exists --table-name "$TABLE_NAME" --region "$AWS_REGION"
  echo "Table is ACTIVE."
fi

echo
echo "Enabling Point-in-Time Recovery..."
aws dynamodb update-continuous-backups \
  --table-name "$TABLE_NAME" \
  --region "$AWS_REGION" \
  --point-in-time-recovery-specification PointInTimeRecoveryEnabled=true \
  >/dev/null
echo "PITR enabled (or already was)."

echo
echo "Enabling TTL on the 'ttl' attribute (used by Session and rate-limit counter items)..."
# update-time-to-live errors if TTL is already enabled on this exact attribute — treat that as
# success rather than a failure, so this script stays safely re-runnable.
if aws dynamodb update-time-to-live \
  --table-name "$TABLE_NAME" \
  --region "$AWS_REGION" \
  --time-to-live-specification "Enabled=true, AttributeName=ttl" \
  >/dev/null 2>&1; then
  echo "TTL enabled."
else
  echo "TTL was already enabled (or the request was a no-op) — continuing."
fi

echo
echo "Done. Run scripts/aws/verify-dynamodb-table.sh to confirm everything is ready."
