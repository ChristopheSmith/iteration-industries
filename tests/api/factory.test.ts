import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as start } from "../../src/app/api/factory/start/route";
import { POST as approve } from "../../src/app/api/factory/approve/route";
import { POST as stop } from "../../src/app/api/factory/stop/route";
import { GET as token } from "../../src/app/api/factory/token/route";

const { send, getToken } = vi.hoisted(() => ({
    send: vi.fn(async (_event: unknown) => ({ ids: ["test"] })),
    getToken: vi.fn(async (_client: unknown, _options: unknown) => ({ key: "test-token" }))
}));

vi.mock("../../src/inngest/client", () => ({ inngest: { send } }));
vi.mock("inngest/react", () => ({ getClientSubscriptionToken: getToken }));

const sessionId = "12345678-1234-4abc-8abc-123456789abc";
function post(body: unknown) {
    return new Request("http://localhost/api/factory/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
    });
}

describe("Local factory HTTP controls", () => {
    beforeEach(() => {
        vi.stubEnv("NODE_ENV", "development");
        vi.clearAllMocks();
    });
    afterEach(() => vi.unstubAllEnvs());

    it("reuses a stable event ID and session ID for duplicate start requests", async () => {
        expect((await start(post({ sessionId }))).status).toBe(202);
        expect((await start(post({ sessionId }))).status).toBe(202);
        expect(send.mock.calls.map(([event]) => event)).toEqual([
            { id: `factory-start-${sessionId}`, name: "factory/start", data: { sessionId } },
            { id: `factory-start-${sessionId}`, name: "factory/start", data: { sessionId } }
        ]);
    });

    it.each([true, false])("sends session-scoped authorization %s", async approved => {
        expect((await approve(post({ sessionId, approved }))).status).toBe(202);
        expect(send).toHaveBeenCalledExactlyOnceWith({ name: "factory/approved", data: { sessionId, approved } });
    });

    it("sends a session-scoped stop event", async () => {
        expect((await stop(post({ sessionId }))).status).toBe(202);
        expect(send).toHaveBeenCalledExactlyOnceWith({ name: "factory/stop", data: { sessionId } });
    });
    it("uses a distinct event for the explicitly authorized bounded continuation", async () => {
        expect((await approve(post({ sessionId, approved: true, intent: "continue", count: 9999 }))).status).toBe(202);
        expect(send).toHaveBeenCalledExactlyOnceWith({ name: "factory/continue", data: { sessionId, approved: true } });
    });
    it.each([{ approved: false, intent: "continue" }, { approved: true, intent: "anything" }])("rejects malformed continuation %j", async fields => {
        expect((await approve(post({ sessionId, ...fields }))).status).toBe(400);
        expect(send).not.toHaveBeenCalled();
    });

    it.each([{}, null, { sessionId: "invalid" }])("blocks invalid start body %j", async body => {
        expect((await start(post(body))).status).toBe(400);
        expect(send).not.toHaveBeenCalled();
    });

    it("blocks nonboolean approval", async () => {
        expect((await approve(post({ sessionId, approved: "true" }))).status).toBe(400);
        expect(send).not.toHaveBeenCalled();
    });

    it("blocks requests without JSON Content-Type", async () => {
        expect((await start(new Request("http://localhost", { method: "POST" }))).status).toBe(415);
        expect(send).not.toHaveBeenCalled();
    });

    it("issues a token for only the requested session's status channel", async () => {
        const response = await token(new Request(`http://localhost/api/factory/token?sessionId=${sessionId}`));
        expect(response.status).toBe(200);
        expect(response.headers.get("Cache-Control")).toBe("no-store");
        expect(await response.json()).toEqual({ key: "test-token" });
        expect(getToken).toHaveBeenCalledWith(expect.anything(), {
            channel: expect.objectContaining({ name: `factory:${sessionId}` }),
            topics: ["status"]
        });
    });

    it("issues a separate, session-scoped radio token", async () => {
        const response = await token(new Request(`http://localhost/api/factory/token?sessionId=${sessionId}&stream=activity`));
        expect(response.status).toBe(200);
        expect(getToken).toHaveBeenCalledWith(expect.anything(), {
            channel: expect.objectContaining({ name: `factory-activity:${sessionId}` }),
            topics: ["activity"]
        });
    });

    it("rejects an arbitrary stream before creating a token", async () => {
        expect((await token(new Request(`http://localhost/api/factory/token?sessionId=${sessionId}&stream=arbitrary`))).status).toBe(400);
        expect(getToken).not.toHaveBeenCalled();
    });

    it("rejects invalid subscription IDs", async () => {
        expect((await token(new Request("http://localhost/api/factory/token?sessionId=no"))).status).toBe(400);
        expect(getToken).not.toHaveBeenCalled();
    });

    it("does not expose unauthenticated controls in production", async () => {
        vi.stubEnv("NODE_ENV", "production");
        for (const route of [start, approve, stop]) {
            expect((await route(post({ sessionId, approved: true }))).status).toBe(403);
        }
        expect((await approve(post({ sessionId, approved: true, intent: "continue" }))).status).toBe(403);
        expect((await token(new Request(`http://localhost/api/factory/token?sessionId=${sessionId}`))).status).toBe(403);
        expect(send).not.toHaveBeenCalled();
        expect(getToken).not.toHaveBeenCalled();
    });
});
