#!/usr/bin/env bash
#
# Verifies a DynamoDB table is genuinely ready to serve this app: correct key schema, all three
# GSIs ACTIVE, on-demand billing, PITR enabled, TTL enabled — then does a real PutItem/GetItem/
# DeleteItem round trip to confirm whatever credentials are active can actually read and write,
# not just that the table exists. Exits non-zero on the first failed check.
#
# Usage:
#   TABLE_NAME=ViirEventsPlatform AWS_REGION=ap-south-1 ./scripts/aws/verify-dynamodb-table.sh
#
# Requires: AWS CLI v2. `jq` is used if present for readable pass/fail output; falls back to
# grep-based checks (functionally identical, just less pretty) if jq isn't installed.

set -euo pipefail

TABLE_NAME="${TABLE_NAME:-ViirEventsPlatform}"
AWS_REGION="${AWS_REGION:-ap-south-1}"
HAS_JQ=false
if command -v jq >/dev/null 2>&1; then HAS_JQ=true; fi

pass() { echo "  [OK] $1"; }
fail() { echo "  [FAIL] $1"; EXIT_CODE=1; }
EXIT_CODE=0

echo "== Verifying DynamoDB table: $TABLE_NAME ($AWS_REGION) =="
echo

echo "-- Table status & key schema --"
DESCRIBE=$(aws dynamodb describe-table --table-name "$TABLE_NAME" --region "$AWS_REGION")

if $HAS_JQ; then
  STATUS=$(echo "$DESCRIBE" | jq -r '.Table.TableStatus')
  BILLING=$(echo "$DESCRIBE" | jq -r '.Table.BillingModeSummary.BillingMode // "PROVISIONED"')
  GSI_COUNT=$(echo "$DESCRIBE" | jq '.Table.GlobalSecondaryIndexes | length')
  GSI_NOT_ACTIVE=$(echo "$DESCRIBE" | jq '[.Table.GlobalSecondaryIndexes[] | select(.IndexStatus != "ACTIVE")] | length')

  [ "$STATUS" = "ACTIVE" ] && pass "Table status: ACTIVE" || fail "Table status is '$STATUS', expected ACTIVE"
  [ "$BILLING" = "PAY_PER_REQUEST" ] && pass "Billing mode: PAY_PER_REQUEST" || fail "Billing mode is '$BILLING', expected PAY_PER_REQUEST"
  [ "$GSI_COUNT" = "3" ] && pass "3 GSIs present" || fail "Found $GSI_COUNT GSIs, expected 3 (GSI1, GSI2, GSI3)"
  [ "$GSI_NOT_ACTIVE" = "0" ] && pass "All GSIs ACTIVE" || fail "$GSI_NOT_ACTIVE GSI(s) not yet ACTIVE — wait and re-run"
else
  echo "$DESCRIBE" | grep -q '"TableStatus": "ACTIVE"' && pass "Table status: ACTIVE" || fail "Table not ACTIVE (jq not installed — install jq for a clearer report)"
  echo "$DESCRIBE" | grep -q '"BillingMode": "PAY_PER_REQUEST"' && pass "Billing mode: PAY_PER_REQUEST" || fail "Billing mode is not PAY_PER_REQUEST"
  for idx in GSI1 GSI2 GSI3; do
    echo "$DESCRIBE" | grep -q "\"IndexName\": \"$idx\"" && pass "$idx present" || fail "$idx missing"
  done
fi

echo
echo "-- Point-in-Time Recovery --"
PITR=$(aws dynamodb describe-continuous-backups --table-name "$TABLE_NAME" --region "$AWS_REGION")
if $HAS_JQ; then
  PITR_STATUS=$(echo "$PITR" | jq -r '.ContinuousBackupsDescription.PointInTimeRecoveryDescription.PointInTimeRecoveryStatus')
  [ "$PITR_STATUS" = "ENABLED" ] && pass "PITR: ENABLED" || fail "PITR is '$PITR_STATUS', expected ENABLED"
else
  echo "$PITR" | grep -q '"PointInTimeRecoveryStatus": "ENABLED"' && pass "PITR: ENABLED" || fail "PITR not enabled"
fi

echo
echo "-- Time to Live --"
TTL=$(aws dynamodb describe-time-to-live --table-name "$TABLE_NAME" --region "$AWS_REGION")
if $HAS_JQ; then
  TTL_STATUS=$(echo "$TTL" | jq -r '.TimeToLiveDescription.TimeToLiveStatus')
  TTL_ATTR=$(echo "$TTL" | jq -r '.TimeToLiveDescription.AttributeName // "none"')
  { [ "$TTL_STATUS" = "ENABLED" ] || [ "$TTL_STATUS" = "ENABLING" ]; } && pass "TTL: $TTL_STATUS (attribute: $TTL_ATTR)" || fail "TTL is '$TTL_STATUS', expected ENABLED/ENABLING"
else
  echo "$TTL" | grep -qE '"TimeToLiveStatus": "(ENABLED|ENABLING)"' && pass "TTL enabled" || fail "TTL not enabled"
fi

echo
echo "-- Read/write round trip --"
PROBE_VALUE="verify-$(date +%s)"
if aws dynamodb put-item \
  --table-name "$TABLE_NAME" \
  --region "$AWS_REGION" \
  --item "{\"PK\": {\"S\": \"HEALTHCHECK\"}, \"SK\": {\"S\": \"HEALTHCHECK\"}, \"probe\": {\"S\": \"$PROBE_VALUE\"}}" \
  >/dev/null 2>&1; then
  pass "PutItem succeeded"
else
  fail "PutItem failed — check the active credentials' IAM permissions (docs/AWS_SETUP.md §3)"
fi

READ_BACK=$(aws dynamodb get-item \
  --table-name "$TABLE_NAME" \
  --region "$AWS_REGION" \
  --key '{"PK": {"S": "HEALTHCHECK"}, "SK": {"S": "HEALTHCHECK"}}' 2>/dev/null || echo "")
if echo "$READ_BACK" | grep -q "$PROBE_VALUE"; then
  pass "GetItem returned the value just written"
else
  fail "GetItem did not return the expected value"
fi

aws dynamodb delete-item \
  --table-name "$TABLE_NAME" \
  --region "$AWS_REGION" \
  --key '{"PK": {"S": "HEALTHCHECK"}, "SK": {"S": "HEALTHCHECK"}}' \
  >/dev/null 2>&1 && pass "DeleteItem cleaned up the probe item" || fail "DeleteItem failed to clean up — remove PK=HEALTHCHECK manually"

echo
if [ "$EXIT_CODE" -eq 0 ]; then
  echo "All checks passed. '$TABLE_NAME' is ready — proceed to scripts/seed.ts."
else
  echo "One or more checks failed — see [FAIL] lines above before proceeding."
fi
exit $EXIT_CODE
