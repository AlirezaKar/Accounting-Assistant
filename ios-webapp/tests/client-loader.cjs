"use strict";

const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const { transpileClientFile } = require("../scripts/client-typescript.cjs");

const WEB_ROOT = path.join(__dirname, "..");

function readClientScript(name, moduleKind = ts.ModuleKind.None) {
  const typedSource = path.join(WEB_ROOT, "src", "client", `${name}.ts`);
  if (fs.existsSync(typedSource)) return transpileClientFile(name, moduleKind);
  return fs.readFileSync(path.join(WEB_ROOT, "js", `${name}.js`), "utf8");
}

function evaluateClientScript(window, name) {
  window.eval(readClientScript(name));
}

function requireClientModule(name) {
  const module = { exports: {} };
  new Function("module", "exports", readClientScript(name, ts.ModuleKind.CommonJS))(module, module.exports);
  return module.exports;
}

module.exports = { evaluateClientScript, readClientScript, requireClientModule };
