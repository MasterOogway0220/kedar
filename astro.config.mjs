// @ts-check
import { defineConfig, envField } from "astro/config";
import sitemap from "@astrojs/sitemap";
import react from "@astrojs/react";
import node from "@astrojs/node";
import vercel from "@astrojs/vercel";

export default defineConfig({
  site: "https://kedaroak.in",
  trailingSlash: "never",
  output: "static", // pages are built ahead; articles, admin and /api opt out with prerender = false
  adapter: process.env.VERCEL ? vercel() : node({ mode: "standalone" }), // Vercel sets VERCEL itself; Hostinger runs the plain Node server
  integrations: [react(), sitemap({ filter: (p) => !p.includes("/admin") })],
  // BUNDLE=1 makes a server that needs no node_modules (deploy/kedar-site.zip). sharp is only used while building.
  ...(process.env.BUNDLE
    ? { vite: { ssr: { noExternal: true, external: ["sharp"] } } }
    : {}),
  redirects: {
    "/index.html": "/",
    "/blogs.html": "/articles",
    "/galler.html": "/gallery",
    "/contact.html": "/contact",
    "/accessibility.html": "/accessibility",
    "/sitemap.html": "/sitemap",
  },
  security: {
    csp: { directives: ["default-src 'self'", "img-src 'self' data:", "font-src 'self' data:", "connect-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'"] },
  },
  env: {
    schema: {
      DB_HOST: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
      DB_PORT: envField.number({
        context: "server",
        access: "secret",
        default: 3306,
      }),
      DB_NAME: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
      DB_USER: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
      DB_PASS: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
      DB_TLS: envField.enum({
        context: "server",
        access: "secret",
        values: ["verify", "encrypt", "off"],
        default: "off",
      }),
      SETUP_CODE: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
      SMTP_HOST: envField.string({
        context: "server",
        access: "secret",
        default: "smtp.hostinger.com",
      }),
      SMTP_PORT: envField.number({
        context: "server",
        access: "secret",
        default: 465,
      }),
      SMTP_USER: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
      SMTP_PASS: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
      CONTACT_TO: envField.string({
        context: "server",
        access: "secret",
        default: "Kedaroak_13@rediffmail.com",
      }),
    },
  },
});
