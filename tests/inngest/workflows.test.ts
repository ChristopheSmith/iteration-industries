// Execute the actual handlers with fake durable steps. These are workflow
// contract tests, not a simulator of the Inngest scheduler.
import { describe, expect, it, vi } from "vitest";
import { NonRetriableError } from "inngest";
import { startFactory } from "../../src/inngest/functions/start";
import { departmentAgent } from "../../src/inngest/functions/department";
import { collectReports } from "../../src/inngest/functions/collect";
import { directorAgent } from "../../src/inngest/functions/director";
import { migrateFactory } from "../../src/inngest/functions/migration";
import { initializeFactory, type FactoryState, type ModuleKind } from "../../src/factory";
import { readMemory, writeMemory } from "../../src/modules/ram";
import { mockDepartmentAgent, mockDirectorAgent } from "../../src/agents/mock";
import type { DepartmentReport, MigrationPlan } from "../../src/agents/types";
import type { FactoryActivity, FactoryProgress } from "../../src/inngest/factory-progress";

vi.mock("../../src/inngest/client", () => ({
    inngest: {
        createFunction: (config: unknown, handler: unknown) => ({ config, handler })
    }
}));

const sessionId = "test-session";
const roles: ModuleKind[] = ["CPU", "RAM", "BUS"];
const reports = roles.map(mockDepartmentAgent);

type Input = {
    sessionId: string;
    state?: FactoryState;
    role?: ModuleKind;
    report?: DepartmentReport;
    reports?: DepartmentReport[];
    attempt?: number;
};
type Handler = {
    config: Record<string, unknown>;
    handler: (context: {
        event?: { data: Input };
        events?: { data: Input }[];
        step: ReturnType<typeof fakeSteps>;
    }) => Promise<unknown>;
};

function capture(fn: unknown): Handler {
    return fn as Handler;
}

function statusPublications(step: ReturnType<typeof fakeSteps>): FactoryProgress[] {
    return step.realtime.publish.mock.calls
        .filter(([, topic]) => (topic as { topic: string }).topic === "status")
        .map(([, , data]) => data as FactoryProgress);
}

function activities(step: ReturnType<typeof fakeSteps>): FactoryActivity[] {
    return step.realtime.publish.mock.calls
        .filter(([, topic]) => (topic as { topic: string }).topic === "activity")
        .map(([, , data]) => data as FactoryActivity);
}

function fakeSteps(options: {
    approval?: { data: { approved: boolean } } | null;
    proposal?: (attempt: number) => MigrationPlan;
} = {}) {
    return {
        run: vi.fn(async <T>(_id: string, operation: () => T): Promise<T> => operation()),
        sendEvent: vi.fn(async (_id: string, _events: unknown) => ({ ids: ["test"] })),
        invoke: vi.fn(async (_id: string, request: { data: { attempt: number; feedback: string } }) =>
            (options.proposal ?? mockDirectorAgent)(request.data.attempt)
        ),
        score: vi.fn(async (_id: string, _score: { name: string; value: boolean }) => undefined),
        waitForEvent: vi.fn(async (_id: string, _options: unknown) =>
            options.approval === undefined ? { data: { approved: true } } : options.approval
        ),
        sleep: vi.fn(async (_id: string, _duration: string) => undefined),
        realtime: {
            publish: vi.fn(async (_id: string, _topic: unknown, data: FactoryProgress | FactoryActivity) => data)
        }
    };
}

