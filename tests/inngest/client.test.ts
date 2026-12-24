import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const environment = {
    NODE_ENV: "production",
    INNGEST_DEV: undefined,
    INNGEST_EVENT_KEY: undefined,
    INNGEST_SIGNING_KEY: undefined,
    FACTORY_INNGEST_EVENT_KEY: undefined,
    FACTORY_INNGEST_SIGNING_KEY: undefined
};
beforeEach(() => {
    vi.resetModules();
    for (const [name, value] of Object.entries(environment)) vi.stubEnv(name, value);
});
afterEach(() => vi.unstubAllEnvs());

describe("Inngest credentials", () => {
    it("explicit custom credentials override integration-managed variables", async () => {
        vi.stubEnv("INNGEST_SIGNING_KEY", "signkey-prod-integration");
        vi.stubEnv("INNGEST_EVENT_KEY", "integration-event");
        vi.stubEnv("FACTORY_INNGEST_SIGNING_KEY", "signkey-prod-manual");
        vi.stubEnv("FACTORY_INNGEST_EVENT_KEY", "manual-event");
        const { inngest } = await import("../../src/inngest/client");
        expect(inngest.signingKey).toBe("signkey-prod-manual");
        expect(inngest.eventKey).toBe("manual-event");
        expect(inngest.mode).toBe("cloud");
    });
    it("falls back to standard variables if custom ones are absent", async () => {
        vi.stubEnv("INNGEST_SIGNING_KEY", "signkey-prod-standard");
        vi.stubEnv("INNGEST_EVENT_KEY", "standard-event");
        const { inngest } = await import("../../src/inngest/client");
        expect(inngest.signingKey).toBe("signkey-prod-standard");
        expect(inngest.eventKey).toBe("standard-event");
    });
    it("supports local development without production credentials", async () => {
        vi.stubEnv("NODE_ENV", "development");
        vi.stubEnv("INNGEST_DEV", "1");
        const { inngest } = await import("../../src/inngest/client");
        expect(inngest.mode).toBe("dev");
        expect(inngest.signingKey).toBeUndefined();
        expect(inngest.eventKey).toBeUndefined();
    });
});
