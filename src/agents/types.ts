import type { ModuleKind } from "../factory";

export type AgentRole =
    | "DIRECTOR"
    | ModuleKind;

export interface DepartmentReport {
    role: ModuleKind;
    ready: boolean;
    message: string;
}

export interface MigrationPlan {
    route: ModuleKind[];
    reasoning: string;
}