import type { NextConfig } from "next";
import { readFileSync } from "node:fs";
import path from "node:path";

const isStaticExport = process.env.STATIC_EXPORT === "true";
// Set by docker/Dockerfile only: a build by hand keeps working with `next start`, which refuses a standalone build.
const isStandalone = process.env.KILN_STANDALONE === "true";
// Set by scripts/build-desktop.mjs: the desktop package, a standalone build in its own folder that lets the
// chat, the setup and the MCP bridge run (only when its launcher binds the server to this computer; lib/kilnLocalApp.ts).
const isDesktop = process.env.KILN_DESKTOP_BUILD === "true";
const buildCpus = Math.max(0, Math.floor(Number(process.env.KILN_BUILD_CPUS)) || 0);
// Set by whoever runs `npm run typecheck` (tsc, incremental, about 5 s) beside or before the build: the release script
// and the CI. `next build` then leaves out its own check of the types, the largest step of the static export
// (26 of 55 s, 06.11.2026). Left unset - a build by hand, the deploy scripts - it checks them as before.
const typesCheckedElsewhere = process.env.KILN_TYPES_CHECKED === "1";
const extraAllowedDevOrigins = (process.env.KILN_ALLOWED_DEV_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const occtRuntimeVersion: string = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "node_modules", "occt-wasm", "package.json"), "utf8"),
).version;
// The cut of the Japanese typeface scripts/build-japanese-typeface.mjs staged (the folder under
// public/fonts/japanese/); empty before it has run, and the text then finds no Japanese letters.
let japaneseFontVersion = "";
try {
  japaneseFontVersion = readFileSync(path.resolve(process.cwd(), "apps", "web", "public", "fonts", "japanese", "version.txt"), "utf8").trim();
} catch {
  // not built yet
}
// The app's own version, so files with a fixed name (the Graphite stylesheet)
// can carry it and a browser cache cannot hand out last release's copy.
const appVersion: string = JSON.parse(readFileSync(path.resolve(process.cwd(), "package.json"), "utf8")).version;

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.resolve(process.cwd()),
  devIndicators: false,
  // Keep the live development compiler isolated from `next build`. Sharing
  // `.next` lets a production verification build invalidate chunks used by a
  // running dev server, which also breaks API routes such as project snapshots.
  distDir: isStaticExport ? ".next-export" : isDesktop ? ".next-desktop" : process.env.NODE_ENV === "development" ? ".next-dev" : ".next",
  allowedDevOrigins: ["localhost", "127.0.0.1", ...extraAllowedDevOrigins],
  env: {
    NEXT_PUBLIC_STATIC_EXPORT: isStaticExport ? "true" : "false",
    NEXT_PUBLIC_KILN_DESKTOP: isDesktop ? "true" : "false",
    NEXT_PUBLIC_OCCT_RUNTIME_VERSION: occtRuntimeVersion,
    NEXT_PUBLIC_JAPANESE_FONT_VERSION: japaneseFontVersion,
    NEXT_PUBLIC_APP_VERSION: appVersion,
    // Page and CAD workers compare it (lib/buildStamp.ts); the export script sets one per build.
    NEXT_PUBLIC_BUILD_ID: process.env.KILN_BUILD_ID || appVersion,
  },
  images: {
    unoptimized: true
  },
  // Don't name the framework in every response (no need to tell a scanner which exploits to try).
  poweredByHeader: false,
  // Security headers for the server builds (a static export has no server to send them; its host sets its own).
  // Kiln's own pages may frame each other (previews), no other site may frame Kiln (clickjacking a local app
  // that can change AI settings); browsers must not guess file types; links out don't carry Kiln's address.
  ...(isStaticExport
    ? {}
    : {
        async headers() {
          return [
            {
              source: "/:path*",
              headers: [
                { key: "X-Frame-Options", value: "SAMEORIGIN" },
                { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
                { key: "X-Content-Type-Options", value: "nosniff" },
                { key: "Referrer-Policy", value: "no-referrer" },
              ],
            },
          ];
        },
      }),
  ...(typesCheckedElsewhere ? { typescript: { ignoreBuildErrors: true } } : {}),
  // Next.js 16 builds with Turbopack by default and refuses a `webpack` hook
  // without a `turbopack` entry. The empty entry accepts Turbopack's defaults
  // there; Next.js 15 ignores it for webpack builds (#217).
  turbopack: {},
  webpack: (config, { dev }) => {
    // The webpack cache on disk grew to gigabytes over many builds; entries nobody used for three
    // days can go (the default is two months). Production builds write it uncompressed by default
    // (Next leaves that to its own hosting), which was about three times the size.
    if (config.cache && typeof config.cache === "object") {
      config.cache.maxAge = 3 * 24 * 60 * 60 * 1000;
      if (!dev) config.cache.compression = "gzip";
    }
    return config;
  },
  ...(isStaticExport
    ? {
        output: "export" as const,
        trailingSlash: true,
      }
    : isStandalone || isDesktop
      ? { output: "standalone" as const }
      : {}),
  // How many workers the build may start; the release script leaves two threads free with it, so the machine
  // stays usable while it builds. Left out, Next takes all cores but one.
  ...(buildCpus ? { experimental: { cpus: buildCpus } } : {}),
};

export default nextConfig;
