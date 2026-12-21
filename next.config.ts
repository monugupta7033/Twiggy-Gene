import type { NextConfig } from "next";

const config: NextConfig = {
  // pglite (local dev / tests only) ships wasm; keep it out of the bundle
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  outputFileTracingIncludes: { "/**": ["./data/**", "./lib/schema.sql"] },
};
export default config;
