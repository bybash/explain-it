import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    // Vitest gives a poll one second, which the browser tests can miss on CI's Intel Mac.
    // A poll still ends as soon as it matches, so only a failing one takes longer.
    expect: { poll: { timeout: 10_000 } },
  },
});