describe("Factory orchestration contracts", () => {
    it("starts one fresh factory and fans out exactly three reports", async () => {
        const step = fakeSteps();
        await capture(startFactory).handler({ event: { data: { sessionId } }, step });
        expect(step.run).toHaveBeenCalledWith("initialize", expect.any(Function));
        expect(step.sendEvent).toHaveBeenCalledExactlyOnceWith(
            "request-department-reports",
            roles.map(role => ({
                name: "factory/department.requested",
                data: { sessionId, state: initializeFactory(), role }
            }))
        );
        expect(activities(step)).toMatchObject([{ id: "dispatch", stage: "dispatch" }]);
        expect(step.sendEvent.mock.invocationCallOrder[0]).toBeLessThan(step.realtime.publish.mock.invocationCallOrder[0]);
        expect(statusPublications(step)).toEqual([]);
    });

    it.each(roles)("department %s returns a report scoped to the session", async role => {
        const step = fakeSteps();
        const state = initializeFactory();
        const report = mockDepartmentAgent(role);
        expect(await capture(departmentAgent).handler({ event: { data: { sessionId, role, state } }, step })).toEqual(report);
        expect(step.sendEvent).toHaveBeenCalledExactlyOnceWith("submit-report", {
            name: "factory/department.completed",
            data: { sessionId, state, report }
        });
        expect(activities(step)).toMatchObject([
            { id: `thinking-${role}`, stage: "thinking", lines: [{ speaker: role }] },
            { id: `report-${role}`, stage: "report", report, lines: [{ speaker: role }] }
        ]);
        expect(step.realtime.publish.mock.invocationCallOrder[0]).toBeLessThan(step.run.mock.invocationCallOrder[0]);
        expect(step.sendEvent.mock.invocationCallOrder[0]).toBeLessThan(step.realtime.publish.mock.invocationCallOrder[1]);
        expect(step.realtime.publish.mock.calls.every(([, topic]) => (topic as { channel: string }).channel === `factory-activity:${sessionId}`)).toBe(true);
        expect(statusPublications(step)).toEqual([]);
    });

    function dossier(items: DepartmentReport[]) {
        return items.map(report => ({ data: { sessionId, state: initializeFactory(), report } }));
    }

    it("collects a complete dossier in any report order", async () => {
        const step = fakeSteps();
        const items = [...reports].reverse();
        await capture(collectReports).handler({ events: dossier(items), step });
        expect(step.sendEvent).toHaveBeenCalledExactlyOnceWith("submit-dossier", {
            name: "factory/reports.ready",
            data: { sessionId, state: initializeFactory(), reports: items }
        });
        expect(activities(step)).toMatchObject([{ stage: "dossier" }]);
    });

    it.each([
        { name: "partial batch", items: reports.slice(0, 2) },
        { name: "duplicate department", items: [reports[0], reports[0], reports[2]] },
        { name: "unready department", items: [{ ...reports[0], ready: false }, ...reports.slice(1)] }
    ])("rejects $name and sends no migration request", async ({ items }) => {
        const step = fakeSteps();
        await expect(capture(collectReports).handler({ events: dossier(items), step })).rejects.toBeInstanceOf(NonRetriableError);
        expect(step.sendEvent).not.toHaveBeenCalled();
        expect(statusPublications(step)).toMatchObject([{ phase: "failed", state: initializeFactory(), reports: items }]);
        expect(activities(step)).toEqual([]);
    });

    it.each([1, 2])("director returns the proposal for attempt %d", async attempt => {
        const step = fakeSteps();
        expect(await capture(directorAgent).handler({ event: { data: { sessionId, attempt } }, step })).toEqual(mockDirectorAgent(attempt));
    });

    it("declares session debounce, throttling, priority, concurrency, batching and cancellation", () => {
        expect(capture(startFactory).config.debounce).toEqual({ key: "event.data.sessionId", period: "2s" });
        expect(capture(departmentAgent).config.concurrency).toEqual({ key: "event.data.sessionId", limit: 1 });
        expect(capture(departmentAgent).config.throttle).toEqual({ limit: 1, period: "1s" });
        expect(capture(departmentAgent).config.priority).toEqual({ run: "event.data.role == 'BUS' ? 120 : 0" });
        expect(capture(collectReports).config.batchEvents).toEqual({ key: "event.data.sessionId", maxSize: 3, timeout: "30s" });
        expect(capture(migrateFactory).config.cancelOn).toEqual([{ event: "factory/stop", if: "async.data.sessionId == event.data.sessionId" }]);
    });
});

