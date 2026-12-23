import { realtime, staticSchema } from "inngest";
import type { DepartmentReport, MigrationPlan } from "../agents/types";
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
        | "complete"
        | "stopped"
        | "failed";
    state: FactoryState;
    message: string;
    reports?: DepartmentReport[];
    attempt?: number;
    plan?: MigrationPlan;
    moduleId?: ModuleKind;
};

export const factoryChannel = realtime.channel({
    name: ({ sessionId }: { sessionId: string }) => `factory:${sessionId}`,
    topics: {
        status: { schema: staticSchema<FactoryProgress>() }
    }
});
