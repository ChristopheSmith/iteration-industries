import { describe, expect, it } from "vitest";
import { deriveFactoryView } from "../../src/app/factory-view-state";
import { initial, ramMoved, reconstructed, progress, status } from "./fixtures";

const view = (overrides: Partial<Parameters<typeof deriveFactoryView>[0]> = {}) =>
    deriveFactoryView({ messages: [], connectionStatus: "open", started: false, notice: "", ...overrides });

describe("Factory view-state regressions", () => {
    it("starts at index zero, with no terminal or authorization state", () => {
        expect(view()).toMatchObject({
            state: initial, connected: true, complete: false, terminal: false,
            waiting: false, stoppingAllowed: false, status: "Awaiting initialization."
        });
    });
    it("treats a start acknowledgment as collecting, not completion", () => {
        expect(view({ started: true })).toMatchObject({
            status: "Collecting departmental reports…", complete: false
        });
    });
    it("retains reports when the next snapshot contains only a plan", () => {
        const reports = [{ role: "BUS" as const, ready: true, message: "Transport ready" }];
        expect(view({ messages: [
            status(progress("reports-ready", { reports })),
            status(progress("plan-rejected", { attempt: 1 }))
        ] })).toMatchObject({ reports, waiting: false, complete: false, status: "plan-rejected" });
    });
    it("offers authorization only for an accepted plan", () => {
        expect(view({ messages: [status(progress("waiting-approval"))] })).toMatchObject({
            waiting: true, stoppingAllowed: true, terminal: false
        });
    });
    it("updates module positions from a confirmed transfer without advancing the index", () => {
        expect(view({ messages: [status(progress("transferred", { state: ramMoved }))] })).toMatchObject({
            state: ramMoved, complete: false, waiting: false
        });
        expect(ramMoved.index).toBe(0);
    });
    it("reveals the actual final index only on completion", () => {
        expect(view({ messages: [status(progress("complete", { state: reconstructed }))] })).toMatchObject({
            complete: true, terminal: true, waiting: false, stoppingAllowed: false, state: reconstructed
        });
    });
    it("retains the reveal and distinguishes a completed checkpoint from the next active iteration", () => {
        const checkpoint = progress("complete", { state: reconstructed, canContinue: true });
        expect(view({ messages: [status(checkpoint)] })).toMatchObject({ complete: true, canContinue: true, hasRevealed: true });
        expect(view({ messages: [status(checkpoint), status(progress("cycle-complete", { state: reconstructed, automatic: true }))] }))
            .toMatchObject({ settled: true, complete: false, terminal: false, canContinue: false, hasRevealed: true, stoppingAllowed: true });
        expect(view({ messages: [status(checkpoint), status(progress("reports-ready", { state: reconstructed }))] }))
            .toMatchObject({ settled: false, complete: false, terminal: false, canContinue: false, hasRevealed: true });
    });
    it.each(["cancelled", "failed"])("retains the last confirmed positions when %s", runStatus => {
        expect(view({ messages: [status(progress("transferred", { state: ramMoved }))], runStatus }))
            .toMatchObject({ terminal: true, complete: false, stoppingAllowed: false, state: ramMoved });
    });
    it.each(["stopped", "failed"] as const)("treats %s snapshots as terminal, not success", phase => {
        expect(view({ messages: [status(progress(phase))] })).toMatchObject({
            terminal: true, complete: false, waiting: false
        });
    });
    it("does not show success when cancellation conflicts with a completion notification", () => {
        expect(view({ runStatus: "cancelled", messages: [status(progress("complete", { state: reconstructed }))] }))
            .toMatchObject({ complete: false, terminal: true, status: "Migration cancelled." });
    });
    it("does not treat lost connection or an unrelated completed run as migration completion", () => {
        expect(view({ connectionStatus: "closed", runStatus: "completed", started: true }))
            .toMatchObject({ connected: false, complete: false, terminal: false });
    });
    it("ignores late dialogue and non-data messages even if they contain obsolete positions", () => {
        const done = view({ messages: [
            status(progress("complete", { state: reconstructed })),
            { kind: "data", topic: "activity", data: { speaker: "BUS", state: initial } },
            { kind: "system", topic: "status", data: progress("transferred", { state: ramMoved }) }
        ] });
        expect(done.history).toHaveLength(1);
        expect(done).toMatchObject({ complete: true, state: reconstructed });
    });
    it("does not clear an authorization acknowledgment while approval is still pending", () => {
        const notice = "Authorization sent. If it remains waiting, retry the decision.";
        expect(view({ notice, messages: [status(progress("waiting-approval"))] }).visibleNotice).toBe(notice);
        expect(view({ notice, messages: [status(progress("preparing"))] }).visibleNotice).toBe("");
    });
    it("clears a stop acknowledgment only after a terminal transition", () => {
        const notice = "Stop requested. Waiting for cancellation.";
        expect(view({ notice, messages: [status(progress("preparing"))] }).visibleNotice).toBe(notice);
        expect(view({ notice, runStatus: "cancelled" }).visibleNotice).toBe("");
    });
});
