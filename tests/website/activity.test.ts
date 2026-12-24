import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { deriveActivity, primitiveEvidence, primitives } from "../../src/app/factory-activity-view";
import { departmentDialogue, departmentThinking, planDialogue } from "../../src/agents/personality";
import { mockDepartmentAgent, mockDirectorAgent } from "../../src/agents/mock";
import { validatePlan } from "../../src/agents/validatePlan";
import type { FactoryActivity } from "../../src/inngest/factory-progress";
import { initial, progress, reconstructed } from "./fixtures";

const activity = (data: FactoryActivity) => ({ kind: "data", topic: "activity", data });
const report = mockDepartmentAgent("BUS");
const thinking = activity({ id: "thinking-BUS", stage: "thinking", lines: departmentThinking("BUS") });
const ready = activity({ id: "report-BUS", stage: "report", report, lines: departmentDialogue(report) });

describe("Live narrative presentation", () => {
    it("shows work before the report and clears it on arrival", () => {
        expect(deriveActivity([thinking], []).agents.find(agent => agent.role === "BUS"))
            .toMatchObject({ thinking: true, report: undefined });
        const view = deriveActivity([thinking, ready], []);
        expect(view.agents.find(agent => agent.role === "BUS")).toMatchObject({ thinking: false, report });
        expect(view.reportCount).toBe(1);
    });
    it("deduplicates replays and ignores unrelated topics", () => {
        const view = deriveActivity([thinking, ready, ready, { ...ready, topic: "status" }, { ...ready, kind: "run" }], []);
        expect(view.entries).toHaveLength(2);
        expect(view.reportCount).toBe(1);
    });
    it("uses the authoritative dossier to recover missed or conflicting activity reports", () => {
        const reports = [mockDepartmentAgent("CPU"), mockDepartmentAgent("RAM"), { ...report, ready: false }];
        const view = deriveActivity([ready], [progress("reports-ready", { reports })]);
        expect(view.reportCount).toBe(3);
        expect(view.agents.find(agent => agent.role === "BUS")?.report?.ready).toBe(false);
    });
    it("uses the real rejection reason and different role voices", () => {
        const plan = mockDirectorAgent(1);
        const evaluation = validatePlan(initial, plan.route);
        const lines = planDialogue(plan, evaluation);
        expect(lines.find(line => line.speaker === "CONTROL")?.text).toContain(evaluation.reason);
        expect(lines.map(line => line.speaker)).toContain("BUS");
        expect(departmentThinking("CPU")[0].text).not.toEqual(departmentThinking("RAM")[0].text);
    });
});

describe("Twelve-day runtime evidence", () => {
    const evidence = (messages: FactoryActivity[] = [], history: Parameters<typeof primitiveEvidence>[1] = [], waiting = false, terminal = false, cancelled = false) =>
        Object.fromEntries(primitiveEvidence(messages, history, waiting, terminal, cancelled).map(step => [step.day, step.evidence]));

    it("shows all twelve without claiming execution at initialization", () => {
        const result = evidence();
        expect(Object.keys(result)).toHaveLength(12);
        expect(Object.values(result)).not.toContain("observed");
        expect(result[2]).toBe("configured");
        expect(result[6]).toBe("configured");
    });
    it("links every primitive to actual source files", () => {
        for (const primitive of primitives) {
            for (const file of primitive.sources) expect(existsSync(`src/inngest/${file}`)).toBe(true);
        }
    });
    it("marks actual dispatch and batch collection in progress without claiming scheduler constraints", () => {
        expect(evidence([thinking.data])).toMatchObject({
            1: "observed", 9: "observed", 11: "active", 6: "configured", 7: "configured", 8: "configured", 10: "configured"
        });
    });
    it("shows director evaluation and active authorization; sleep is not complete", () => {
        const evaluation: FactoryActivity = { id: "evaluation-1", stage: "evaluation", lines: [], valid: false };
        expect(evidence([evaluation], [progress("reports-ready"), progress("waiting-approval")], true))
            .toMatchObject({ 3: "observed", 4: "active", 5: "configured", 11: "observed", 12: "observed" });
    });
    it("does not claim sleep was exercised when authorization is denied", () => {
        expect(evidence([], [progress("waiting-approval"), progress("stopped")], false, true))
            .toMatchObject({ 4: "observed", 5: "configured", 2: "configured" });
    });
    it("only reports fail-fast after the workflow reports failure", () => {
        expect(evidence([], [progress("failed")], false, true)[2]).toBe("observed");
    });
    it("still describes configured controls honestly after successful migration", () => {
        expect(evidence([], [progress("reports-ready"), progress("waiting-approval"), progress("complete", { state: reconstructed })], false, true))
            .toMatchObject({ 1: "observed", 2: "configured", 3: "observed", 4: "observed", 5: "observed", 6: "configured", 7: "configured", 8: "configured", 9: "observed", 10: "configured", 11: "observed", 12: "observed" });
    });
});
