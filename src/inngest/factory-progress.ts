import { realtime, staticSchema } from "inngest";
import type { DepartmentReport, MigrationPlan } from "../agents/types";
import type { CommissioningSample } from "./commissioning-evidence";
import type { DialogueLine } from "../agents/personality";
import type { FactoryState, ModuleKind } from "../factory";

// Serializable snapshots shared by the workflow and the website.
// The factory engine, not the animation, owns the module locations.
export type FactoryProgress = {
    phase:
        | "reports-ready"
        | "plan-rejected"
        | "waiting-approval"
        | "preparing"
        | "transferred"
        | "cycle-complete"
        | "complete"
        | "stopped"
        | "failed";
    state: FactoryState;
    message: string;
    reports?: DepartmentReport[];
    attempt?: number;
    failedFast?: boolean;
    plan?: MigrationPlan;
    moduleId?: ModuleKind;
    canContinue?: boolean;
    automatic?: boolean;
};

export const factoryChannel = realtime.channel({
    name: ({ sessionId }: { sessionId: string }) => `factory:${sessionId}`,
    topics: {
        status: { schema: staticSchema<FactoryProgress>() }
    }
});


// Live narrative is deliberately isolated from the migration lifecycle channel.
// Department completion must never be mistaken for migration completion.
export type FactoryActivity = {
    id: string;
    lines: DialogueLine[];
    stage: "dispatch" | "thinking" | "report" | "dossier" | "planning" | "evaluation" | "selection" | "commissioning";
    commissioning?: CommissioningSample;
    report?: DepartmentReport;
    attempt?: number;
    valid?: boolean;
    index?: number;
};

export const activityChannel = realtime.channel({
    name: ({ sessionId }: { sessionId: string }) => `factory-activity:${sessionId}`,
    topics: {
        activity: { schema: staticSchema<FactoryActivity>() }
    }
});
