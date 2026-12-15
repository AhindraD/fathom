import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";
const file = ".env.local";
const text = readFileSync(file,"utf8");
const env = parseEnv(text);
if (env.DATABASE_URL || env.FATHOM_DB_PASSWORD) {
  console.log("Existing database settings preserved.");
} else {
  const password = randomBytes(32).toString("hex");
  const clean = text.replace(/^(DATABASE_URL|FATHOM_DB_PASSWORD)=[ \t]*\r?$/gm,"");
  writeFileSync(file, clean.trimEnd()+"\nFATHOM_DB_PASSWORD="+password+"\nDATABASE_URL=postgresql://fathom:"+password+"@127.0.0.1:5432/fathom\n");
}
