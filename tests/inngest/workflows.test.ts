// Execute the actual handlers with fake durable steps. These are workflow
// contract tests, not a simulator of the Inngest scheduler.
import { describe, expect, it, vi } from "vitest";
import { NonRetriableError } from "inngest";
import { startFactory } from "../../src/inngest/functions/start";
import { departmentAgent } from "../../src/inngest/functions/department";
import { collectReports } from "../../src/inngest/functions/collect";
import { directorAgent, PLAN_REJECTED } from "../../src/inngest/functions/director";
import { migrateFactory } from "../../src/inngest/functions/migration";
import { validatePlan } from "../../src/agents/validatePlan";
import { initializeFactory, type FactoryState, type ModuleKind } from "../../src/factory";
import { readMemory, writeMemory } from "../../src/modules/ram";
import { MAX_MIGRATIONS, CONTINUATION_TIMEOUT } from "../../src/factory/iteration";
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
    continuation?: { data: { approved: boolean } } | null;
    proposal?: (attempt: number) => MigrationPlan;
} = {}) {
    return {
        run: vi.fn(async <T>(_id: string, operation: () => T): Promise<T> => operation()),
        sendEvent: vi.fn(async (_id: string, _events: unknown) => ({ ids: ["test"] })),
        invoke: vi.fn(async (_id: string, request: { data: { attempt: number; feedback: string; state: FactoryState } }) => {
            const plan = options.proposal ? options.proposal(request.data.attempt) : mockDirectorAgent(request.data.attempt, request.data.state.index);
            const evaluation = validatePlan(request.data.state, plan.route);
            if (!evaluation.valid) throw new NonRetriableError(`${PLAN_REJECTED} ${evaluation.reason}`);
            return plan;
        }),
        score: vi.fn(async (_id: string, _score: { name: string; value: boolean }) => undefined),
        waitForEvent: vi.fn(async (id: string, _options: unknown) =>
            id === "await-continuation" ? options.continuation ?? null
                : options.approval === undefined ? { data: { approved: true } } : options.approval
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
        expect(step.sendEvent).toHaveBeenNthCalledWith(1,
            "request-department-reports",
            roles.map(role => ({
                name: "factory/department.requested",
                data: { sessionId, state: initializeFactory(), role }
            }))
        );
        expect(step.sendEvent).toHaveBeenCalledTimes(2);
        expect(step.sendEvent).toHaveBeenNthCalledWith(2, "request-commissioning", {
            id: `factory-commissioning-${sessionId}`, name: "factory/commissioning.requested", data: { sessionId }
        });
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

    it("director scores and terminates a bad independent candidate", async () => {
        const step = fakeSteps();
        await expect(capture(directorAgent).handler({
            event: { data: { sessionId, attempt: 1, state: initializeFactory() } }, step
        })).rejects.toBeInstanceOf(NonRetriableError);
        expect(step.score).toHaveBeenCalledExactlyOnceWith("score-candidate", { name: "valid-migration-plan", value: false });
        expect(activities(step)).toMatchObject([{ stage: "evaluation", attempt: 1, valid: false }]);
        expect(activities(step)[0].lines[1].text).toMatch(/BUS cannot leave/);
        expect(statusPublications(step)).toEqual([]);
    });

    it("director scores and returns the independently validated successful candidate", async () => {
        const step = fakeSteps();
        expect(await capture(directorAgent).handler({
            event: { data: { sessionId, attempt: 2, state: initializeFactory() } }, step
        })).toEqual(mockDirectorAgent(2));
        expect(step.score).toHaveBeenCalledExactlyOnceWith("score-candidate", { name: "valid-migration-plan", value: true });
        expect(activities(step)).toMatchObject([{ stage: "evaluation", attempt: 2, valid: true }]);
        expect(statusPublications(step)).toEqual([]);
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

    it("rejects one competing plan, selects the valid sibling, authorizes and moves actual modules exactly once", async () => {
        const step = fakeSteps();
        const state = writeMemory(initializeFactory(), 0, "identity", "original");
        const before = structuredClone(state);
        const result = await run(step, state);
        expect(step.invoke).toHaveBeenCalledTimes(2);
        expect(step.invoke.mock.calls.map(([, request]) => request.data.feedback)).toEqual(["", ""]);
        expect(statusPublications(step).find(item => item.phase === "plan-rejected")).toMatchObject({
            attempt: 1, failedFast: true, message: expect.stringMatching(/BUS cannot leave/)
        });
        expect(step.waitForEvent).toHaveBeenNthCalledWith(1, "await-authorization", {
            event: "factory/approved", match: "data.sessionId", timeout: "2m"
        });
        expect(step.waitForEvent).toHaveBeenNthCalledWith(2, "await-continuation", {
            event: "factory/continue", match: "data.sessionId", timeout: CONTINUATION_TIMEOUT
        });
        expect(step.run.mock.calls.map(([id]) => id)).toEqual([
            "confirm-plan-2", "transfer-RAM", "transfer-CPU", "transfer-BUS", "advance-factory"
        ]);
        expect(step.waitForEvent.mock.invocationCallOrder[0]).toBeLessThan(step.run.mock.invocationCallOrder[1]);
        expect(step.sleep.mock.calls).toEqual([
            ["prepare-machinery", "2s"], ["install-RAM", "2s"], ["install-CPU", "2s"], ["install-BUS", "2s"]
        ]);
        const progress = statusPublications(step);
        expect(progress.map(item => item.phase)).toEqual([
            "reports-ready", "plan-rejected", "waiting-approval", "preparing", "transferred", "transferred", "transferred", "complete", "complete"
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
        expect(radio.map(item => [item.stage, item.attempt])).toEqual([
            ["planning", 1], ["planning", 2], ["selection", undefined]
        ]);
        expect(radio.at(-1)?.lines.at(-1)?.text).toMatch(/authorization required/i);
    });

    it("retains the same modules and RAM data across exactly five explicitly authorized relocations", async () => {
        const step = fakeSteps({ continuation: { data: { approved: true } } });
        const original = writeMemory(initializeFactory(), 0, "identity", "original");
        const snapshot = structuredClone(original);
        const result = await run(step, original) as { status: string; state: FactoryState };
        expect(result.status).toBe("complete");
        expect(result.state.index).toBe(MAX_MIGRATIONS);
        expect(result.state.modules).toHaveLength(3);
        expect(result.state.modules.every(m => m.location === MAX_MIGRATIONS)).toBe(true);
        expect(readMemory(result.state, MAX_MIGRATIONS, "identity")).toBe("original");
        expect(original).toEqual(snapshot);
        const progress = statusPublications(step);
        const transfers = progress.filter(p => p.phase === "transferred");
        expect(transfers).toHaveLength(3 * MAX_MIGRATIONS);
        for (let index = 0; index < MAX_MIGRATIONS; index++) {
            const moves = transfers.filter(p => p.state.index === index);
            expect(moves.map(p => p.moduleId)).toEqual(index % 2 ? ["CPU", "RAM", "BUS"] : ["RAM", "CPU", "BUS"]);
            expect(moves.map(p => p.state.modules.filter(m => m.location === index + 1).length)).toEqual([1, 2, 3]);
            expect(progress.filter(p => p.phase === "plan-rejected" && p.state.index === index)).toHaveLength(1);
        }
        expect(step.invoke).toHaveBeenCalledTimes(MAX_MIGRATIONS * 2);
        expect(step.waitForEvent).toHaveBeenCalledTimes(2);
        expect(step.sendEvent).not.toHaveBeenCalled();
        expect(progress.filter(p => p.canContinue === true)).toHaveLength(1);
        expect(progress.at(-1)).toMatchObject({ phase: "complete", canContinue: false, state: result.state });
        for (const fn of [step.run, step.invoke, step.sleep, step.realtime.publish]) {
            const ids = fn.mock.calls.map(([id]) => id);
            expect(new Set(ids).size).toBe(ids.length);
        }
        expect(new Set(activities(step).map(a => a.id)).size).toBe(activities(step).length);
    });

    it("cannot start additional migrations without an affirmative continuation event", async () => {
        const step = fakeSteps({ continuation: { data: { approved: false } } });
        const result = await run(step);
        expect(result).toMatchObject({ status: "complete", state: { index: 1 } });
        expect(step.invoke).toHaveBeenCalledTimes(2);
        expect(statusPublications(step).at(-1)).toMatchObject({ phase: "complete", canContinue: false });
    });

    it("starts both initial branches before either resolves, then picks the lowest valid candidate number", async () => {
        const step = fakeSteps();
        let resolveFirst!: (plan: MigrationPlan) => void;
        step.invoke.mockImplementationOnce(() => new Promise(resolve => { resolveFirst = resolve; }));
        const result = run(step);
        await vi.waitFor(() => expect(step.invoke).toHaveBeenCalledTimes(2));
        resolveFirst(mockDirectorAgent(2));
        await result;
        expect(step.invoke).toHaveBeenCalledTimes(2);
        expect(statusPublications(step).find(item => item.phase === "waiting-approval")?.attempt).toBe(1);
    });

    it("uses the third branch only after both initial candidates fail, with both failures as feedback", async () => {
        const step = fakeSteps({ proposal: attempt => mockDirectorAgent(attempt === 3 ? 2 : 1) });
        await run(step);
        expect(step.invoke).toHaveBeenCalledTimes(3);
        expect(step.invoke.mock.calls[2][1].data.feedback).toMatch(/BUS cannot leave.*BUS cannot leave/);
        expect(statusPublications(step).find(item => item.phase === "waiting-approval")?.attempt).toBe(3);
    });

    it("rejects an unvalidated fulfilled candidate without pretending it failed non-retriably", async () => {
        const step = fakeSteps();
        step.invoke.mockResolvedValueOnce(mockDirectorAgent(1));
        await run(step);
        expect(statusPublications(step).find(item => item.phase === "plan-rejected")).toMatchObject({ attempt: 1 });
        expect(statusPublications(step).find(item => item.phase === "plan-rejected")?.failedFast).toBeUndefined();
        expect(statusPublications(step).find(item => item.phase === "waiting-approval")?.attempt).toBe(2);
    });

    it("exhausts only three attempts if all plans are invalid, without waiting or transferring", async () => {
        const step = fakeSteps({ proposal: () => mockDirectorAgent(1) });
        await expect(run(step)).rejects.toBeInstanceOf(NonRetriableError);
        expect(step.invoke).toHaveBeenCalledTimes(3);
        expect(step.waitForEvent).not.toHaveBeenCalled();
        expect(step.sleep).not.toHaveBeenCalled();
        expect(step.run).not.toHaveBeenCalled();
        expect(statusPublications(step).at(-1)?.phase).toBe("failed");
        expect(statusPublications(step).filter(item => item.phase === "plan-rejected").map(item => item.failedFast)).toEqual([true, true, true]);
    });

    it.each([
        { label: "timeout", approval: null },
        { label: "denial", approval: { data: { approved: false } } }
    ])("does not migrate after $label", async ({ approval }) => {
        const step = fakeSteps({ approval });
        const state = initializeFactory();
        expect(await run(step, state)).toEqual({ status: "stopped", state });
        expect(step.run.mock.calls.map(([id]) => id)).toEqual(["confirm-plan-2"]);
        expect(step.sleep).not.toHaveBeenCalled();
        expect(statusPublications(step).at(-1)?.phase).toBe("stopped");
    });
});
