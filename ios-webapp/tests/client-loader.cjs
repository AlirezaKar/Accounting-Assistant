"use strict";

const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const { transpileClientFile } = require("../scripts/client-typescript.cjs");

const WEB_ROOT = path.join(__dirname, "..");
const readText = (file) => fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");

function readClientScript(name, moduleKind = ts.ModuleKind.None) {
  const typedSource = path.join(WEB_ROOT, "src", "client", `${name}.ts`);
  if (fs.existsSync(typedSource)) return transpileClientFile(name, moduleKind);
  return readText(path.join(WEB_ROOT, "js", `${name}.js`));
}

function evaluateClientScript(window, name) {
  window.eval(readClientScript(name));
}

function evaluateAppScripts(window) {
  for (const script of window.document.querySelectorAll('script[src^="./js/"]')) {
    const name = new URL(script.src).pathname.slice('/js/'.length, -'.js'.length);
    evaluateClientScript(window, name);
  }
}

function requireClientModule(name) {
  const module = { exports: {} };
  new Function("module", "exports", readClientScript(name, ts.ModuleKind.CommonJS))(module, module.exports);
  return module.exports;
}

function readAppSource() {
  const html = fs.readFileSync(path.join(WEB_ROOT, "index.html"), "utf8");
  const names = [...html.matchAll(/<script src="\.\/js\/([^"?]+)\.js/g)].map((match) => match[1]);
  return names.map((name) => readClientScript(name)).join("\n");
}

module.exports = { readAppSource, evaluateAppScripts, evaluateClientScript, readClientScript, requireClientModule };
