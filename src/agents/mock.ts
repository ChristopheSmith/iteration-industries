import type { ModuleKind } from "../factory";

import type {
    DepartmentReport,
    MigrationPlan
} from "./types";

export function mockDepartmentAgent(
    role: ModuleKind
): DepartmentReport {

    const messages = {
        CPU: "Computational systems ready.",
        RAM: "Memory systems ready.",
        BUS: "Transportation available. BUS must depart last."
    };

    return {
        role,
        ready: true,
        message: messages[role]
    };
}

export function mockDirectorAgent(
    attempt: number
): MigrationPlan {

    if (attempt === 1) {
        return {
            route: ["BUS", "CPU", "RAM"],
            reasoning: "Prioritize transportation infrastructure."
        };
    }

    return {
        route: ["RAM", "CPU", "BUS"],
        reasoning: "Alternative plan. Transportation must remain available."
    };
}