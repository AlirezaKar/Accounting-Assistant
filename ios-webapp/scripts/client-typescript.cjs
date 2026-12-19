"use strict";

const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const WEB_ROOT = path.join(__dirname, "..");
const CLIENT_SOURCE_ROOT = path.join(WEB_ROOT, "src", "client");

function transpileClientSource(source, fileName, moduleKind = ts.ModuleKind.None) {
  const result = ts.transpileModule(source, {
    compilerOptions: {
      module: moduleKind,
      target: ts.ScriptTarget.ES2022,
      strict: true
    },
    fileName,
    reportDiagnostics: true
  });
  const errors = (result.diagnostics || []).filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error);
  if (errors.length) {
    const message = errors.map((diagnostic) => ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n")).join("\n");
    throw new Error(`Could not transpile ${fileName}:\n${message}`);
  }
  return result.outputText;
}

function transpileClientFile(name, moduleKind = ts.ModuleKind.None) {
  const fileName = path.join(CLIENT_SOURCE_ROOT, `${name}.ts`);
  if (!fs.existsSync(fileName)) throw new Error(`TypeScript client source not found: ${name}`);
  return transpileClientSource(fs.readFileSync(fileName, "utf8"), fileName, moduleKind);
}

module.exports = { CLIENT_SOURCE_ROOT, transpileClientFile, transpileClientSource };
