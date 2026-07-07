import { getServerEnv } from "@/config/env";

/** Falls back to this name when `DYNAMODB_TABLE_NAME` isn't set (local dev convenience). */
export const DEFAULT_TABLE_NAME = "ViirEventsPlatform";

export const DEFAULT_REGION = "ap-south-1";

export function getTableName(): string {
  const env = getServerEnv();
  return env.DYNAMODB_TABLE_NAME || DEFAULT_TABLE_NAME;
}
