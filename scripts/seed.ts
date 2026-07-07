/**
 * One-off bootstrap seed script for a freshly created (empty) DynamoDB table. NOT part of the
 * running app — nothing under app/ or lib/ imports this file. Creates exactly what
 * docs/RUNBOOK.md §3 and docs/LAUNCH_CHECKLIST.md Stage 2 describe doing by hand:
 *
 *   1. The default SiteSettings row (idempotent — reuses the app's own ensureDefaultSiteSettings)
 *   2. One super_admin account
 *   3. One sample, published Event (Draft -> Publish, exactly like the admin UI would do it)
 *
 * Every step checks for an existing record first, so re-running this script against a table
 * that's already been seeded is safe — it reports what already exists and moves on.
 *
 * Usage (run from the repository root, after scripts/aws/create-dynamodb-table.sh has been run
 * and verified):
 *
 *   SEED_ADMIN_EMAIL=admin@viirtrading.com SEED_ADMIN_PASSWORD='<a-long-random-password>' \
 *     npx tsx scripts/seed.ts
 *
 * This script authenticates to DynamoDB exactly the way the app itself does (lib/db/client.ts)
 * — set DYNAMODB_TABLE_NAME/AWS_REGION, and either real AWS credentials (local IAM user/OIDC)
 * or DYNAMODB_ENDPOINT for DynamoDB Local, via your shell environment or a .env.local loaded
 * beforehand. See .env.example.
 *
 * Environment variables:
 *   SEED_ADMIN_EMAIL     required  the first super_admin's login email
 *   SEED_ADMIN_PASSWORD  required  the first super_admin's password (use a long, random value —
 *                                  this script does not enforce a policy beyond a length warning)
 *   SEED_ADMIN_NAME      optional  defaults to "Super Admin"
 *   SEED_EVENT_TITLE     optional  defaults to a generic sample-webinar title
 *   SEED_EVENT_STARTS_AT optional  ISO 8601 datetime; defaults to 14 days from now
 */

import { hashPassword } from "@/lib/auth/password";
import { getAdminUserRepository, getEventRepository, ensureDefaultSiteSettings } from "@/lib/db/repositories";
import { getEventService } from "@/lib/services";
import { USER_ROLES } from "@/constants/roles";
import { EVENT_TYPES } from "@/constants/event";
import { slugify } from "@/lib/slug";
import type { CreateEventInput } from "@/lib/validation";
import type { AdminUser } from "@/types";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing required environment variable: ${name}`);
    console.error("See this file's header comment for full usage.");
    process.exit(1);
  }
  return value;
}

async function seedSiteSettings(): Promise<void> {
  const settings = await ensureDefaultSiteSettings();
  console.log(`  Site settings ready: "${settings.siteName}" (id: ${settings.id})`);
}

async function seedAdmin(): Promise<AdminUser> {
  const email = requireEnv("SEED_ADMIN_EMAIL");
  const password = requireEnv("SEED_ADMIN_PASSWORD");
  const name = process.env.SEED_ADMIN_NAME ?? "Super Admin";

  if (password.length < 12) {
    console.warn("  Warning: SEED_ADMIN_PASSWORD is under 12 characters. Use a longer, " +
      "randomly generated password for a real admin account (this script does not enforce that).");
  }

  const adminUserRepository = getAdminUserRepository();
  const existing = await adminUserRepository.getByEmail(email);
  if (existing) {
    console.log(`  Admin already exists: ${existing.email} (id: ${existing.id}, role: ${existing.role}) — skipping.`);
    return existing;
  }

  const passwordHash = await hashPassword(password);
  const admin = await adminUserRepository.create(
    { name, email, role: USER_ROLES.SUPER_ADMIN, status: "active", lastLoginAt: null },
    passwordHash
  );
  console.log(`  Created super_admin: ${admin.email} (id: ${admin.id})`);
  return admin;
}

async function seedSampleEvent(createdByAdminId: string): Promise<void> {
  const title = process.env.SEED_EVENT_TITLE ?? "Sample Webinar — Getting Started with Viir Trading";
  const expectedSlug = slugify(title);

  const eventRepository = getEventRepository();
  const existing = await eventRepository.getBySlug(expectedSlug);
  if (existing) {
    console.log(
      `  Sample event already exists: ${existing.slug} (id: ${existing.id}, status: ${existing.status}) — skipping.`
    );
    return;
  }

  const startsAt =
    process.env.SEED_EVENT_STARTS_AT ?? new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();

  const input: CreateEventInput = {
    title,
    eventTypeKey: EVENT_TYPES.WEBINAR,
    shortDescription: "A sample event created by scripts/seed.ts to verify the platform end-to-end.",
    startsAt,
    timezone: "Asia/Kolkata",
    isFree: true,
  };

  const eventService = getEventService();
  const created = await eventService.createEvent(input, createdByAdminId);
  const published = await eventService.updateEvent(created.id, { status: "published" });

  console.log(`  Created and published sample event: ${published.slug} (id: ${published.id})`);
  console.log(`  No Venue/Speaker attached — add one via /admin/events/${published.id} if needed.`);
}

async function main(): Promise<void> {
  console.log("Seeding Viir Trading Events Platform\n");

  console.log("1/3 — Site Settings");
  await seedSiteSettings();

  console.log("\n2/3 — Super admin");
  const admin = await seedAdmin();

  console.log("\n3/3 — Sample event");
  await seedSampleEvent(admin.id);

  console.log("\nDone. Log in at /admin/login with the seeded admin's email/password.");
}

main().catch((error) => {
  console.error("\nSeed script failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
