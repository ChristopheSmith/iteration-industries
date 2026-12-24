import { initializeFactory } from "../factory";
import type { FactoryProgress } from "../inngest/factory-progress";

/** The presentation accepts only status data as authoritative factory state. */
export type FactoryViewMessage = {
    kind: string;
    topic?: string;
    data?: unknown;
};

export function deriveFactoryView(input: {
    messages: readonly FactoryViewMessage[];
    connectionStatus: string;
    runStatus?: string | null;
    started: boolean;
    notice: string;
}) {
    const { messages, connectionStatus, runStatus, started, notice } = input;
    const history = messages
        .filter(message => message.kind === "data" && message.topic === "status")
        .map(message => message.data as FactoryProgress);
    const latest = history.at(-1);
    const state = latest?.state ?? initializeFactory();
    const interrupted = runStatus === "cancelled" || runStatus === "failed";
    const complete = latest?.phase === "complete" && !interrupted;
    const settled = (complete || latest?.phase === "cycle-complete") && !interrupted;
    const canContinue = complete && latest?.canContinue === true && runStatus !== "completed";
    const hasRevealed = history.some(item => item.phase === "complete" || item.phase === "cycle-complete");
    const terminal = complete || latest?.phase === "stopped" ||
        latest?.phase === "failed" || interrupted;
    const connected = connectionStatus === "open";
    const waiting = latest?.phase === "waiting-approval" && !terminal;
    const stoppingAllowed = !!latest && !terminal;
    const reports = history.findLast(item => item.reports)?.reports;
    // Sending an HTTP request is not the same as receiving workflow confirmation.
    const visibleNotice = (notice.startsWith("Authorization sent.") && !waiting) ||
        (notice.startsWith("Continuation sent.") && !canContinue) ||
        (notice.startsWith("Stop requested.") && terminal) ? "" : notice;
    const status = runStatus === "cancelled" ? "Migration cancelled."
        : runStatus === "failed" ? "Workflow failed. Check the Inngest run."
        : latest?.message ?? (started ? "Collecting departmental reports…" : "Awaiting initialization.");
    return {
        history, latest, state, complete, settled, canContinue, hasRevealed, terminal, connected,
        waiting, stoppingAllowed, reports, visibleNotice, status
    };
}
