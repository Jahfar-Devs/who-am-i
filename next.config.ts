import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {
  /* config options here */
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

// Makes the D1 and R2 bindings from wrangler.jsonc available to `next dev`.
// Started once here, then awaited by the config so the first requests cannot
// arrive before the bindings exist.
const cloudflareReady = initOpenNextCloudflareForDev();

export default async function config(): Promise<NextConfig> {
  await cloudflareReady;
  return nextConfig;
}
