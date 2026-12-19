#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { transpileClientSource } = require("./client-typescript.cjs");

const WEB_ROOT = path.join(__dirname, "..");
const SOURCE_ROOT = path.join(WEB_ROOT, "src", "client");
const OUTPUT_ROOT = path.join(WEB_ROOT, "public", "js");

function findTypeScriptFiles(directory, prefix = "") {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const relative = path.join(prefix, entry.name);
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) return findTypeScriptFiles(absolute, relative);
    // Declaration files contribute types only and must never be emitted as browser scripts.
    return entry.isFile() && entry.name.endsWith(".ts") && !entry.name.endsWith(".d.ts") ? [relative] : [];
  });
}

if (!fs.existsSync(SOURCE_ROOT)) {
  console.log("No TypeScript client files yet.");
  process.exit(0);
}

const sources = findTypeScriptFiles(SOURCE_ROOT);
for (const relativeSource of sources) {
  const sourcePath = path.join(SOURCE_ROOT, relativeSource);
  const relativeOutput = relativeSource.replace(/\.ts$/, ".js");
  const outputPath = path.join(OUTPUT_ROOT, relativeOutput);
  const output = transpileClientSource(fs.readFileSync(sourcePath, "utf8"), sourcePath);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, output);
  console.log(`✓ ${path.relative(WEB_ROOT, sourcePath)} → ${path.relative(WEB_ROOT, outputPath)}`);
}
