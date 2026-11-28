import path from "node:path";
import { defineConfig } from "vitest/config";

// `pnpm test` runs the offline unit tests; `pnpm test:chain` (CHAIN_TESTS=1) runs only the devnet ones.
const chain = process.env.CHAIN_TESTS === "1";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname) } },
  test: chain
    ? { include: ["lib/**/*.chain.test.ts"], testTimeout: 60_000 }
    : { include: ["lib/**/*.test.ts"], exclude: ["**/node_modules/**", "**/*.chain.test.ts"] },
});
