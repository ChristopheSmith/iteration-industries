import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const secret = "0123456789abcdef".repeat(4);
const url = "https://factory.example.test/api/inngest";
const cloudFetch = vi.fn(async () => { throw new Error("Regression tests must not contact the cloud."); });
function signed(method: "GET" | "PUT", key = secret) {
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const body = method === "PUT" ? JSON.stringify({ url }) : "";
    const signature = createHmac("sha256", key).update(body + timestamp).digest("hex");
    return new NextRequest(url, {
        method,
        body: method === "PUT" ? body : undefined,
        headers: {
            "content-type": "application/json",
            "x-inngest-signature": `t=${timestamp}&s=${signature}`,
            ...(method === "PUT" ? { "x-inngest-sync-kind": "in_band" } : {})
        }
    });
}
beforeEach(() => {
    vi.resetModules();
    const env = {
        NODE_ENV: "production",
        INNGEST_DEV: undefined,
        INNGEST_SIGNING_KEY: "signkey-prod-" + "a".repeat(64),
        INNGEST_SIGNING_KEY_FALLBACK: undefined,
        INNGEST_EVENT_KEY: "stale-event",
        FACTORY_INNGEST_SIGNING_KEY: "signkey-prod-" + secret,
        FACTORY_INNGEST_EVENT_KEY: "test-event",
        INNGEST_ALLOW_IN_BAND_SYNC: "true",
        INNGEST_ENABLE_UNAUTHED_SYNC: undefined
    };
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
    cloudFetch.mockClear();
    vi.stubGlobal("fetch", cloudFetch);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("Production Inngest serve route (real SDK, no cloud)", () => {
    it("authenticates the explicit signing key and advertises eleven functions", async () => {
        const { GET } = await import("../../src/app/api/inngest/route");
        const result = await GET(signed("GET"), undefined);
        expect(result.status).toBe(200);
        expect(await result.json()).toMatchObject({
            app_id: "iteration-industries", function_count: 11,
            mode: "cloud", has_event_key: true, authentication_succeeded: true
        });
        expect(cloudFetch).not.toHaveBeenCalled();
    });
    it("rejects missing and incorrect signatures, including the stale integration key", async () => {
        const { GET } = await import("../../src/app/api/inngest/route");
        for (const request of [new NextRequest(url), signed("GET", "wrong"), signed("GET", "a".repeat(64))]) {
            expect((await GET(request, undefined)).status).toBe(401);
        }
        expect(cloudFetch).not.toHaveBeenCalled();
    });
    it("returns the eleven named function definitions for a signed direct synchronization", async () => {
        const { PUT } = await import("../../src/app/api/inngest/route");
        const result = await PUT(signed("PUT"), undefined);
        expect(result.status).toBe(200);
        const registration = await result.json();
        expect(registration.functions.map((fn: { id: string }) => fn.id).sort()).toEqual([
            "collect-reports", "department-agent", "director-agent", "migrate-factory", "start-factory",
            "commissioning", "commissioning-debounce", "commissioning-throttle", "commissioning-queue",
            "commissioning-safety", "commissioning-safety-outcome"
        ].map(id => `iteration-industries-${id}`).sort());
        expect(cloudFetch).not.toHaveBeenCalled();
    });
    it("rejects an incorrectly signed direct sync without contacting cloud", async () => {
        const { PUT } = await import("../../src/app/api/inngest/route");
        expect((await PUT(signed("PUT", "wrong"), undefined)).status).toBe(401);
        expect(cloudFetch).not.toHaveBeenCalled();
    });
});
