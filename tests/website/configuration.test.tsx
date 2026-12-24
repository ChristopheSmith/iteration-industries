import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Home from "../../src/app/page";
import { verifyCapability } from "../../src/server/public-demo";

const { renderConsole } = vi.hoisted(() => ({ renderConsole: vi.fn() }));
vi.mock("../../src/app/FactoryConsole", () => ({
    default: (props: { sessionId: string; capability?: string }) => {
        renderConsole(props);
        return <h1>Factory operations</h1>;
    }
}));

const secret = "test-only-factory-secret-with-at-least-32-characters";
const config: Record<string, string | undefined> = {
    NODE_ENV: "production",
    FACTORY_PUBLIC_DEMO: "true",
    FACTORY_SESSION_SECRET: secret,
    UPSTASH_REDIS_REST_URL: "https://redis.example.test",
    UPSTASH_REDIS_REST_TOKEN: "fake-redis-token",
    FACTORY_INNGEST_SIGNING_KEY: "fake-signing",
    FACTORY_INNGEST_EVENT_KEY: "fake-event",
    INNGEST_SIGNING_KEY: undefined,
    INNGEST_EVENT_KEY: undefined,
    INNGEST_DEV: undefined,
    FACTORY_MAX_ADMISSIONS: "10",
    FACTORY_MAX_STARTS: "5",
    FACTORY_STARTS_PER_MINUTE: "2"
};
function render() { return renderToStaticMarkup(<Home />); }
function expectClosed() {
    expect(render()).toContain("temporarily closed for commissioning");
    expect(renderConsole).not.toHaveBeenCalled();
}

beforeEach(() => {
    for (const [name, value] of Object.entries(config)) vi.stubEnv(name, value);
    renderConsole.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe("Production page configuration", () => {
    it("renders the console with only custom Inngest credentials and a signed session", () => {
        expect(render()).toContain("Factory operations");
        expect(renderConsole).toHaveBeenCalledTimes(1);
        const { sessionId, capability } = renderConsole.mock.calls[0][0];
        expect(verifyCapability(`Bearer ${capability}`, sessionId, secret)).toBe(true);
    });
    it("also accepts standard SDK credential names", () => {
        vi.stubEnv("FACTORY_INNGEST_SIGNING_KEY", undefined);
        vi.stubEnv("FACTORY_INNGEST_EVENT_KEY", undefined);
        vi.stubEnv("INNGEST_SIGNING_KEY", "test-sign");
        vi.stubEnv("INNGEST_EVENT_KEY", "test-event");
        expect(render()).toContain("Factory operations");
    });
    it("issues a different session and capability for each rendered visitor", () => {
        render(); render();
        const first = renderConsole.mock.calls[0][0];
        const second = renderConsole.mock.calls[1][0];
        expect(second.sessionId).not.toBe(first.sessionId);
        expect(verifyCapability(`Bearer ${first.capability}`, second.sessionId, secret)).toBe(false);
    });
    it("shows commissioning when public operation is disabled", () => {
        vi.stubEnv("FACTORY_PUBLIC_DEMO", "false");
        expectClosed();
    });
    it.each([
        "FACTORY_SESSION_SECRET", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN",
        "FACTORY_INNGEST_SIGNING_KEY", "FACTORY_INNGEST_EVENT_KEY"
    ])("shows commissioning when %s is missing", name => {
        vi.stubEnv(name, undefined);
        expectClosed();
    });
    it.each([
        ["FACTORY_SESSION_SECRET", "short"],
        ["UPSTASH_REDIS_REST_URL", "http://redis.example.test"],
        ["UPSTASH_REDIS_REST_URL", "not-a-url"],
        ["INNGEST_DEV", "1"],
        ["INNGEST_DEV", "false"],
        ["FACTORY_MAX_ADMISSIONS", "0"],
        ["FACTORY_MAX_STARTS", "not-a-number"],
        ["FACTORY_STARTS_PER_MINUTE", "61"]
    ])("fails closed on invalid %s", (name, value) => {
        vi.stubEnv(name, value);
        expectClosed();
    });
    it("preserves the local development console without configured production secrets", () => {
        for (const name of Object.keys(config)) vi.stubEnv(name, undefined);
        vi.stubEnv("NODE_ENV", "development");
        expect(render()).toContain("Factory operations");
        expect(renderConsole.mock.calls[0][0].capability).toBeUndefined();
    });
});
