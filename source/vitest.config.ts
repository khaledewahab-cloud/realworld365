import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  resolve: { alias: {
    "@rw365/shared": path.resolve("packages/shared/src/index.ts"),
    "@rw365/sim-core": path.resolve("packages/sim-core/src/index.ts") } },
  test: { include: ["packages/*/test/**/*.test.ts", "server/**/*.test.ts"] }
});
