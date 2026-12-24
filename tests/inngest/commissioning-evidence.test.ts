import { describe, expect, it } from "vitest";
import { evaluateCommissioning, type CommissioningSample } from "../../src/inngest/commissioning-evidence";
import { primitiveEvidence } from "../../src/app/factory-activity-view";
import type { FactoryActivity } from "../../src/inngest/factory-progress";
import { progress, reconstructed } from "../website/fixtures";

const successful: CommissioningSample[] = [
    { kind: "started" },
    { kind: "debounce-dispatched", acceptedAt: [1000, 1100, 1200] },
    { kind: "debounce-run", pulse: 3, startedAt: 4250, runId: "permit-3" },
    { kind: "debounce-closed", at: 9200 },
    { kind: "queue-window", job: "blocker", startedAt: 1000, endedAt: 5500, routineAcceptedAt: 1100, urgentAcceptedAt: 1400, runId: "blocker" },
    { kind: "queue-window", job: "routine", startedAt: 5900, endedAt: 6100, runId: "routine" },
    { kind: "queue-window", job: "urgent", startedAt: 5600, endedAt: 5750, runId: "urgent" },
    { kind: "throttle-start", job: 1, startedAt: 1000, runId: "t1" },
    { kind: "throttle-start", job: 2, startedAt: 3000, runId: "t2" },
    { kind: "throttle-start", job: 3, startedAt: 5000, runId: "t3" },
    { kind: "throttle-start", job: 4, startedAt: 7000, runId: "t4" },
    { kind: "cancelled", runId: "cancel-rehearsal" }
];

describe("Measured commissioning evidence", () => {
    it("requires actual measurements; an announced check is not proof", () => {
        expect(evaluateCommissioning([{ kind: "started" }])).toMatchObject({
            debounce: false, concurrency: false, priority: false, throttle: false, cancellation: false
        });
    });
    it("accepts a complete, out-of-order stream of independently measured results", () => {
        expect(evaluateCommissioning([...successful].reverse())).toMatchObject({
            debounce: true, concurrency: true, priority: true, throttle: true, cancellation: true
        });
    });
    it("rejects overlapping work windows and does not award priority", () => {
        const samples = successful.map(s => s.kind === "queue-window" && s.job === "urgent" ? { ...s, startedAt: 5400 } : s);
        expect(evaluateCommissioning(samples)).toMatchObject({ concurrency: false, priority: false });
    });
    it("separates serialized processing from priority inversion", () => {
        const samples = successful.map(s => s.kind === "queue-window" && s.job === "routine"
            ? { ...s, startedAt: 5600, endedAt: 5750 } : s.kind === "queue-window" && s.job === "urgent"
            ? { ...s, startedAt: 5900, endedAt: 6100 } : s);
        expect(evaluateCommissioning(samples)).toMatchObject({ concurrency: true, priority: false });
    });
    it("does not infer priority if the blocker never queued the lower-priority request first", () => {
        const samples = successful.map(s => s.kind === "queue-window" && s.job === "blocker" ? { ...s, routineAcceptedAt: 1500 } : s);
        expect(evaluateCommissioning(samples)).toMatchObject({ priority: false });
    });
    it("rejects a third throttle start inside the initial burst", () => {
        const samples = successful.map(s => s.kind === "throttle-start" && (s.job === 2 || s.job === 3) ? { ...s, startedAt: 1100 } : s);
        expect(evaluateCommissioning(samples).throttle).toBe(false);
    });
    it("requires four distinct throttle runs", () => {
        const samples = successful.filter(s => !(s.kind === "throttle-start" && s.job === 3));
        expect(evaluateCommissioning(samples).throttle).toBe(false);
    });
    it("accepts two initial starts followed by two paced starts", () => {
        const starts = [1000, 1100, 3000, 5000];
        const samples = successful.map(s => s.kind === "throttle-start" ? { ...s, startedAt: starts[s.job - 1] } : s);
        expect(evaluateCommissioning(samples).throttle).toBe(true);
    });
    it("requires the debounce observation window to finish", () => {
        expect(evaluateCommissioning(successful.filter(s => s.kind !== "debounce-closed")).debounce).toBe(false);
    });
    it("rejects duplicate or early debounce executions", () => {
        expect(evaluateCommissioning([...successful, { kind: "debounce-run", pulse: 1, startedAt: 4000, runId: "extra" }]).debounce).toBe(false);
        expect(evaluateCommissioning(successful.map(s => s.kind === "debounce-run" ? { ...s, startedAt: 1300 } : s)).debounce).toBe(false);
    });
    it("does not count a cancellation request if the rehearsal continued", () => {
        expect(evaluateCommissioning([...successful, { kind: "cancel-missed", runId: "cancel-rehearsal" }]).cancellation).toBe(false);
    });
    it("only reaches all twelve when the main migration and isolated checks supply evidence", () => {
        const activities: FactoryActivity[] = successful.map((commissioning, i) => ({
            id: String(i), stage: "commissioning", commissioning, lines: []
        }));
        const history = [progress("reports-ready"), progress("plan-rejected", { attempt: 1, failedFast: true, message: "BUS cannot leave" }), progress("waiting-approval"), progress("complete", { state: reconstructed })];
        expect(primitiveEvidence(activities, history, false, true, false).filter(item => item.evidence === "observed")).toHaveLength(12);
        expect(primitiveEvidence(activities, [], false, false, false).filter(item => item.evidence === "observed")).toHaveLength(5);
        expect(primitiveEvidence([], history, false, true, false).filter(item => item.evidence === "observed")).toHaveLength(8);
    });
});
