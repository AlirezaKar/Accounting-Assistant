module.exports = {
  root: true,
  env: { browser: true, es2022: true },
  parserOptions: {
    ecmaVersion: "latest",
    sourceType: "module",
    ecmaFeatures: { jsx: true },
  },
  ignorePatterns: ["dist/", "node_modules/"],
  rules: { "no-undef": "error" },
  overrides: [
    { files: ["*.config.js", "*.config.cjs", ".eslintrc.cjs"], env: { node: true } },
    { files: ["public/sw.js"], env: { serviceworker: true } },
  ],
};
