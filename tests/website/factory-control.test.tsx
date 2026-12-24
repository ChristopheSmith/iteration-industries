// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import FactoryControl from "../../src/app/FactoryControl";
import { deriveControlLine, deriveSchedulerBench, type ControlInput } from "../../src/app/factory-control-view";
import { mockDepartmentAgent, mockDirectorAgent } from "../../src/agents/mock";
import type { FactoryActivity } from "../../src/inngest/factory-progress";
import type { CommissioningSample } from "../../src/inngest/commissioning-evidence";
import { initial, progress, ramMoved, reconstructed } from "./fixtures";

const input = (overrides: Partial<ControlInput> = {}): ControlInput => ({
    entries: [], history: [], state: initial, waiting: false, settled: false, terminal: false, ...overrides
});
const entry = (overrides: Partial<FactoryActivity>): FactoryActivity => ({ id: "test", stage: "dispatch", lines: [], ...overrides });
const commissioning = (...samples: CommissioningSample[]) => samples.map((sample, index) =>
    entry({ id: `sample-${index}`, stage: "commissioning", commissioning: sample }));
const reports = [mockDepartmentAgent("CPU"), mockDepartmentAgent("RAM"), mockDepartmentAgent("BUS")];
const filed = entry({ id: "report-RAM", stage: "report", report: reports[1] });
const valid = entry({ id: "evaluation-2", stage: "evaluation", attempt: 2, index: 0, valid: true });
const invalid = entry({ id: "evaluation-1", stage: "evaluation", attempt: 1, index: 0, valid: false });
const accepted = progress("waiting-approval", { attempt: 2, plan: mockDirectorAgent(2), reports });
const rejected = progress("plan-rejected", { attempt: 1, failedFast: true, message: "BUS cannot leave remaining modules behind" });
const samples: CommissioningSample[] = [
    { kind: "started" },
    { kind: "throttle-dispatched", submittedAt: 1000, acceptedAt: 1100, jobs: [1, 2, 3, 4] },
    { kind: "throttle-start", job: 1, submittedAt: 1000, startedAt: 1100, runId: "t1" },
    { kind: "throttle-start", job: 2, submittedAt: 1000, startedAt: 1200, runId: "t2" },
    { kind: "throttle-start", job: 3, submittedAt: 1000, startedAt: 6100, runId: "t3" },
    { kind: "throttle-start", job: 4, submittedAt: 1000, startedAt: 11100, runId: "t4" },
    { kind: "debounce-dispatched", acceptedAt: [1000, 1100, 1200] },
    { kind: "debounce-run", pulse: 3, startedAt: 4250, runId: "d3" },
    { kind: "debounce-closed", at: 9200 },
    { kind: "queue-window", job: "blocker", startedAt: 1000, endedAt: 5500, routineAcceptedAt: 1100, urgentAcceptedAt: 1400, runId: "r" },
    { kind: "queue-window", job: "routine", startedAt: 5900, endedAt: 6100, runId: "c" },
    { kind: "queue-window", job: "urgent", startedAt: 5600, endedAt: 5750, runId: "b" },
    { kind: "cancelled", runId: "reminder" }
];

afterEach(cleanup);

describe("Control line: real workflow checkpoints", () => {
    it("renders idle stations and an engaged gate without revealing the goal", () => {
        const { container } = render(<FactoryControl {...input()} connected />);
        expect(screen.getByRole("region", { name: "Live workflow diagram" })).toBeTruthy();
        expect(container.querySelector('[data-control="gate"]')?.getAttribute("data-state")).toBe("locked");
        expect(container.querySelectorAll('[data-ledger-role][data-delivered="true"]')).toHaveLength(0);
        expect(container.querySelectorAll('[data-state="observed"]')).toHaveLength(0);
        expect(screen.queryByText(/i\+\+|MISSION ACCOMPLISHED/)).toBeNull();
    });
    it("receives report documents individually, and waits for the actual batch", () => {
        const one = deriveControlLine(input({ entries: [filed] }));
        expect(one.reportCount).toBe(1);
        expect(one.reports.find(r => r.role === "RAM")?.status).toBe("received");
        expect(one.batchReady).toBe(false);
        const three = deriveControlLine(input({ entries: [filed], history: [progress("reports-ready", { reports })] }));
        expect(three.reportCount).toBe(3);
        expect(three.batchReady).toBe(true);
    });
    it("does not mark a scored plan selected, or a score rejection fail-fast, until authoritative confirmation", () => {
        const early = deriveControlLine(input({ entries: [invalid, valid] }));
        expect(early.candidates.map(c => c.status)).toEqual(["rejected", "validated"]);
        const final = deriveControlLine(input({ entries: [invalid, valid], history: [rejected, accepted], waiting: true }));
        expect(final.candidates.map(c => c.status)).toEqual(["failed-fast", "selected"]);
        expect(final.gate).toBe("waiting");
        expect(final.candidates[0].reason).toContain("BUS cannot leave");
    });
    it("shows actual authorization and delivery, and freezes the gate on cancellation", () => {
        const { container, rerender } = render(<FactoryControl {...input({ history: [accepted], waiting: true })} connected />);
        expect(container.querySelector('[data-control="gate"]')?.getAttribute("data-state")).toBe("waiting");
        const moved = progress("transferred", { state: ramMoved, moduleId: "RAM" });
        rerender(<FactoryControl {...input({ state: ramMoved, history: [accepted, moved] })} connected />);
        expect(container.querySelector('[data-control="gate"]')?.getAttribute("data-state")).toBe("open");
        expect(container.querySelector('[data-ledger-role="RAM"]')?.getAttribute("data-delivered")).toBe("true");
        expect(container.querySelectorAll('[data-ledger-role][data-delivered="true"]')).toHaveLength(1);
        rerender(<FactoryControl {...input({ state: ramMoved, history: [accepted, moved], terminal: true })} connected />);
        expect(container.querySelector('[data-control="gate"]')?.getAttribute("data-state")).toBe("halted");
        expect(container.querySelectorAll('[data-ledger-role][data-delivered="true"]')).toHaveLength(1);
    });
    it("retains the completed ledger while settled, then opens a separate next-plot dossier", () => {
        const checkpoint = progress("complete", { state: reconstructed, canContinue: true });
        const completed = deriveControlLine(input({ state: reconstructed, settled: true, terminal: true, history: [rejected, accepted, checkpoint] }));
        expect(completed.source).toBe(0);
        expect(completed.gate).toBe("complete");
        expect(completed.transfers.every(t => t.delivered)).toBe(true);
        const newDossier = progress("reports-ready", { state: reconstructed, reports });
        const next = deriveControlLine(input({ state: reconstructed, history: [accepted, checkpoint, newDossier], entries: [invalid, valid, filed] }));
        expect(next.source).toBe(1);
        expect(next.batchReady).toBe(true);
        expect(next.candidates.map(c => c.status)).toEqual(["idle", "idle"]);
        expect(next.transfers.every(t => !t.delivered)).toBe(true);
    });
    it("retains actual dialogue in its relevant station without inventing dialogue", () => {
        const quote = { speaker: "DIRECTOR" as const, text: "Test this route independently." };
        const { container } = render(<FactoryControl {...input({
            entries: [entry({ stage: "planning", attempt: 1, lines: [quote] })]
        })} connected />);
        expect(within(container.querySelector('[data-control="evaluation"]') as HTMLElement).getByText(/Test this route independently/)).toBeTruthy();
        expect(container.querySelector('[data-convened="true"] [data-role="DIRECTOR"]')?.getAttribute("data-speaking")).toBe("true");
    });
});

