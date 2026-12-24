import { describe, expect, it, vi, beforeEach } from "vitest";
import {
    commissionFactory, commissioningDebounce, commissioningQueue,
    commissioningThrottle, commissioningSafety, commissioningSafetyOutcome
} from "../../src/inngest/functions/commissioning";
import type { FactoryActivity } from "../../src/inngest/factory-progress";

const { send } = vi.hoisted(() => ({ send: vi.fn(async (_event: unknown) => ({ ids: ["test"] })) }));
vi.mock("../../src/inngest/client", () => ({
    inngest: { createFunction: (config: unknown, handler: unknown) => ({ config, handler }), send }
}));

const sessionId = "test-session";
type Event = { name?: string; data: Record<string, unknown> };
function steps() {
    return {
        run: vi.fn(async <T>(_id: string, operation: () => T): Promise<T> => operation()),
        sendEvent: vi.fn(async (_id: string, _events: unknown) => ({ ids: ["test"] })),
        sleep: vi.fn(async (_id: string, _duration: string) => undefined),
        realtime: { publish: vi.fn(async (_id: string, _topic: unknown, _data: FactoryActivity) => undefined) }
    };
}
type Handler = { config: Record<string, unknown>; handler: (context: {
    event: Event; step: ReturnType<typeof steps>; runId: string
}) => Promise<unknown> };
const capture = (fn: unknown) => fn as Handler;
const execute = (fn: unknown, event: Event, step = steps()) => capture(fn).handler({ event, step, runId: "sample-run" });
beforeEach(() => send.mockClear());

describe("Commissioning workflow contracts", () => {
    it("registers independent keyed scheduler constraints and the safety cancellation expression", () => {
        expect(capture(commissioningDebounce).config.debounce).toEqual({ key: "event.data.sessionId", period: "3s" });
        expect(capture(commissioningThrottle).config.throttle).toEqual({ key: "event.data.sessionId", period: "5s", limit: 1, burst: 1 });
        expect(capture(commissioningQueue).config).toMatchObject({
            concurrency: { key: "event.data.sessionId", limit: 1 },
            priority: { run: "event.data.job == 'urgent' ? 120 : 0" }
        });
        expect(capture(commissioningSafety).config).toMatchObject({
            retries: 0,
            cancelOn: [{ event: "factory/commissioning.cancel", if: "async.data.sessionId == event.data.sessionId && event.data.mode == 'cancel'" }]
        });
    });
    it("sends two initial jobs, one simultaneous batch of four throttle pings, and three distinct debounce pulses", async () => {
        const step = steps();
        await execute(commissionFactory, { data: { sessionId } }, step);
        const dispatched = step.sendEvent.mock.calls[0][1] as { id: string; name: string; data: Record<string, unknown> }[];
        expect(dispatched).toHaveLength(2);
        const throttle = send.mock.calls[0][0] as typeof dispatched;
        expect(throttle).toHaveLength(4);
        expect(throttle.map(e => e.data.job)).toEqual([1, 2, 3, 4]);
        expect(throttle.every(e => e.name === "factory/commissioning.throttle")).toBe(true);
        expect(new Set(throttle.map(e => e.data.submittedAt)).size).toBe(1);
        const pulses = send.mock.calls.slice(1).map(([event]) => event) as typeof dispatched;
        expect(pulses).toHaveLength(3);
        expect(pulses.map(e => e.data.pulse)).toEqual([1, 2, 3]);
        expect(new Set([...dispatched, ...throttle, ...pulses].map(e => e.id)).size).toBe(9);
        expect([...dispatched, ...throttle, ...pulses].every(e => e.name.startsWith("factory/commissioning.") && e.data.sessionId === sessionId)).toBe(true);
        expect(step.sleep).toHaveBeenCalledExactlyOnceWith("debounce-observation-window", "8s");
        expect(step.realtime.publish.mock.calls.map(([, , data]) => data.commissioning?.kind))
            .toEqual(["started", "throttle-dispatched", "debounce-dispatched", "debounce-closed"]);
        expect(step.realtime.publish.mock.calls[1][2].commissioning).toMatchObject({
            submittedAt: throttle[0].data.submittedAt, acceptedAt: expect.any(Number), jobs: [1, 2, 3, 4]
        });
    });
    it("links each actual throttle start to the dispatched batch", async () => {
        const step = steps();
        const submittedAt = Date.now() - 6000;
        await execute(commissioningThrottle, { data: { sessionId, job: 3, submittedAt } }, step);
        expect(step.realtime.publish.mock.calls[0][2].commissioning).toMatchObject({
            kind: "throttle-start", submittedAt, job: 3, startedAt: expect.any(Number), runId: "sample-run"
        });
    });
    it("a rehearsal requests its own cancellation after sleep, but cannot certify cancellation itself", async () => {
        const step = steps();
        await execute(commissioningSafety, { data: { sessionId, mode: "cancel" } }, step);
        expect(step.sleep.mock.calls).toEqual([["rehearsal-installation", "1s"], ["would-install-next-part", "5s"]]);
        expect(step.sendEvent.mock.calls[0][1]).toMatchObject({ name: "factory/commissioning.cancel", data: { sessionId } });
        // Fake step runner cannot really cancel. Therefore continuation is a MISS.
        expect(step.realtime.publish.mock.calls[0][2].commissioning?.kind).toBe("cancel-missed");
    });
    it.each([
        { name: "inngest/function.cancelled", mode: "cancel", kind: "cancelled", message: "function cancelled" }
    ])("uses matching terminal system event $name on activity only", async ({ name, mode, kind, message }) => {
        const step = steps();
        await execute(commissioningSafetyOutcome, { name, data: {
            function_id: "iteration-industries-commissioning-safety", run_id: "original-run",
            event: { data: { sessionId, mode } }, error: { message }
        } }, step);
        expect(step.realtime.publish).toHaveBeenCalledExactlyOnceWith(expect.any(String),
            expect.objectContaining({ channel: `factory-activity:${sessionId}`, topic: "activity" }),
            expect.objectContaining({ commissioning: { kind, runId: "original-run" } }));
    });
    it.each([
        { fn: "iteration-industries-migrate-factory", message: "COMMISSIONING_FAIL_FAST" },
        { fn: "iteration-industries-commissioning-safety", message: "Network unavailable" }
    ])("ignores unrelated function or ordinary failure ($fn)", async ({ fn, message }) => {
        const step = steps();
        await execute(commissioningSafetyOutcome, { name: "inngest/function.failed", data: {
            function_id: fn, run_id: "run", event: { data: { sessionId, mode: "fail" } }, error: { message }
        } }, step);
        expect(step.realtime.publish).not.toHaveBeenCalled();
    });
});
