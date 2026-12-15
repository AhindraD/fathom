import { spawn } from "node:child_process";
import { resolve } from "node:path";

process.loadEnvFile(resolve("../../.env.local"));
const test=new URL(process.env.DATABASE_URL);
if(test.hostname!=="127.0.0.1" || test.pathname!=="/fathom") throw Error("Expected local Docker PostgreSQL");
test.pathname="/fathom_test";
const server=spawn("pnpm",["start"],{stdio:"inherit",env:{...process.env,DATABASE_URL:test.href}});
server.on("exit",code=>process.exit(code??1));