describe("Scheduler test bench", () => {
    it("represents each acknowledged ping and waits for actual releases", () => {
        const result = deriveSchedulerBench(commissioning(...samples.slice(0, 4)));
        expect(result.pings.map(ping => ping.status)).toEqual(["released", "released", "queued", "queued"]);
        expect(result.verification.throttle).toBe(false);
        expect(result.verification.throttleReleased).toBe(2);
    });
    it("does not claim the final revision was coalesced until the observation window closes", () => {
        const early = deriveSchedulerBench(commissioning(...samples.filter(s => s.kind === "debounce-dispatched" || s.kind === "debounce-run")));
        expect(early.pulses.map(p => p.status)).toEqual(["submitted", "submitted", "executed"]);
        expect(early.verification.debounce).toBe(false);
    });
    it("matches a ping arriving before its dispatch message without inventing an acknowledgement", () => {
        const receivedFirst = deriveSchedulerBench(commissioning(samples[2]));
        expect(receivedFirst.pings[0].status).toBe("observed");
        expect(receivedFirst.verification.throttle).toBe(false);
        const withDispatch = deriveSchedulerBench(commissioning(samples[2], samples[1]));
        expect(withDispatch.pings[0].status).toBe("released");
        expect(withDispatch.pings[1].status).toBe("queued");
    });
    it("uses measured ordering even when telemetry is delivered out of order and shows all verified controls", () => {
        const entries = commissioning(...[...samples].reverse());
        const bench = deriveSchedulerBench(entries);
        expect(bench.windows.map(w => w.job)).toEqual(["blocker", "urgent", "routine"]);
        expect(bench.pulses.map(p => p.status)).toEqual(["coalesced", "coalesced", "executed"]);
        const { container } = render(<FactoryControl {...input({ entries })} connected />);
        expect(container.querySelectorAll('[data-ping][data-state="released"]')).toHaveLength(4);
        expect(container.querySelector('[data-queue-position="2"]')?.getAttribute("data-queue-job")).toBe("urgent");
        expect(container.querySelector('[data-revision="3"]')?.getAttribute("data-state")).toBe("executed");
        for (const control of ["throttle", "debounce", "queue", "cancellation"]) {
            expect(container.querySelector(`[data-control="${control}"]`)?.getAttribute("data-state")).toBe("observed");
        }
        // Disposable work is never permission to move the real factory.
        expect(container.querySelector('[data-control="gate"]')?.getAttribute("data-state")).toBe("locked");
        expect(container.querySelectorAll('[data-ledger-role][data-delivered="true"]')).toHaveLength(0);
    });
    it("never paints verification green from completed but invalid measurements", () => {
        const invalid = samples.map(sample => sample.kind === "throttle-start" ? { ...sample, startedAt: 1100 + sample.job } : sample);
        const { container } = render(<FactoryControl {...input({ entries: commissioning(...invalid) })} connected />);
        expect(container.querySelectorAll('[data-ping][data-state="released"]')).toHaveLength(4);
        expect(container.querySelector('[data-control="throttle"]')?.getAttribute("data-state")).toBe("unconfirmed");
        expect(screen.queryByText(/timing verified/)).toBeNull();
    });
});
