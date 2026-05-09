/**
 * CommonJS register hook for `node --test` runs.
 *
 *   1. Registers Sucrase so .ts files transpile on require.
 *   2. Installs a `@/...` -> repo-root path alias resolver, mirroring
 *      tsconfig "paths" and the smoke-e2e.ts shim.
 *
 * Use:
 *   node -r ./scripts/test-register.cjs --test lib/agents/__tests__/*.ts
 */
require("sucrase/register");

const path = require("node:path");
const Module = require("node:module");

const REPO_ROOT = path.resolve(__dirname, "..");
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function patched(request, parent, ...rest) {
  if (typeof request === "string" && request.startsWith("@/")) {
    const resolved = path.join(REPO_ROOT, request.slice(2));
    return originalResolve.call(this, resolved, parent, ...rest);
  }
  return originalResolve.call(this, request, parent, ...rest);
};
