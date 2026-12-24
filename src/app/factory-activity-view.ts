import { evaluateCommissioning } from "../inngest/commissioning-evidence";
import type { FactoryActivity, FactoryProgress } from "../inngest/factory-progress";
import type { DepartmentReport } from "../agents/types";
import type { ModuleKind } from "../factory";
import type { FactoryViewMessage } from "./factory-view-state";

export const departments: ModuleKind[] = ["CPU", "RAM", "BUS"];

export function deriveActivity(messages: readonly FactoryViewMessage[], history: readonly FactoryProgress[]) {
    const received = new Map<string, FactoryActivity>();
    for (const message of messages) {
        if (message.kind !== "data" || message.topic !== "activity") continue;
        const entry = message.data as FactoryActivity;
        // Stable IDs make replay/retry messages harmless.
        if (entry?.id && Array.isArray(entry.lines) && !received.has(entry.id)) received.set(entry.id, entry);
    }
    const entries = Array.from(received.values());
    const dossier = history.findLast(item => item.reports)?.reports;
    const reports = new Map<ModuleKind, DepartmentReport>();
    for (const entry of entries) {
        if (entry.stage === "report" && entry.report) reports.set(entry.report.role, entry.report);
    }
    for (const report of dossier ?? []) reports.set(report.role, report);
    const agents = departments.map(role => ({
        role,
        report: reports.get(role),
        thinking: entries.some(entry => entry.id === `thinking-${role}`) && !reports.has(role)
    }));
    return { entries, agents, reportCount: agents.filter(agent => agent.report).length };
}

type Evidence = "pending" | "configured" | "active" | "observed";
export const primitives = [
    { day: 1, name: "Durable steps", sources: ["functions/start.ts", "functions/migration.ts"], detail: "step.run: initialize, validate, transfer and advance." },
    { day: 2, name: "Fail fast", sources: ["functions/collect.ts", "functions/director.ts", "functions/migration.ts"], detail: "NonRetriableError stops an invalid candidate branch, while the sibling candidate can still succeed." },
    { day: 3, name: "Invoke", sources: ["functions/migration.ts", "functions/director.ts"], detail: "step.invoke launches two independent candidate proposals; Promise.allSettled isolates failure." },
    { day: 4, name: "Wait for event", sources: ["functions/migration.ts"], detail: "step.waitForEvent waits up to 2 minutes for this session's decision." },
    { day: 5, name: "Sleep & cancel", sources: ["functions/migration.ts", "functions/commissioning.ts"], detail: "step.sleep stages installation; cancelOn stops a disposable rehearsal independently." },
    { day: 6, name: "Concurrency", sources: ["functions/department.ts", "functions/commissioning.ts"], detail: "One work step at a time per session; commissioning measures three contending windows." },
    { day: 7, name: "Throttle", sources: ["functions/department.ts", "functions/commissioning.ts"], detail: "Four simultaneously submitted pings enter a separate keyed 5s queue. The inspector records actual releases and elapsed time." },
    { day: 8, name: "Debounce", sources: ["functions/start.ts", "functions/commissioning.ts"], detail: "Commissioning sends three distinct revisions to a keyed 3s debounce and watches which executes." },
    { day: 9, name: "Fan-out", sources: ["functions/start.ts"], detail: "step.sendEvent dispatches three departmental requests." },
    { day: 10, name: "Priority", sources: ["functions/department.ts", "functions/commissioning.ts"], detail: "BUS has priority; a disposable urgent job competes against an already-submitted routine job." },
    { day: 11, name: "Batching", sources: ["functions/collect.ts"], detail: "Three reports per session; 30-second collection window." },
    { day: 12, name: "Agent evals", sources: ["functions/director.ts", "client.ts"], detail: "step.score records actual simulated-plan validity for each independent candidate (mock agents)." }
] as const;

// Statuses here are evidence from real workflow messages, not a stopwatch.
// Configuration alone is not proof that the scheduler exercised a constraint.
export function primitiveEvidence(
    entries: readonly FactoryActivity[], history: readonly FactoryProgress[],
    waiting: boolean, terminal: boolean, cancelled: boolean
) {
    const has = (stage: FactoryActivity["stage"]) => entries.some(entry => entry.stage === stage);
    const phase = (...names: FactoryProgress["phase"][]) => history.some(entry => names.includes(entry.phase));
    const reportEvidence = has("dispatch") || has("thinking") || has("report") || has("dossier") || phase("reports-ready");
    const evaluated = has("evaluation") || phase("plan-rejected", "waiting-approval");
    const authorizationResolved = phase("preparing", "transferred", "complete", "stopped");
    const slept = phase("transferred", "complete");
    const batchReturned = has("dossier") || phase("reports-ready") || history.some(entry => entry.phase === "failed" && entry.reports !== undefined);
    const verification = evaluateCommissioning(entries.flatMap(entry => entry.commissioning ? [entry.commissioning] : []));
    const commissioning = (observed: boolean): Evidence => observed ? "observed" :
        verification.started && !verification.closed ? "active" : "configured";
    const rejectedBranch = history.find(entry => entry.failedFast === true);
    const evidence: Record<number, Evidence> = {
        1: reportEvidence || history.length ? "observed" : "pending",
        2: phase("failed") || rejectedBranch ? "observed" : "configured",
        3: evaluated ? "observed" : has("planning") && !terminal ? "active" : "pending",
        4: authorizationResolved ? "observed" : waiting ? "active" : "pending",
        5: verification.cancellation || !verification.started && (slept || cancelled && phase("reports-ready")) ? "observed"
            : phase("preparing") && !terminal ? "active" : commissioning(false),
        6: commissioning(verification.concurrency),
        7: verification.throttle ? "observed" : verification.throttlePending ? "active" : commissioning(false),
        8: commissioning(verification.debounce),
        9: reportEvidence ? "observed" : "pending",
        10: commissioning(verification.priority),
        11: batchReturned ? "observed" : reportEvidence && !terminal ? "active" : "pending",
        12: evaluated ? "observed" : "pending"
    };
    return primitives.map(primitive => ({ ...primitive, evidence: evidence[primitive.day],
        progress: primitive.day === 7 && verification.throttleReleased !== undefined ? `${verification.throttleReleased}/4 released` : undefined,
        observation: primitive.day === 2 && rejectedBranch ? `Candidate ${rejectedBranch.attempt} terminated without retry: ${rejectedBranch.message}` : verification.details[primitive.day] }));
}
