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
    const dossier = history.find(item => item.reports)?.reports;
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
    { day: 2, name: "Fail fast", sources: ["functions/collect.ts", "functions/migration.ts"], detail: "NonRetriableError rejects invalid dossiers or exhausted planning attempts." },
    { day: 3, name: "Invoke", sources: ["functions/migration.ts"], detail: "step.invoke calls the director and returns a proposal." },
    { day: 4, name: "Wait for event", sources: ["functions/migration.ts"], detail: "step.waitForEvent waits up to 2 minutes for this session's decision." },
    { day: 5, name: "Sleep & cancel", sources: ["functions/migration.ts"], detail: "step.sleep stages installation; cancelOn listens for this session's stop." },
    { day: 6, name: "Concurrency", sources: ["functions/department.ts"], detail: "One departmental run at a time per session." },
    { day: 7, name: "Throttle", sources: ["functions/department.ts"], detail: "Rate limit: one departmental run per second." },
    { day: 8, name: "Debounce", sources: ["functions/start.ts"], detail: "Coalesces repeated triggers within two seconds per session." },
    { day: 9, name: "Fan-out", sources: ["functions/start.ts"], detail: "step.sendEvent dispatches three departmental requests." },
    { day: 10, name: "Priority", sources: ["functions/department.ts"], detail: "BUS has a scheduling priority expression; queue ordering is not inferred." },
    { day: 11, name: "Batching", sources: ["functions/collect.ts"], detail: "Three reports per session; 30-second collection window." },
    { day: 12, name: "Agent evals", sources: ["functions/migration.ts", "client.ts"], detail: "step.score records actual simulated-plan validity (mock agents)." }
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
    const evidence: Record<number, Evidence> = {
        1: reportEvidence || history.length ? "observed" : "pending",
        2: phase("failed") ? "observed" : "configured",
        3: evaluated ? "observed" : has("planning") && !terminal ? "active" : "pending",
        4: authorizationResolved ? "observed" : waiting ? "active" : "pending",
        5: slept || cancelled && phase("reports-ready") ? "observed" : phase("preparing") && !terminal ? "active" : "configured",
        6: "configured",
        7: "configured",
        8: "configured",
        9: reportEvidence ? "observed" : "pending",
        10: "configured",
        11: batchReturned ? "observed" : reportEvidence && !terminal ? "active" : "pending",
        12: evaluated ? "observed" : "pending"
    };
    return primitives.map(primitive => ({ ...primitive, evidence: evidence[primitive.day] }));
}
