import type { AgentRole, DepartmentReport, MigrationPlan } from "./types";
import type { ModuleKind } from "../factory";

/** Scripted dialogue, not model inference or a source of factory decisions. */
export type DialogueLine = { speaker: AgentRole | "CONTROL"; text: string };

export const personalities = {
    CPU: { title: "Engineering", trait: "Impatient perfectionist", thinking: "Running diagnostics. I could have finished this before the meeting started.", report: "Processing capacity nominal. Please stop scheduling meetings about it." },
    RAM: { title: "Records & archives", trait: "Anxious archivist", thinking: "Taking an inventory. Is anyone keeping a backup of the backup?", report: "Inventory verified. Nothing is getting lost on my watch." },
    BUS: { title: "Logistics", trait: "Long-suffering dispatcher", thinking: "Inspecting the transport system. Before anyone asks: no, I cannot transport myself first.", report: "Transport is available. I leave last. Put that in big letters." },
    DIRECTOR: { title: "Executive office", trait: "Confident bureaucrat", thinking: "", report: "" }
} as const;

export function departmentThinking(role: ModuleKind): DialogueLine[] {
    return [{ speaker: role, text: personalities[role].thinking }];
}

export function departmentDialogue(report: DepartmentReport): DialogueLine[] {
    return [{ speaker: report.role, text: report.ready ? personalities[report.role].report : report.message }];
}

export function planningDialogue(attempt: number): DialogueLine[] {
    return [{ speaker: "DIRECTOR", text: attempt === 1
        ? "I have two absolutely perfect ideas. Test the first route independently."
        : attempt === 2 ? "Test the second route in parallel. We cannot afford to wait for the first committee."
            : "I have taken the committee's extremely constructive criticism under advisement. Last revision." }];
}

export function planDialogue(plan: MigrationPlan, evaluation: { valid: boolean; reason: string }): DialogueLine[] {
    const proposal: DialogueLine = { speaker: "DIRECTOR", text: "Proposed order: " + (Array.isArray(plan.route) ? plan.route.join(" → ") : "invalid route") + ". " + plan.reasoning };
    if (evaluation.valid) return [
        proposal,
        { speaker: "RAM", text: "The simulated inventory survived. I'll sign the paperwork." },
        { speaker: "BUS", text: "Finally. A plan that does not strand the factory." },
        { speaker: "CPU", text: "We have spent more time planning than computing. Can we go now?" },
        { speaker: "CONTROL", text: "Evaluation passed. Eligible for director selection." }
    ];
    return [
        proposal,
        { speaker: "CONTROL", text: "Evaluation failed: " + evaluation.reason },
        ...(Array.isArray(plan.route) && plan.route[0] === "BUS" ? [
            { speaker: "BUS" as const, text: "If I leave first, who exactly is moving the rest of you?" },
            { speaker: "RAM" as const, text: "I would like to formally object to being abandoned in a field." }
        ] : [{ speaker: "RAM" as const, text: "Please amend the plan before anyone touches the inventory." }]),
        { speaker: "CPU", text: "That was a simulation, not a suggestion. Please try again." }
    ];
}
