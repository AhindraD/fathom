import { defineConfig } from "drizzle-kit";
import { resolve } from "node:path";
if (!process.env.DATABASE_URL) process.loadEnvFile(resolve("../../.env.local"));
export default defineConfig({
  schema:"./schema.ts", out:"./drizzle", dialect:"postgresql",
  dbCredentials:{url:process.env.DATABASE_URL!},
});
