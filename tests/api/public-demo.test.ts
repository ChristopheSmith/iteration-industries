import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as start } from "../../src/app/api/factory/start/route";
import { POST as approve } from "../../src/app/api/factory/approve/route";
import { POST as stop } from "../../src/app/api/factory/stop/route";
import { GET as token } from "../../src/app/api/factory/token/route";
import { ADMISSION_SCRIPT, issueCapability, verifyCapability } from "../../src/server/public-demo";

const { send, getToken } = vi.hoisted(() => ({
    send: vi.fn(async (_event: unknown) => ({ ids: ["test"] })),
    getToken: vi.fn(async (_client: unknown, _options: unknown) => ({ key: "test-token" }))
}));
vi.mock("../../src/inngest/client", () => ({ inngest: { send } }));
vi.mock("inngest/react", () => ({ getClientSubscriptionToken: getToken }));

const secret = "test-only-long-random-secret-1234567890";
const session = "12345678-1234-4abc-8abc-123456789abc";
const other = "12345678-1234-4abc-8abc-123456789abd";
const redis = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ result: 1 }));
const bearer = () => `Bearer ${issueCapability(session, secret)}`;

function post(body: object, authorization?: string) {
    return new Request("https://example.test/api/factory/start", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(authorization ? { Authorization: authorization } : {}) },
        body: JSON.stringify(body)
    });
}

function subscribe(id: string, authorization?: string, stream = "status") {
    return new Request(`https://example.test/api/factory/token?sessionId=${id}&stream=${stream}`, {
        headers: authorization ? { Authorization: authorization } : {}
    });
}

describe("Signed session capability", () => {
    const now = 1_800_000_000_000;
    const capability = issueCapability(session, secret, now);
    it("accepts the matching session before expiry", () => {
        expect(verifyCapability(`Bearer ${capability}`, session, secret, now)).toBe(true);
    });
    it("rejects another session, a changed signature, and an expired capability", () => {
        expect(verifyCapability(`Bearer ${capability}`, other, secret, now)).toBe(false);
        expect(verifyCapability(`Bearer ${capability.slice(0, -1)}!`, session, secret, now)).toBe(false);
        expect(verifyCapability(`Bearer ${capability}`, session, secret, now + 901000)).toBe(false);
    });
});