describe("Migration handler", () => {
    function run(step: ReturnType<typeof fakeSteps>, state = initializeFactory()) {
        return capture(migrateFactory).handler({ event: { data: { sessionId, state, reports } }, step });
    }

    it("rejects one plan, accepts the revision, authorizes, and moves actual modules exactly once", async () => {
        const step = fakeSteps();
        const state = writeMemory(initializeFactory(), 0, "identity", "original");
        const before = structuredClone(state);
        const result = await run(step, state);
        expect(step.invoke).toHaveBeenCalledTimes(2);
        expect(step.invoke.mock.calls[1][1].data.feedback).toMatch(/BUS cannot leave/);
        expect(step.score.mock.calls.map(([, score]) => score.value)).toEqual([false, true]);
        expect(step.waitForEvent).toHaveBeenCalledExactlyOnceWith("await-authorization", {
            event: "factory/approved", match: "data.sessionId", timeout: "2m"
        });
        expect(step.run.mock.calls.map(([id]) => id)).toEqual([
            "validate-plan-1", "validate-plan-2", "transfer-RAM", "transfer-CPU", "transfer-BUS", "advance-factory"
        ]);
        expect(step.waitForEvent.mock.invocationCallOrder[0]).toBeLessThan(step.run.mock.invocationCallOrder[2]);
        expect(step.sleep.mock.calls).toEqual([
            ["prepare-machinery", "2s"], ["install-RAM", "2s"], ["install-CPU", "2s"], ["install-BUS", "2s"]
        ]);
        const progress = statusPublications(step);
        expect(progress.map(item => item.phase)).toEqual([
            "reports-ready", "plan-rejected", "waiting-approval", "preparing", "transferred", "transferred", "transferred", "complete"
        ]);
        const transfers = progress.filter(item => item.phase === "transferred");
        expect(transfers.map(item => item.moduleId)).toEqual(["RAM", "CPU", "BUS"]);
        expect(transfers.map(item => item.state.modules.filter(m => m.location === 1).length)).toEqual([1, 2, 3]);
        expect(transfers.every(item => item.state.index === 0)).toBe(true);
        const final = progress.at(-1)!.state;
        expect(result).toEqual({ status: "complete", state: final });
        expect(final.index).toBe(1);
        expect(final.modules).toHaveLength(3);
        expect(final.modules.every(m => m.location === 1)).toBe(true);
        expect(readMemory(final, 1, "identity")).toBe("original");
        expect(state).toEqual(before);
        const radio = activities(step);
        expect(radio.map(item => [item.stage, item.attempt, item.valid])).toEqual([
            ["planning", 1, undefined], ["evaluation", 1, false],
            ["planning", 2, undefined], ["evaluation", 2, true]
        ]);
        expect(radio[1].lines.map(line => line.speaker)).toEqual(["DIRECTOR", "CONTROL", "BUS", "RAM", "CPU"]);
        expect(radio[1].lines[1].text).toMatch(/BUS cannot leave/);
        expect(radio[3].lines.at(-1)?.text).toMatch(/authorization required/i);
        const scoreCalls = step.score.mock.invocationCallOrder;
        expect(scoreCalls[0]).toBeLessThan(step.realtime.publish.mock.invocationCallOrder[
            step.realtime.publish.mock.calls.findIndex(([id]) => id === "director-evaluation-1")
        ]);
    });

    it("does not request another plan if the first is valid", async () => {
        const step = fakeSteps({ proposal: () => mockDirectorAgent(2) });
        await run(step);
        expect(step.invoke).toHaveBeenCalledTimes(1);
        expect(step.score.mock.calls.map(([, score]) => score.value)).toEqual([true]);
        expect(activities(step).map(item => item.stage)).toEqual(["planning", "evaluation"]);
        expect(activities(step).at(-1)?.valid).toBe(true);
    });

    it("exhausts only three attempts if all plans are invalid, without waiting or transferring", async () => {
        const step = fakeSteps({ proposal: () => mockDirectorAgent(1) });
        await expect(run(step)).rejects.toBeInstanceOf(NonRetriableError);
        expect(step.invoke).toHaveBeenCalledTimes(3);
        expect(step.score.mock.calls.map(([, score]) => score.value)).toEqual([false, false, false]);
        expect(step.waitForEvent).not.toHaveBeenCalled();
        expect(step.sleep).not.toHaveBeenCalled();
        expect(step.run.mock.calls.map(([id]) => id)).toEqual(["validate-plan-1", "validate-plan-2", "validate-plan-3"]);
        expect(statusPublications(step).at(-1)?.phase).toBe("failed");
        expect(activities(step).filter(item => item.stage === "evaluation").map(item => item.valid)).toEqual([false, false, false]);
    });

    it.each([
        { label: "timeout", approval: null },
        { label: "denial", approval: { data: { approved: false } } }
    ])("does not migrate after $label", async ({ approval }) => {
        const step = fakeSteps({ approval });
        const state = initializeFactory();
        expect(await run(step, state)).toEqual({ status: "stopped", state });
        expect(step.run.mock.calls.map(([id]) => id)).toEqual(["validate-plan-1", "validate-plan-2"]);
        expect(step.sleep).not.toHaveBeenCalled();
        expect(statusPublications(step).at(-1)?.phase).toBe("stopped");
    });
});
