import { defineConfig } from "vitest/config";

// Alleen de tests van dit project. Skills in .claude/skills/ brengen eigen tests mee
// (archify heeft er 84) en die horen niet bij `npm test`.
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
  },
});