describe("Production admission routes", () => {
    beforeEach(() => {
        const settings = {
            NODE_ENV: "production",
            FACTORY_PUBLIC_DEMO: "true",
            FACTORY_SESSION_SECRET: secret,
            UPSTASH_REDIS_REST_URL: "https://redis.example.test",
            UPSTASH_REDIS_REST_TOKEN: "test-only",
            INNGEST_EVENT_KEY: "test-event",
            INNGEST_SIGNING_KEY: "test-sign",
            INNGEST_DEV: "",
            FACTORY_INNGEST_EVENT_KEY: "",
            FACTORY_INNGEST_SIGNING_KEY: "",
            FACTORY_MAX_ADMISSIONS: "150",
            FACTORY_MAX_STARTS: "50",
            FACTORY_STARTS_PER_MINUTE: "2"
        };
        for (const [name, value] of Object.entries(settings)) vi.stubEnv(name, value);
        vi.clearAllMocks();
        redis.mockImplementation(async () => Response.json({ result: 1 }));
        vi.stubGlobal("fetch", redis);
    });
    afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

    it("fails closed when public mode is disabled", async () => {
        vi.stubEnv("FACTORY_PUBLIC_DEMO", "false");
        expect((await start(post({ sessionId: session }, bearer()))).status).toBe(403);
        expect(redis).not.toHaveBeenCalled();
        expect(send).not.toHaveBeenCalled();
    });

    it.each(["FACTORY_SESSION_SECRET", "UPSTASH_REDIS_REST_URL", "INNGEST_SIGNING_KEY", "INNGEST_EVENT_KEY"])(
        "fails closed when %s is missing", async variable => {
            vi.stubEnv(variable, "");
            expect((await start(post({ sessionId: session }, bearer()))).status).toBe(503);
            expect(redis).not.toHaveBeenCalled();
            expect(send).not.toHaveBeenCalled();
        }
    );

    it("authorizes production actions using only explicit custom Inngest credentials", async () => {
        vi.stubEnv("INNGEST_SIGNING_KEY", "");
        vi.stubEnv("INNGEST_EVENT_KEY", "");
        vi.stubEnv("FACTORY_INNGEST_SIGNING_KEY", "test-custom-sign");
        vi.stubEnv("FACTORY_INNGEST_EVENT_KEY", "test-custom-event");
        expect((await token(subscribe(session, bearer()))).status).toBe(200);
        expect((await start(post({ sessionId: session }, bearer()))).status).toBe(202);
        expect(getToken).toHaveBeenCalledTimes(1);
        expect(send).toHaveBeenCalledTimes(1);
    });

    it("rejects Inngest development mode in production", async () => {
        vi.stubEnv("INNGEST_DEV", "1");
        expect((await token(subscribe(session, bearer()))).status).toBe(503);
        expect(getToken).not.toHaveBeenCalled();
    });

    it("rejects unauthenticated and cross-session calls before Redis", async () => {
        expect((await start(post({ sessionId: session }))).status).toBe(401);
        expect((await approve(post({ sessionId: other, approved: true }, bearer()))).status).toBe(401);
        expect((await stop(post({ sessionId: other }, bearer()))).status).toBe(401);
        expect((await token(subscribe(other, bearer()))).status).toBe(401);
        expect(redis).not.toHaveBeenCalled();
        expect(send).not.toHaveBeenCalled();
        expect(getToken).not.toHaveBeenCalled();
    });

    it("rejects oversized control bodies before contacting Redis", async () => {
        const request = post({ sessionId: session, padding: "x".repeat(1100) }, bearer());
        expect((await start(request)).status).toBe(413);
        expect(redis).not.toHaveBeenCalled();
        expect(send).not.toHaveBeenCalled();
    });

    it("reserves a token against persistent quotas and scopes it to one channel", async () => {
        expect((await token(subscribe(session, bearer()))).status).toBe(200);
        const command = JSON.parse(redis.mock.calls[0][1].body as string);
        expect(command.slice(0, 6)).toEqual([
            "EVAL", ADMISSION_SCRIPT, 4,
            `iteration-industries:public:v1:session:${session}`,
            "iteration-industries:public:v1:admissions",
            "iteration-industries:public:v1:starts"
        ]);
        expect(command.slice(7)).toEqual(["token", 150, 50, 2, 960, 8]);
        expect(getToken).toHaveBeenCalledWith(expect.anything(), {
            channel: expect.objectContaining({ name: `factory:${session}` }),
            topics: ["status"]
        });
    });

    it("applies the same capability check and token quota to activity", async () => {
        expect((await token(subscribe(other, bearer(), "activity"))).status).toBe(401);
        expect((await token(subscribe(session, undefined, "activity"))).status).toBe(401);
        expect(redis).not.toHaveBeenCalled();
        expect((await token(subscribe(session, bearer(), "activity"))).status).toBe(200);
        expect(getToken).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
            channel: expect.objectContaining({ name: `factory-activity:${session}` }),
            topics: ["activity"]
        });
        const command = JSON.parse(redis.mock.calls[0][1].body as string);
        expect(command.slice(7)).toEqual(["token", 150, 50, 2, 960, 8]);
        redis.mockResolvedValueOnce(Response.json({ result: -2 }));
        expect((await token(subscribe(session, bearer(), "activity"))).status).toBe(429);
        expect(getToken).toHaveBeenCalledTimes(1);
    });

    it("only sends an event after a successful quota reservation", async () => {
        expect((await start(post({ sessionId: session }, bearer()))).status).toBe(202);
        expect(redis.mock.invocationCallOrder[0]).toBeLessThan(send.mock.invocationCallOrder[0]);
        expect(send).toHaveBeenCalledExactlyOnceWith({
            id: `factory-start-${session}`, name: "factory/start", data: { sessionId: session }
        });
    });

    it.each([
        { decision: 0, status: 429 },
        { decision: -1, status: 409 },
        { decision: -2, status: 429 },
        { decision: -3, status: 409 },
        { decision: -4, status: 429 }
    ])("rejects reservation outcome $decision without sending", async ({ decision, status }) => {
        redis.mockResolvedValueOnce(Response.json({ result: decision }));
        expect((await start(post({ sessionId: session }, bearer()))).status).toBe(status);
        expect(send).not.toHaveBeenCalled();
    });

    it("fails closed when Redis throws", async () => {
        redis.mockRejectedValueOnce(new Error("network"));
        expect((await start(post({ sessionId: session }, bearer()))).status).toBe(503);
        expect(send).not.toHaveBeenCalled();
    });

    it("fails closed for bad Redis responses", async () => {
        redis.mockResolvedValueOnce(Response.json({ result: "unexpected" }));
        expect((await token(subscribe(session, bearer()))).status).toBe(503);
        expect(getToken).not.toHaveBeenCalled();
    });

    it("authorizes the owner's approval and stop when admitted", async () => {
        expect((await approve(post({ sessionId: session, approved: true }, bearer()))).status).toBe(202);
        expect((await stop(post({ sessionId: session }, bearer()))).status).toBe(202);
        expect(send.mock.calls.map(([event]) => event)).toEqual([
            { name: "factory/approved", data: { sessionId: session, approved: true } },
            { name: "factory/stop", data: { sessionId: session } }
        ]);
    });
});
