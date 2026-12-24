import { defineConfig } from "@playwright/test";

// Dedicated localhost services, never your deployed site. Avoid reusing a
// running server that may be configured with cloud credentials.
const site = "http://127.0.0.1:3100";
const inngest = "http://127.0.0.1:8388";
const isolatedEnvironment = {
    INNGEST_DEV: "1",
    INNGEST_BASE_URL: inngest,
    INNGEST_API_BASE_URL: inngest,
    INNGEST_EVENT_API_BASE_URL: inngest,
    INNGEST_SERVE_ORIGIN: site,
    INNGEST_ENV: "",
    INNGEST_SIGNING_KEY: "",
    INNGEST_SIGNING_KEY_FALLBACK: "",
    INNGEST_EVENT_KEY: "",
    FACTORY_INNGEST_SIGNING_KEY: "",
    FACTORY_INNGEST_EVENT_KEY: "",
    FACTORY_PUBLIC_DEMO: "false"
};

export default defineConfig({
    testDir: "./tests/e2e",
    fullyParallel: false,
    workers: 1,
    retries: 0, // A failed workflow should not silently consume another session.
    timeout: 120_000,
    expect: { timeout: 15_000 },
    use: {
        baseURL: site,
        browserName: "chromium",
        viewport: { width: 1280, height: 900 },
        trace: "retain-on-failure",
        launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
            ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
            : undefined
    },
    webServer: [
        {
            command: "npm run dev -- --hostname 127.0.0.1 --port 3100",
            url: site,
            env: isolatedEnvironment,
            reuseExistingServer: false,
            timeout: 60_000,
            stdout: "pipe",
            stderr: "pipe"
        },
        {
            command: `npx --yes inngest-cli@1.59.0 dev --host 127.0.0.1 --port 8388 --connect-gateway-port 8389 --connect-gateway-grpc-port 51052 --connect-executor-grpc-port 51053 --no-discovery -u ${site}/api/inngest`,
            url: inngest,
            reuseExistingServer: false,
            timeout: 120_000,
            stdout: "pipe",
            stderr: "pipe"
        }
    ]
});
