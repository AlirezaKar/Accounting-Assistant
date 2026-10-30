import { defineConfig } from "@neon/config/v1";

// Neon policy for the Feedback inbox (`ios-webapp/api/*`).
//
// Services: **postgres only.** The app is local-first: no Neon Auth (there are no
// accounts), no Object Storage (backups stay on the device), no Functions (the
// handlers ship with the Vercel deployment), no AI Gateway, no Realtime.
//
// `neon deploy` applies this to the linked branch and `neon env pull` writes the
// connection strings into .env.local:
//   DATABASE_URL           pooled  → used by the api/ handlers (pg Pool)
//   DATABASE_URL_UNPOOLED  direct  → used by `npm run db:migrate` only
export default defineConfig({
  auth: false,
  // Branch policy: per-branch tuning
  branch: (branch) => {
    if (branch.isDefault) {
      // Default branch (production): project defaults, no expiry.
      return {};
    }
    if (!branch.exists) {
      // New non-default branches (feature work, previews) auto-expire.
      // Run `neon checkout <name>` to create a new branch with these settings.
      return { ttl: "7d" };
    }
    // Existing branch: no changes
    return {};
  }
});
