// @ts-check
import { defineConfig, envField } from "astro/config";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import vercel from "@astrojs/vercel";
import tailwindcss from "@tailwindcss/vite";

// Content pages are pre-rendered (static HTML). Only /api/* and /staff run on the server,
// because they hold the website backend's secret or check a staff session.
export default defineConfig({
  site: process.env.PUBLIC_SITE_URL || "https://www.floatopia-wave.online",
  output: "static",
  devToolbar: { enabled: false },
  adapter: vercel(),
  integrations: [react(), sitemap({ filter: (page) => !page.includes("/api/") && !page.includes("/staff") })],
  vite: { plugins: [tailwindcss()] },
  env: {
    schema: {
      // Server-only secrets. Never prefixed with PUBLIC_, never sent to the browser.
      APPS_SCRIPT_URL: envField.string({ context: "server", access: "secret", optional: true }),
      APPS_SCRIPT_SECRET: envField.string({ context: "server", access: "secret", optional: true }),
      // "mock": fake availability and fake references, no backend calls (local work, tests).
      // "dryrun": real backend, real availability and validation, but the script saves nothing,
      //           uploads nothing and sends no notifications.
      // "live": real bookings. Defaults to mock so nobody books by accident.
      // Signs the staff dashboard's session cookie. Long random string (32+ characters).
      STAFF_SESSION_SECRET: envField.string({ context: "server", access: "secret", optional: true }),
      BOOKING_MODE: envField.enum({ context: "server", access: "secret", values: ["mock", "dryrun", "live"], default: "mock" }),
      // Optional analytics IDs (modules stay off when empty).
      PUBLIC_GA_MEASUREMENT_ID: envField.string({ context: "client", access: "public", optional: true }),
      PUBLIC_META_PIXEL_ID: envField.string({ context: "client", access: "public", optional: true }),
    },
  },
});
