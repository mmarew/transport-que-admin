#!/usr/bin/env node
/**
 * Fails if deploy/nginx.conf drifts from src/constants/csp.ts, or if the
 * JSON-LD sha256 in script-src no longer matches index.html.
 *
 * Run: npm run check:csp
 */

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const cspSource = readFileSync(resolve(root, "src/constants/csp.ts"), "utf8");

const directiveListMatch = cspSource.match(
  /CSP_DIRECTIVES: readonly string\[\] = \[([\s\S]*?)\]/,
);
if (!directiveListMatch) {
  console.error("FAIL: could not find CSP_DIRECTIVES in src/constants/csp.ts");
  process.exit(1);
}

const directives = [
  ...directiveListMatch[1].matchAll(/^\s*"([^"]*)"\s*,?\s*$/gm),
].map((m) => m[1].trim());
if (directives.length === 0) {
  console.error("FAIL: CSP_DIRECTIVES parsed as empty — quoting style changed?");
  process.exit(1);
}

const expectedHeader = `${directives.join("; ")}; frame-ancestors 'none'`;
const nginxSource = readFileSync(resolve(root, "deploy/nginx.conf"), "utf8");
const headerMatch = nginxSource.match(
  /add_header\s+Content-Security-Policy\s+"([^"]+)"\s+always;/,
);
if (!headerMatch) {
  console.error(
    "FAIL: no add_header Content-Security-Policy directive in deploy/nginx.conf",
  );
  process.exit(1);
}

const actualHeader = headerMatch[1];
if (actualHeader !== expectedHeader) {
  const a = actualHeader.split("; ").map((s) => s.trim());
  const b = expectedHeader.split("; ").map((s) => s.trim());
  console.error("FAIL: deploy/nginx.conf CSP has drifted from src/constants/csp.ts\n");
  if (a.filter((d) => !b.includes(d)).length) {
    console.error(`  only in nginx.conf : ${a.filter((d) => !b.includes(d)).join("; ")}`);
  }
  if (b.filter((d) => !a.includes(d)).length) {
    console.error(`  only in csp.ts     : ${b.filter((d) => !a.includes(d)).join("; ")}`);
  }
  process.exit(1);
}

// The inline JSON-LD block in index.html needs an explicit hash in script-src.
const html = readFileSync(resolve(root, "index.html"), "utf8");
const jsonLd = html.match(
  /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
);
if (!jsonLd) {
  console.error("FAIL: no inline JSON-LD block found in index.html");
  process.exit(1);
}
const expectedHash = `sha256-${createHash("sha256")
  .update(jsonLd[1])
  .digest("base64")}`;
if (!directives.some((d) => d.includes(expectedHash))) {
  console.error(
    `FAIL: script-src is missing the hash for index.html JSON-LD (${expectedHash})`,
  );
  console.error("Update src/constants/csp.ts and deploy/nginx.conf together.");
  process.exit(1);
}

// The SPA is an authenticated admin console: keep crawler directives noindex.
const robotsMeta = html.match(
  /<meta\s+name="robots"\s+content="([^"]+)"/i,
);
if (
  !robotsMeta ||
  !/noindex/i.test(robotsMeta[1]) ||
  !/nofollow/i.test(robotsMeta[1])
) {
  console.error("FAIL: index.html must set robots to noindex, nofollow");
  process.exit(1);
}

console.log("OK: csp.ts, index.html JSON-LD hash/robots and deploy/nginx.conf agree");
