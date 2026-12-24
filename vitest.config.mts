import { defineConfig, configDefaults } from "vitest/config";

export default defineConfig({
    test: {
        // Existing engine/API tests use real Node globals. Only DOM test files
        // opt into jsdom with a @vitest-environment comment.
        environment: "node",
        exclude: [...configDefaults.exclude, "tests/e2e/**"]
    }
});
