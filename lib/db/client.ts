import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { NodeHttpHandler } from "@smithy/node-http-handler";
import { getServerEnv } from "@/config/env";
import { DEFAULT_REGION } from "./table";

const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_TIMEOUT_MS = 3000;

let cachedClient: DynamoDBDocumentClient | null = null;

function buildClient(): DynamoDBDocumentClient {
  const env = getServerEnv();

  const timeoutMs = env.DYNAMODB_TIMEOUT_MS ? Number(env.DYNAMODB_TIMEOUT_MS) : DEFAULT_TIMEOUT_MS;
  const maxAttempts = env.DYNAMODB_MAX_RETRIES ? Number(env.DYNAMODB_MAX_RETRIES) : DEFAULT_MAX_RETRIES;

  const base = new DynamoDBClient({
    region: env.AWS_REGION || DEFAULT_REGION,
    // Unset in production so the SDK talks to real AWS; set to something like
    // http://localhost:8000 for DynamoDB Local in development.
    endpoint: env.DYNAMODB_ENDPOINT || undefined,
    maxAttempts,
    requestHandler: new NodeHttpHandler({
      requestTimeout: timeoutMs,
      connectionTimeout: timeoutMs,
    }),
    // Only set when developing locally against DynamoDB Local, which requires dummy
    // credentials. Left undefined in production so the SDK falls back to the default IAM
    // credential provider chain (task/instance role) rather than static keys.
    credentials:
      env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY
        ? { accessKeyId: env.AWS_ACCESS_KEY_ID, secretAccessKey: env.AWS_SECRET_ACCESS_KEY }
        : undefined,
  });

  return DynamoDBDocumentClient.from(base, {
    marshallOptions: { removeUndefinedValues: true },
  });
}

/**
 * Returns a process-wide singleton DocumentClient, built once per runtime (a fresh Lambda/
 * Edge invocation gets a fresh client; within one running process it's reused rather than
 * reconnecting per call).
 */
export function getDynamoDBClient(): DynamoDBDocumentClient {
  if (!cachedClient) {
    cachedClient = buildClient();
  }
  return cachedClient;
}
