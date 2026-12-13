#!/usr/bin/env node
// Checks every mini app in apps/ and builds the catalog in dist/:
//   dist/catalog.json            the list, as studio.mosaipy.com and the apps read it
//   dist/bundles/<sha256>.js     each mini app compiled, named by the hash of its code
//   dist/screenshots/<app>/N.png
//   dist/player.js               the live preview in the browser (tools/player)
//
// The compile follows Mosaipy's rules (server/src/compile.mjs): one file, TSX to CommonJS
// ES2016, and only the modules the tablet app provides may be required.
//
//   node tools/build.mjs            check and build
//   node tools/build.mjs --check    check only

import { fileURLToPath } from "node:url";
import { readdirSync, readFileSync, existsSync, mkdirSync, writeFileSync, copyFileSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { transform, build as esbuildBuild } from "esbuild";
import { checkCode } from "./checks.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const APPS = join(ROOT, "apps");
const DIST = join(ROOT, "dist");
const CHECK_ONLY = process.argv.includes("--check");

// Keep identical to EXTERNALS in Mosaipy (server/src/compile.mjs, tools/mosaipy.mjs).
const EXTERNALS = ["react", "react/jsx-runtime", "react-native", "mosaipy", "mosaipy/native", "expo-location", "expo-battery", "expo-device", "react-native-webview"];
const LANGS = ["en", "it", "es", "fr", "de"];
const CATEGORIES = ["clock", "weather", "shop", "office", "home", "cameras", "signage", "fun"];
const USES = ["network", "location", "camera", "microphone", "files", "storage", "messages", "sound", "bluetooth", "native", "install"];
const MAX_BUNDLE = 512 * 1024;

const errors = [];
const fail = (app, msg) => errors.push(`${app}: ${msg}`);

/** Width and height of a PNG, from its header; null if it isn't one. */
function pngSize(file) {
  const b = readFileSync(file);
  if (b.length < 24 || b.toString("hex", 0, 8) !== "89504e470d0a1a0a") return null;
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

const text = (x, field, app) => {
  if (!x || typeof x !== "object" || typeof x.en !== "string" || !x.en.trim()) return fail(app, `${field}.en is required`);
  for (const [k, v] of Object.entries(x)) {
    if (!LANGS.includes(k)) fail(app, `${field}: unknown language "${k}"`);
    else if (typeof v !== "string" || v.length > 300) fail(app, `${field}.${k}: a string of at most 300 characters`);
  }
};

const catalog = [];
const out = [];
for (const app of readdirSync(APPS).sort()) {
  const dir = join(APPS, app);
  if (!statSync(dir).isDirectory()) continue;
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(app)) { fail(app, "the folder name must be lowercase letters, digits and dashes"); continue; }
  const before = errors.length;

  let meta;
  try { meta = JSON.parse(readFileSync(join(dir, "studio.json"), "utf8")); } catch (e) { fail(app, `studio.json: ${e.message}`); continue; }
  text(meta.name, "name", app);
  text(meta.description, "description", app);
  if (meta.settings !== undefined) text(meta.settings, "settings", app);
  if (!CATEGORIES.includes(meta.category)) fail(app, `category must be one of ${CATEGORIES.join(", ")}`);
  if (!meta.author || typeof meta.author.name !== "string" || !meta.author.name.trim()) fail(app, "author.name is required");
  if (!Number.isInteger(meta.version) || meta.version < 1) fail(app, "version: a whole number from 1");
  if (!Array.isArray(meta.uses) || meta.uses.some((u) => !USES.includes(u))) fail(app, `uses: a list from ${USES.join(", ")}`);

  const shotsDir = join(dir, "screenshots");
  const shots = existsSync(shotsDir) ? readdirSync(shotsDir).filter((f) => f.endsWith(".png")).sort() : [];
  if (!shots.length) fail(app, "at least one screenshot in screenshots/ (PNG)");
  for (const s of shots) {
    const size = pngSize(join(shotsDir, s));
    if (!size) fail(app, `screenshots/${s} is not a PNG`);
    else if (size.width < size.height || size.width < 800) fail(app, `screenshots/${s} must be landscape and at least 800 wide (is ${size.width} × ${size.height})`);
  }

  const src = existsSync(join(dir, "index.tsx")) ? readFileSync(join(dir, "index.tsx"), "utf8") : null;
  if (!src) { fail(app, "index.tsx is missing"); continue; }
  let code;
  try {
    code = (await transform(src, { loader: "tsx", format: "cjs", platform: "neutral", target: "es2016", jsx: "automatic", minify: true, sourcefile: `${app}/index.tsx`, logLevel: "silent" })).code;
  } catch (e) {
    fail(app, `compile: ${(e.errors || []).slice(0, 3).map((x) => x.text).join("; ") || e.message}`);
    continue;
  }
  for (const problem of checkCode(src, code, meta.uses)) fail(app, problem);
  for (const m of code.matchAll(/\brequire\(\s*(["'`])([^"'`]*)\1\s*\)/g)) {
    if (!EXTERNALS.includes(m[2])) fail(app, `imports "${m[2]}": only ${EXTERNALS.join(", ")} (one file, no local imports)`);
  }
  if (/\brequire\(\s*[^"'`\s)]/.test(code) || /\bimport\(/.test(code)) fail(app, "computed require() or import() are not allowed");
  if (!/module\.exports|exports\.default|__export\(/.test(code)) fail(app, "it must have an export default component");
  if (Buffer.byteLength(code) > MAX_BUNDLE) fail(app, `compiled it is ${(Buffer.byteLength(code) / 1024).toFixed(0)} KB, the limit is ${MAX_BUNDLE / 1024} KB`);
  if (errors.length > before) continue;

  const hash = createHash("sha256").update(code).digest("hex");
  catalog.push({
    id: app, name: meta.name, description: meta.description, settings: meta.settings || null,
    category: meta.category, author: meta.author, version: meta.version, uses: meta.uses,
    hash, size: Buffer.byteLength(code), screenshots: shots.map((s, i) => `screenshots/${app}/${i + 1}.png`),
  });
  out.push({ app, code, hash, shots });
}

if (errors.length) {
  for (const e of errors) console.error(`✗ ${e}`);
  console.error(`\n${errors.length} problem${errors.length === 1 ? "" : "s"}`);
  process.exit(1);
}
console.log(`✓ ${catalog.length} mini apps checked`);
if (CHECK_ONLY) process.exit(0);

rmSync(DIST, { recursive: true, force: true });
mkdirSync(join(DIST, "bundles"), { recursive: true });
for (const o of out) {
  writeFileSync(join(DIST, "bundles", `${o.hash}.js`), o.code);
  mkdirSync(join(DIST, "screenshots", o.app), { recursive: true });
  o.shots.forEach((s, i) => copyFileSync(join(APPS, o.app, "screenshots", s), join(DIST, "screenshots", o.app, `${i + 1}.png`)));
}
writeFileSync(join(DIST, "catalog.json"), JSON.stringify({ version: 1, built: new Date().toISOString(), apps: catalog }, null, 2));
// The live preview: React, react-native-web and an imitation of "mosaipy", in one file.
await esbuildBuild({
  entryPoints: [join(ROOT, "tools", "player", "player.tsx")],
  bundle: true, minify: true, format: "iife", target: "es2019", outfile: join(DIST, "player.js"),
  alias: { "react-native": "react-native-web" },
  // react-native-web's Animated reads `global`, which a browser doesn't have.
  define: { "process.env.NODE_ENV": '"production"', __DEV__: "false", global: "globalThis" },
  logLevel: "warning", legalComments: "none",
});
console.log(`✓ dist/ built: catalog.json, ${out.length} bundles, player.js`);
