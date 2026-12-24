import { evaluateCommissioning, THROTTLE_JOBS, type CommissioningSample } from "../inngest/commissioning-evidence";
import type { FactoryActivity, FactoryProgress } from "../inngest/factory-progress";
import type { FactoryState } from "../factory";
import { departments } from "./factory-activity-view";

export type ControlInput = {
    entries: readonly FactoryActivity[];
    history: readonly FactoryProgress[];
    state: FactoryState;
    waiting: boolean;
    settled: boolean;
    terminal: boolean;
};

// These are observed checkpoints, not a second workflow. No UI state is
// allowed to advance the real factory or declare a scheduler rule verified.
export function deriveControlLine({ entries, history, state, waiting, settled, terminal }: ControlInput) {
    const source = Math.max(0, state.index - (settled ? 1 : 0));
    const cycleEntries = entries.filter(entry => (entry.index ?? 0) === source);
    const cycleHistory = history.filter(entry => entry.state.index === source);
    const latest = history.at(-1);
    const freshDossier = cycleHistory.findLast(entry => entry.reports !== undefined);
    const dispatched = source === 0
        ? cycleEntries.some(entry => ["dispatch", "thinking", "report", "dossier"].includes(entry.stage)) || Boolean(freshDossier)
        : Boolean(freshDossier);
    const reports = departments.map(role => {
        const report = freshDossier ? freshDossier.reports?.find(item => item.role === role) :
            source === 0 ? cycleEntries.findLast(entry => entry.stage === "report" && entry.report?.role === role)?.report : undefined;
        const working = source === 0 && cycleEntries.some(entry => entry.stage === "thinking" && entry.id === `thinking-${role}`);
        const status: "idle" | "requested" | "working" | "received" | "not-ready" = report ? report.ready ? "received" : "not-ready" : working ? "working" : dispatched ? "requested" : "idle";
        return { role, status, report };
    });
    const batchReady = cycleHistory.some(entry => entry.phase === "reports-ready") ||
        (source === 0 && cycleEntries.some(entry => entry.id === "dossier" && entry.stage === "dossier"));
    const reportCount = reports.filter(item => item.report).length;
    const batchFailed = cycleHistory.some(entry => entry.phase === "failed" && entry.reports !== undefined);

    // A scored candidate is not necessarily the winner. Only an authoritative
    // acceptance snapshot identifies the selected plan, and a rejection
    // marked failedFast confirms a non-retriable branch failure.
    const selected = cycleHistory.findLast(entry => entry.plan && entry.attempt &&
        (entry.phase === "waiting-approval" || entry.phase === "preparing"));
    const attempts = [1, 2, ...(cycleEntries.some(entry => entry.attempt === 3) ||
        cycleHistory.some(entry => entry.attempt === 3) ? [3] : [])];
    const candidates = attempts.map(attempt => {
        const evaluation = cycleEntries.findLast(entry => entry.stage === "evaluation" && entry.attempt === attempt);
        const planning = cycleEntries.some(entry => entry.stage === "planning" && entry.attempt === attempt);
        const rejection = cycleHistory.findLast(entry => entry.phase === "plan-rejected" && entry.attempt === attempt);
        const winner = selected?.attempt === attempt;
        const status: "idle" | "evaluating" | "validated" | "rejected" | "failed-fast" | "selected" = rejection?.failedFast ? "failed-fast" : rejection || evaluation?.valid === false ? "rejected"
            : winner ? "selected" : evaluation?.valid === true ? "validated" : planning ? "evaluating" : "idle";
        const proposal = winner ? selected?.plan?.route.join(" → ") : evaluation?.lines[0]?.text;
        return { attempt, status, proposal, reason: rejection?.message };
    });

    const gate: "locked" | "waiting" | "open" | "complete" | "halted" = terminal && !settled ? "halted" : settled ? "complete" : waiting ? "waiting"
        : latest?.phase === "preparing" || latest?.phase === "transferred" ? "open" : "locked";
    const transfers = departments.map(role => ({
        role, delivered: state.modules.some(module => module.id === role && module.location === source + 1)
    }));
    const moving = gate === "open";
    const meeting = cycleEntries.findLast(entry => ["planning", "evaluation", "selection"].includes(entry.stage));
    const meetingQuote = meeting?.lines.findLast(line => line.speaker !== "CONTROL") ?? meeting?.lines.at(-1);
    const latestReport = cycleEntries.findLast(entry => entry.stage === "report" || entry.stage === "thinking" || entry.stage === "dossier");
    const clerkQuote = latestReport?.lines.at(-1);
    return { source, dispatched, reports, reportCount, batchReady, batchFailed, candidates, gate, transfers, moving, meetingQuote, clerkQuote };
}

export function deriveSchedulerBench(entries: readonly FactoryActivity[]) {
    const samples = entries.flatMap(entry => entry.commissioning ? [entry.commissioning] : []);
    const verification = evaluateCommissioning(samples);
    const dispatch = samples.find(sample => sample.kind === "throttle-dispatched");
    const pings = THROTTLE_JOBS.map(job => {
        const run = samples.find((sample): sample is Extract<CommissioningSample, { kind: "throttle-start" }> => sample.kind === "throttle-start" && sample.job === job &&
            (!dispatch || sample.submittedAt === dispatch.submittedAt));
        const submitted = Boolean(dispatch?.jobs.includes(job));
        const status: "idle" | "queued" | "released" | "observed" = run ? submitted ? "released" : "observed" : submitted ? "queued" : "idle";
        return { job, status,
            elapsed: run ? Math.max(0, run.startedAt - run.submittedAt) / 1000 : undefined };
    });
    const revisions = samples.find(sample => sample.kind === "debounce-dispatched");
    const pulses = [1, 2, 3].map(pulse => {
        const run = samples.find(sample => sample.kind === "debounce-run" && sample.pulse === pulse);
        const sent = revisions?.acceptedAt[pulse - 1] !== undefined;
        const status: "idle" | "submitted" | "executed" | "coalesced" | "unconfirmed" = run ? "executed" : verification.debounce ? "coalesced"
            : sent ? verification.closed ? "unconfirmed" : "submitted" : "idle";
        return { pulse, status };
    });
    const windows = samples.filter((sample): sample is Extract<CommissioningSample, { kind: "queue-window" }> =>
        sample.kind === "queue-window").sort((a, b) => a.startedAt - b.startedAt);
    const cancelMissed = samples.some(sample => sample.kind === "cancel-missed");
    return { verification, pings, pulses, windows, cancelMissed, submitted: Boolean(dispatch) };
}
