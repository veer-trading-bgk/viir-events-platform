/**
 * One-off password reset for an existing admin account. Unlike scripts/seed.ts, this does NOT
 * skip existing admins — it is meant for exactly that case, when the admin already exists in
 * DynamoDB and the password needs to be reset/rotated without deleting and recreating the user.
 *
 * Usage (run from the repository root):
 *
 *   SEED_ADMIN_EMAIL=admin@viirtrading.com SEED_ADMIN_PASSWORD='<a-long-random-password>' \
 *     npx tsx scripts/reset-admin-password.ts
 *
 * Environment variables:
 *   SEED_ADMIN_EMAIL     required  the existing admin's login email
 *   SEED_ADMIN_PASSWORD  required  the new password (use a long, random value — this script does
 *                                  not enforce a policy beyond a length warning)
 */

import { hashPassword } from "@/lib/auth/password";
import { getAdminUserRepository } from "@/lib/db/repositories";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing required environment variable: ${name}`);
    console.error("See this file's header comment for full usage.");
    process.exit(1);
  }
  return value;
}

async function main(): Promise<void> {
  const email = requireEnv("SEED_ADMIN_EMAIL");
  const password = requireEnv("SEED_ADMIN_PASSWORD");

  if (password.length < 12) {
    console.warn(
      "  Warning: SEED_ADMIN_PASSWORD is under 12 characters. Use a longer, " +
        "randomly generated password for a real admin account (this script does not enforce that)."
    );
  }

  const adminUserRepository = getAdminUserRepository();
  const admin = await adminUserRepository.getByEmail(email);
  if (!admin) {
    console.error(`No admin user found with email: ${email}`);
    process.exit(1);
  }

  const passwordHash = await hashPassword(password);
  await adminUserRepository.changePassword(admin.id, passwordHash);

  console.log(`Password updated successfully for ${email}`);
}

main().catch((error) => {
  console.error("\nReset script failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
