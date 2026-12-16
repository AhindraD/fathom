// Release secret review. Prints counts and file paths only, never a secret value.
//   node scripts/release-scan.mjs            scan the browser bundle (apps/web/.next/static) and the tracked files
//   node scripts/release-scan.mjs --history  also scan every commit
// Exit 0 when nothing is found, 1 when something is, 2 when the build is missing.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const withHistory = process.argv.includes("--history");
const SECRET_NAME = /(KEY|TOKEN|SECRET|PASSWORD|PRIVATE|DATABASE_URL|RPC_URL)/;

function envValues() {
  const file = join(root, ".env.local");
  if (!existsSync(file)) return [];
  const values = new Map();
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (!match || !SECRET_NAME.test(match[1])) continue;
    const value = match[2].replace(/^["']|["']$/g, "");
    if (value.length >= 8) values.set(match[1], value);
  }
  return [...values];
}

const PATTERNS = [
  ["google api key shape", /AIza[0-9A-Za-z_-]{35}/],
  ["private key block", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["database url with password", /postgres(?:ql)?:\/\/[^:\s/]+:[^@\s${}%"'+]{6,}@/],
  ["api key in a url", /[?&](?:api[-_]?key|x-cg-[a-z-]+-api-key)=[A-Za-z0-9_-]{8,}/i],
  ["vapid private key assignment", /VAPID_PRIVATE_KEY\s*[=:]\s*["']?[A-Za-z0-9_-]{20,}/],
];
// Modules that must stay on the server. A client chunk that contains one has pulled server code into the browser.
const SERVER_ONLY = ["web-push", "drizzle-orm", "postgres.js", "node:child_process"];

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

const results = [];
const record = (check, found, detail = "") => results.push({ check, found, detail });
const values = envValues();

const staticDir = join(root, "apps/web/.next/static");
if (!existsSync(staticDir)) {
  console.error("No production build. Run pnpm build first.");
  process.exit(2);
}
const chunks = walk(staticDir).filter((f) => /\.(js|css|html|json|map|txt)$/.test(f));
let bytes = 0;
const hits = { values: new Set(), patterns: new Set(), server: new Set(), maps: 0 };
for (const file of chunks) {
  const text = readFileSync(file, "utf8");
  bytes += text.length;
  if (file.endsWith(".map")) hits.maps += 1;
  for (const [name, value] of values) if (text.includes(value)) hits.values.add(`${name} in ${relative(root, file)}`);
  for (const [name, pattern] of PATTERNS) if (pattern.test(text)) hits.patterns.add(`${name} in ${relative(root, file)}`);
  for (const mod of SERVER_ONLY) if (text.includes(`"${mod}"`) || text.includes(`'${mod}'`) || text.includes(`/${mod}/`)) hits.server.add(`${mod} in ${relative(root, file)}`);
}
record(`browser bundle: ${chunks.length} files, ${(bytes / 1024 / 1024).toFixed(1)} MiB scanned`, 0);
record("configured secret values present in the bundle", hits.values.size, [...hits.values].join("; "));
record("credential-shaped strings in the bundle", hits.patterns.size, [...hits.patterns].join("; "));
record("server-only modules in the bundle", hits.server.size, [...hits.server].join("; "));
record("source maps published with the bundle", hits.maps);

const publicNames = readdirSyncSafe(join(root, ".env.local"));
function readdirSyncSafe(file) {
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8").split("\n").map((l) => /^(NEXT_PUBLIC_[A-Z0-9_]*)=/.exec(l)?.[1]).filter(Boolean);
}
record("NEXT_PUBLIC_ variables defined (each is shipped to browsers)", publicNames.length, publicNames.join(", "));

const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: root }).toString().split("\0").filter(Boolean);
record("tracked env files other than .env.example", tracked.filter((f) => /(^|\/)\.env/.test(f) && !f.endsWith(".env.example")).length, tracked.filter((f) => /(^|\/)\.env/.test(f) && !f.endsWith(".env.example")).join(", "));
const valueFile = mkdtempSync(join(tmpdir(), "fathom-scan-")) + "/values";
try {
  writeFileSync(valueFile, values.map(([, v]) => v).join("\n") + "\n", { mode: 0o600 });
  const grep = (revisions) => {
    if (values.length === 0) return [];
    const out = spawnSync("git", ["grep", "-I", "-l", "-F", "-f", valueFile, ...revisions], { cwd: root, maxBuffer: 64 * 1024 * 1024 });
    return out.stdout.toString().split("\n").filter(Boolean);
  };
  const current = grep([]);
  record("configured secret values in tracked files", current.length, current.join(", "));
  const patternHits = tracked.filter((f) => {
    if (!statSync(join(root, f)).isFile() || /\.(png|webp|jpg|ico|woff2?)$/.test(f)) return false;
    const text = readFileSync(join(root, f), "utf8");
    return PATTERNS.some(([, p]) => p.test(text));
  });
  record("credential-shaped strings in tracked files", patternHits.length, patternHits.join(", "));
  if (withHistory) {
    const revisions = execFileSync("git", ["rev-list", "--all"], { cwd: root }).toString().split("\n").filter(Boolean);
    const found = new Set();
    for (let i = 0; i < revisions.length; i += 50) {
      for (const line of grep(revisions.slice(i, i + 50))) found.add(line.replace(/^[a-f0-9]{40}:/, ""));
    }
    record(`configured secret values in history (${revisions.length} commits)`, found.size, [...found].join(", "));
  }
} finally {
  rmSync(join(valueFile, ".."), { recursive: true, force: true });
}

let failed = 0;
for (const r of results) {
  const bad = r.found > 0 && !r.check.startsWith("browser bundle");
  if (bad) failed += 1;
  console.log(`${bad ? "FAIL" : "PASS"}  ${r.check}${r.check.startsWith("browser bundle") ? "" : `: ${r.found}`}${r.detail && bad ? `  [${r.detail}]` : ""}`);
}
console.log(`\nChecked ${values.length} configured secret value(s) by name only. ${failed === 0 ? "Nothing found." : `${failed} check(s) failed.`}`);
process.exit(failed === 0 ? 0 : 1);
